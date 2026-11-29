import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/observability";
import { alertCeilingOnce } from "./alerts";
import { GIFT_DESCRIPTION, GIFT_KIND, GIFT_PRODUCT, type GiveOutcome } from "./config";
import { quoteGift } from "./fee";
import {
  checkGiveGuard,
  hadFailuresToday,
  isCardBlocked,
  recordFailure,
  riskHash,
  riskKeysFor,
  type GuardRefusal,
  type Limiter,
  type RiskDb,
} from "./risk";
import {
  cardFacts,
  idOf,
  int,
  obj,
  readStripeConfig,
  str,
  stripeRequest,
  type StripeConfig,
  type StripeFetch,
  type StripeObject,
} from "./stripe";

/**
 * Starting and finishing one gift. The page collects the card (or the Apple Pay / Google
 * Pay sheet) with Stripe.js and hands this server only a PaymentMethod id; the server
 * checks the guard, looks at the card's fingerprint, and creates AND confirms the
 * PaymentIntent itself, so:
 *  - the amount charged is the one worked out here, never one the browser sent;
 *  - a card that has failed 3 times today is refused before it is charged;
 *  - every decline is seen at once, with no webhook, and counted by the guard;
 *  - the browser is handed a client secret only when the card's bank asks for 3-D Secure.
 * The PaymentIntent is made with confirmation_method "manual": only this server's secret
 * key can confirm it, so a client secret handed out for 3-D Secure can run the bank's
 * step (stripe.handleNextAction) but can never attach and try another card; after the
 * step the server confirms it itself (refreshGift). Each attempt is its own
 * PaymentIntent, cancelled when it fails. A failed gift's row gets reconciledAt only once
 * Stripe has said its PaymentIntent is cancelled; until then the reconcile timer and
 * refreshGift keep trying to cancel it.
 */

export type GiveRequest = {
  giftCents: number;
  coverFee: boolean;
  email: string | null;
  locale: string;
  paymentMethodId: string;
  radarSession: string | null;
  formNonce: string;
  client: { ip: string; userAgent: string | null; deviceCredential: string | null };
};

export type GiveResult = {
  outcome: GiveOutcome;
  donationId?: string;
  clientSecret?: string;
  /** Logged only; never sent to the browser. */
  reason?: string;
};

type Db = RiskDb & Pick<typeof prisma, "donation">;

export type GiveDeps = {
  db?: Db;
  stripe?: StripeConfig | null;
  fetchImpl?: StripeFetch;
  limit?: Limiter;
  now?: () => Date;
  alertCeiling?: () => Promise<void>;
};

const REFUSAL_OUTCOME: Record<GuardRefusal, GiveOutcome> = {
  blocked: "declined",
  card_blocked: "declined",
  small_burst: "rate",
  source_hour: "rate",
  source_day: "rate",
  form_reused: "retry",
  paused: "paused",
  unavailable: "unavailable",
};

/** Stripe's PaymentIntent status as the Donation row keeps it. */
export function donationStatusOf(paymentIntentStatus: string | null): string {
  switch (paymentIntentStatus) {
    case "succeeded":
      return "succeeded";
    case "processing":
      return "processing";
    case "requires_action":
    case "requires_confirmation":
      return "requires_action";
    case "canceled":
      return "canceled";
    case "requires_payment_method":
      return "failed";
    default:
      return "created";
  }
}

export function outcomeOf(status: string): GiveOutcome {
  if (status === "succeeded") return "succeeded";
  if (status === "processing") return "processing";
  if (status === "requires_action") return "requires_action";
  return "declined";
}

/** The facts of a PaymentIntent the Donation row keeps (its latest charge expanded). */
export function factsOf(pi: StripeObject): {
  status: string;
  chargeId: string | null;
  method: string | null;
  brand: string | null;
  fingerprint: string | null;
} {
  const charge = obj(pi, "latest_charge");
  const details = obj(charge, "payment_method_details");
  const fromCharge = details
    ? cardFacts({ type: str(details, "type"), card: obj(details, "card") })
    : { fingerprint: null, method: null, brand: null };
  const fromMethod = cardFacts(obj(pi, "payment_method"));
  return {
    status: donationStatusOf(str(pi, "status")),
    chargeId: idOf(pi, "latest_charge"),
    method: fromCharge.method ?? fromMethod.method,
    brand: fromCharge.brand ?? fromMethod.brand,
    fingerprint: fromCharge.fingerprint ?? fromMethod.fingerprint,
  };
}

/**
 * Cancels a gift's PaymentIntent. True once nothing more can be paid with it: Stripe
 * cancelled it now, or answers that it is already cancelled or succeeded. False when that
 * is not known (a network failure, a key missing a permission): the caller leaves the
 * row as needing a cancel, so the next try (timer or page) asks again.
 */
export async function cancelGiftIntent(
  config: StripeConfig,
  paymentIntentId: string,
  fetchImpl: StripeFetch | undefined,
  reason: "abandoned" | "fraudulent" = "abandoned",
): Promise<boolean> {
  const result = await stripeRequest(
    config,
    "POST",
    `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}/cancel`,
    { cancellation_reason: reason },
    { idempotencyKey: `viafidei-give-cancel:${paymentIntentId}`, fetchImpl },
  );
  if (result.ok) return true;
  const status = str(result.error.paymentIntent, "status");
  if (status === "canceled" || status === "succeeded") return true;
  logger.warn("give.intent.cancel_failed", { status: result.status, type: result.error.type });
  return false;
}

export async function startGift(request: GiveRequest, deps: GiveDeps = {}): Promise<GiveResult> {
  const db = deps.db ?? prisma;
  const now = (deps.now ?? (() => new Date()))();
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config) return { outcome: "unavailable", reason: "stripe_not_configured" };

  const quote = quoteGift(request.giftCents, request.coverFee);
  const keys = riskKeysFor({
    ip: request.client.ip,
    email: request.email,
    deviceCredential: request.client.deviceCredential,
    userAgent: request.client.userAgent,
  });

  const verdict = await checkGiveGuard(
    db,
    keys,
    quote.giftCents,
    request.formNonce,
    now,
    deps.limit,
  );
  if (!verdict.ok) {
    if (verdict.reason === "paused") await (deps.alertCeiling ?? (() => alertCeilingOnce(now)))();
    return { outcome: REFUSAL_OUTCOME[verdict.reason], reason: verdict.reason };
  }

  // The card about to pay: its fingerprint decides whether it may, before any charge.
  const method = await stripeRequest(
    config,
    "GET",
    `/v1/payment_methods/${encodeURIComponent(request.paymentMethodId)}`,
    {},
    { fetchImpl: deps.fetchImpl },
  );
  if (!method.ok) {
    return method.status === 404 || method.status === 400
      ? { outcome: "invalid", reason: "payment_method_unknown" }
      : { outcome: "unavailable", reason: `payment_method_${method.status}` };
  }
  const card = cardFacts(method.body);
  if (str(method.body, "type") !== "card") return { outcome: "invalid", reason: "not_a_card" };
  const cardHash = card.fingerprint ? riskHash("card", card.fingerprint) : null;
  if (cardHash && (await isCardBlocked(db, cardHash, now))) {
    return { outcome: "declined", reason: "card_blocked" };
  }

  const donationId = crypto.randomUUID();
  try {
    await db.donation.create({
      data: {
        id: donationId,
        status: "created",
        giftCents: quote.giftCents,
        feeCents: quote.feeCents,
        totalCents: quote.totalCents,
        coverFee: quote.coverFee,
        locale: request.locale,
        receiptRequested: request.email !== null,
        ipHash: keys.ip,
        networkHash: keys.network,
        emailHash: keys.email,
        deviceHash: keys.device,
        cardHash,
        method: card.method,
        cardBrand: card.brand,
        createdAt: now,
      },
    });
  } catch {
    return { outcome: "unavailable", reason: "record_failed" };
  }

  const created = await stripeRequest(
    config,
    "POST",
    "/v1/payment_intents",
    {
      amount: quote.totalCents,
      currency: "usd",
      // Cards only (Apple Pay and Google Pay pay as cards), the same as the page's
      // Elements; "manual" so no client secret can ever confirm this PaymentIntent.
      payment_method_types: ["card"],
      confirmation_method: "manual",
      payment_method: request.paymentMethodId,
      confirm: true,
      use_stripe_sdk: true,
      description: GIFT_DESCRIPTION,
      // No statement_descriptor_suffix: the account's descriptor is already "VIA FIDEI".
      receipt_email: request.email ?? undefined,
      radar_options: request.radarSession ? { session: request.radarSession } : undefined,
      payment_method_options: { card: { request_three_d_secure: "automatic" } },
      metadata: {
        product: GIFT_PRODUCT,
        kind: GIFT_KIND,
        giftCents: String(quote.giftCents),
        feeCents: String(quote.feeCents),
        coverFee: String(quote.coverFee),
        locale: request.locale,
        donationId,
      },
      expand: ["latest_charge"],
    },
    { idempotencyKey: `viafidei-give:${donationId}`, fetchImpl: deps.fetchImpl },
  );

  if (!created.ok) {
    const pi = created.error.paymentIntent;
    const paymentIntentId = str(pi, "id");
    if (
      created.error.type === "card_error" ||
      (pi && str(pi, "status") === "requires_payment_method")
    ) {
      const chargeId = pi ? idOf(pi, "latest_charge") : null;
      const cancelled = paymentIntentId
        ? await cancelGiftIntent(config, paymentIntentId, deps.fetchImpl).catch(() => false)
        : true;
      await db.donation
        .update({
          where: { id: donationId },
          data: {
            status: "failed",
            stripePaymentIntentId: paymentIntentId,
            stripeChargeId: chargeId,
            failureCount: { increment: 1 },
            // No reconciledAt while the cancel is unconfirmed: the timer retries it.
            reconciledAt: cancelled ? now : null,
          },
        })
        .catch(() => undefined);
      await recordFailure(
        db,
        {
          key: chargeId ?? paymentIntentId ?? donationId,
          paymentIntentId,
          giftCents: quote.giftCents,
          keys: { ip: keys.ip, email: keys.email, device: keys.device, card: cardHash },
        },
        now,
      ).catch(() => undefined);
      return { outcome: "declined", donationId, reason: "bank_declined" };
    }
    // Not known whether Stripe made it: the reconciliation timer finds it by its metadata.
    await db.donation
      .update({
        where: { id: donationId },
        data: { status: "unknown", stripePaymentIntentId: paymentIntentId },
      })
      .catch(() => undefined);
    logger.warn("give.intent.stripe_failed", { status: created.status, type: created.error.type });
    return { outcome: "unavailable", donationId, reason: `stripe_${created.status}` };
  }

  return applyPaymentIntent(
    db,
    donationId,
    created.body,
    keys,
    cardHash,
    quote.giftCents,
    now,
    config,
    deps.fetchImpl,
  );
}

/** Writes what Stripe says of a gift's PaymentIntent onto its row, and answers the page. */
async function applyPaymentIntent(
  db: Db,
  donationId: string,
  pi: StripeObject,
  keys: { ip: string; email: string | null; device: string },
  cardHash: string | null,
  giftCents: number,
  now: Date,
  config: StripeConfig,
  fetchImpl: StripeFetch | undefined,
): Promise<GiveResult> {
  const facts = factsOf(pi);
  const paymentIntentId = str(pi, "id");
  const fingerprintHash = facts.fingerprint ? riskHash("card", facts.fingerprint) : cardHash;
  const data: Record<string, unknown> = {
    status: facts.status,
    stripePaymentIntentId: paymentIntentId,
    stripeChargeId: facts.chargeId,
    method: facts.method ?? undefined,
    cardBrand: facts.brand ?? undefined,
    cardHash: fingerprintHash,
  };
  if (facts.status === "succeeded") {
    data.succeededAt = now;
    data.riskFlag = await hadFailuresToday(
      db,
      { ip: keys.ip, email: keys.email, card: fingerprintHash },
      now,
    );
  }
  if (facts.status === "failed") {
    data.failureCount = { increment: 1 };
    await recordFailure(
      db,
      {
        key: facts.chargeId ?? `${paymentIntentId ?? donationId}:${int(pi, "created") ?? 0}`,
        paymentIntentId,
        giftCents,
        keys: { ip: keys.ip, email: keys.email, device: keys.device, card: fingerprintHash },
      },
      now,
    ).catch(() => undefined);
    const cancelled = paymentIntentId
      ? await cancelGiftIntent(config, paymentIntentId, fetchImpl).catch(() => false)
      : true;
    data.status = "failed";
    data.reconciledAt = cancelled ? now : null;
  }
  await db.donation.update({ where: { id: donationId }, data }).catch(() => undefined);
  const outcome = outcomeOf(String(data.status));
  const result: GiveResult = { outcome, donationId };
  if (outcome === "requires_action") {
    const secret = str(pi, "client_secret");
    if (secret) result.clientSecret = secret;
    else return { outcome: "unavailable", donationId, reason: "no_client_secret" };
  }
  return result;
}

/**
 * After the card's bank had its say (3-D Secure), or when the thank-you page opens: asks
 * Stripe how the gift stands and writes it down. Only the row's own PaymentIntent is ever
 * asked for, so a donation id from the address bar reveals nothing else.
 *  - A PaymentIntent waiting for confirmation (the donor finished 3-D Secure) is
 *    confirmed here, with the server's key: the browser cannot (confirmation_method
 *    "manual"). A second 3-D Secure step after that is not offered: it is cancelled.
 *  - A failed gift whose PaymentIntent is not yet known to be cancelled is cancelled.
 */
export async function refreshGift(
  donationId: string,
  deps: Omit<GiveDeps, "limit" | "alertCeiling"> = {},
): Promise<{ status: string; giftCents: number; totalCents: number } | null> {
  const db = deps.db ?? prisma;
  const now = (deps.now ?? (() => new Date()))();
  const row = await db.donation.findUnique({ where: { id: donationId } }).catch(() => null);
  if (!row) return null;
  const answer = (status: string) => ({
    status,
    giftCents: row.giftCents,
    totalCents: row.totalCents,
  });
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config || !row.stripePaymentIntentId) return answer(row.status);
  const paymentIntentId = row.stripePaymentIntentId;
  if (row.status === "failed") {
    if (!row.reconciledAt && (await cancelGiftIntent(config, paymentIntentId, deps.fetchImpl))) {
      await db.donation
        .update({ where: { id: row.id }, data: { reconciledAt: now } })
        .catch(() => undefined);
    }
    return answer("failed");
  }
  if (row.status === "succeeded" || row.status === "canceled") return answer(row.status);
  const got = await stripeRequest(
    config,
    "GET",
    `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`,
    { expand: ["latest_charge"] },
    { fetchImpl: deps.fetchImpl },
  );
  if (!got.ok) return answer(row.status);
  if (str(obj(got.body, "metadata"), "donationId") !== row.id) return answer(row.status);
  let pi = got.body;
  if (str(pi, "status") === "requires_confirmation") {
    const confirmed = await stripeRequest(
      config,
      "POST",
      `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}/confirm`,
      { use_stripe_sdk: true, expand: ["latest_charge"] },
      { idempotencyKey: `viafidei-give-confirm:${paymentIntentId}`, fetchImpl: deps.fetchImpl },
    );
    if (confirmed.ok) pi = confirmed.body;
    else if (confirmed.error.paymentIntent) pi = confirmed.error.paymentIntent;
    else return answer(row.status);
    const again = str(pi, "status");
    if (again === "requires_action" || again === "requires_confirmation") {
      if (await cancelGiftIntent(config, paymentIntentId, deps.fetchImpl)) {
        await db.donation
          .update({ where: { id: row.id }, data: { status: "canceled", reconciledAt: now } })
          .catch(() => undefined);
        return answer("canceled");
      }
      return answer(row.status);
    }
  }
  const result = await applyPaymentIntent(
    db,
    row.id,
    pi,
    { ip: row.ipHash, email: row.emailHash, device: row.deviceHash },
    row.cardHash,
    row.giftCents,
    now,
    config,
    deps.fetchImpl,
  );
  const status =
    result.outcome === "succeeded"
      ? "succeeded"
      : result.outcome === "processing"
        ? "processing"
        : result.outcome === "requires_action"
          ? "requires_action"
          : "failed";
  return answer(status);
}
