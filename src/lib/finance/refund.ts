import crypto from "node:crypto";
import { Prisma, type Donation, type DonationRefund } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { GIFT_PRODUCT } from "@/lib/give/config";
import { applyDispute, applyRefund, recountRefunds } from "@/lib/give/reconcile";
import {
  obj,
  readStripeConfig,
  str,
  stripeRequest,
  type StripeConfig,
  type StripeFetch,
  type StripeObject,
  type StripeResult,
} from "@/lib/give/stripe";
import { logger } from "@/lib/observability/logger";
import { type FinanceActor, recordFinance } from "./audit";
import { type CodeAdmin, matchRefundCode, spendRefundCode } from "./refund-code";
import { LIVE_TIMEOUT_MS } from "./stripe-live";

/**
 * Refunding a gift, all that remains of it or a part, and never twice.
 *
 * Each refund has one key, the id of the code that confirmed it, stored with the amount before
 * anything is sent; it is Stripe's idempotency key and is written on the refund there. Sending
 * it again can only repeat that refund, and so can the button pressed twice, because a code
 * confirms one refund. When Stripe gives no final answer (none at all, a 5xx, a key it is still
 * working on, a reply that cannot be read) the same request goes once more at once; without an
 * answer to that one either, the refund stays waiting and the page says so, never that nothing
 * was refunded. "Check again" first looks for the key among the gift's refunds at Stripe,
 * because Stripe forgets idempotency keys after a day, and only sends again when it is not
 * there. A gift has one waiting refund at most, settled before another is made.
 */

/** Refunds are for mistakes and fraud only (the Agreement, section 51). Stripe's own words for them. */
export const REFUND_REASONS = ["duplicate", "requested_by_customer", "fraudulent"] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export function isRefundReason(value: string): value is RefundReason {
  return (REFUND_REASONS as readonly string[]).includes(value);
}

export type RefundState =
  /** Stripe took it. */
  | "refunded"
  /** An earlier one with no answer until now had gone through, so nothing more was refunded. */
  | "earlier"
  /** The waiting one was not made. */
  | "not_made"
  | "unknown"
  | "failed"
  | "not_refundable"
  | "amount"
  | "code"
  | "none_waiting"
  | "not_found";

export type RefundAdmin = CodeAdmin & { name: string };
export type RefundDeps = {
  stripe?: StripeConfig | null;
  fetchImpl?: StripeFetch;
  now?: () => Date;
  /** How long the same press sent twice waits for the first one's answer. */
  waitMs?: number;
};

/** For the refund itself. Looking one up changes nothing, so it waits no longer than any read. */
const SEND_TIMEOUT_MS = 15_000;
const clock = (deps: RefundDeps) => (deps.now ?? (() => new Date()))();

type GiftRow = Donation & { refunds: DonationRefund[] };

/** What can still be refunded: the charge, less every refund made, on its way or waiting. */
export function refundable(gift: GiftRow): number {
  if (gift.status !== "succeeded" || !gift.stripePaymentIntentId || gift.disputed) return 0;
  const refunded = gift.refunds
    .filter((refund) => refund.status !== "failed" && refund.status !== "canceled")
    .reduce((sum, refund) => sum + refund.amountCents, 0);
  return Math.max(0, gift.totalCents - Math.max(refunded, gift.refundedCents));
}

export const isWaiting = (refund: Pick<DonationRefund, "status" | "stripeRefundId">) =>
  refund.status === "pending" && refund.stripeRefundId === null;

function stateOf(refund: DonationRefund): RefundState {
  if (isWaiting(refund)) return "unknown";
  return refund.status === "failed" || refund.status === "canceled" ? "failed" : "refunded";
}

/**
 * What Stripe's answer means. "unknown": the refund may have been made, so only the same key
 * may be sent again. A key Stripe is still working on (409), or knows with other words
 * (idempotency_error), was used before: that is no refusal.
 */
export function verdictOf(answer: StripeResult): "made" | "refused" | "unknown" {
  if (answer.ok) return str(answer.body, "id") ? "made" : "unknown";
  if (answer.status === 0 || answer.status === 409 || answer.status === 429) return "unknown";
  if (answer.status >= 500 || answer.error.type === "idempotency_error") return "unknown";
  return "refused";
}

function post(config: StripeConfig, refund: DonationRefund, intent: string, deps: RefundDeps) {
  return stripeRequest(
    config,
    "POST",
    "/v1/refunds",
    {
      payment_intent: intent,
      amount: refund.amountCents,
      reason: refund.reason ?? undefined,
      metadata: {
        product: GIFT_PRODUCT,
        donationId: refund.donationId,
        requestKey: refund.requestKey,
      },
    },
    {
      idempotencyKey: `viafidei-refund:${refund.requestKey}`,
      fetchImpl: deps.fetchImpl,
      timeoutMs: SEND_TIMEOUT_MS,
    },
  );
}

async function refundsAtStripe(
  config: StripeConfig,
  intent: string,
  deps: RefundDeps,
): Promise<StripeObject[] | null> {
  const answer = await stripeRequest(
    config,
    "GET",
    "/v1/refunds",
    { payment_intent: intent, limit: 100 },
    { fetchImpl: deps.fetchImpl, timeoutMs: LIVE_TIMEOUT_MS },
  );
  return answer.ok && Array.isArray(answer.body.data) ? (answer.body.data as StripeObject[]) : null;
}

const facts = (refund: DonationRefund) => ({
  donationId: refund.donationId,
  refundId: refund.id,
  amountCents: refund.amountCents,
  reason: refund.reason,
});

/** Write down a refund Stripe holds, in one piece with the gift's sums and the audit row. */
async function recordMade(
  refund: DonationRefund,
  made: StripeObject,
  actor: FinanceActor,
  now: Date,
): Promise<RefundState> {
  const stripeRefundId = str(made, "id");
  const status = str(made, "status") ?? "pending";
  return prisma.$transaction(async (tx) => {
    // Unless the ten-minute check with Stripe wrote it down first.
    const { count } = await tx.donationRefund.updateMany({
      where: { id: refund.id, stripeRefundId: null },
      data: { stripeRefundId, status },
    });
    const state = stateOf(await tx.donationRefund.findUniqueOrThrow({ where: { id: refund.id } }));
    if (count === 0) return state;
    await recountRefunds(tx, refund.donationId, now);
    await recordFinance(tx, actor, {
      ...facts(refund),
      action: state === "refunded" ? "refund.done" : "refund.failed",
      stripeRefundId,
      detail: { status },
    });
    return state;
  });
}

/** What Stripe says of the gift now: a refund or a dispute made there may be why it refused. */
async function refreshGift(config: StripeConfig, intent: string, deps: RefundDeps): Promise<void> {
  try {
    const now = clock(deps);
    for (const refund of (await refundsAtStripe(config, intent, deps)) ?? []) {
      await applyRefund(prisma, refund, now);
    }
    const disputes = await stripeRequest(
      config,
      "GET",
      "/v1/disputes",
      { payment_intent: intent },
      { fetchImpl: deps.fetchImpl, timeoutMs: LIVE_TIMEOUT_MS },
    );
    if (disputes.ok && Array.isArray(disputes.body.data)) {
      for (const dispute of disputes.body.data as StripeObject[]) {
        await applyDispute(prisma, dispute, now);
      }
    }
  } catch (error) {
    // The ten-minute check with Stripe does the same work.
    logger.warn("finance.refund.refresh_failed", {
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}

/** Send a stored refund, and once more at once when Stripe gives no final answer. */
async function send(
  config: StripeConfig,
  refund: DonationRefund,
  intent: string,
  actor: FinanceActor,
  deps: RefundDeps,
): Promise<RefundState> {
  let answer = await post(config, refund, intent, deps);
  let verdict = verdictOf(answer);
  if (verdict === "unknown") {
    answer = await post(config, refund, intent, deps);
    // A key turned away at the door says nothing about the send before it.
    verdict = answer.status === 401 || answer.status === 403 ? "unknown" : verdictOf(answer);
  }
  if (answer.ok && verdict === "made") {
    return recordMade(refund, answer.body, actor, clock(deps));
  }
  if (answer.ok || verdict === "unknown") {
    await recordFinance(prisma, actor, {
      ...facts(refund),
      action: "refund.unknown",
      detail: { stripeStatus: answer.status },
    });
    return "unknown";
  }

  const { code, type } = answer.error;
  const closed = await prisma.$transaction(async (tx) => {
    // Unless its answer arrived another way meanwhile (the ten-minute check with Stripe).
    const { count } = await tx.donationRefund.updateMany({
      where: { id: refund.id, status: "pending", stripeRefundId: null },
      data: { status: "failed" },
    });
    if (count === 0) return false;
    await recordFinance(tx, actor, {
      ...facts(refund),
      action: "refund.failed",
      detail: { stripeStatus: answer.status, stripeCode: code ?? type },
    });
    return true;
  });
  if (!closed) {
    return stateOf(await prisma.donationRefund.findUniqueOrThrow({ where: { id: refund.id } }));
  }
  await refreshGift(config, intent, deps);
  return code === "charge_already_refunded" || code === "charge_disputed"
    ? "not_refundable"
    : "failed";
}

/** The refund of a gift still waiting for Stripe's answer, if there is one. */
export function waitingRefund(donationId: string): Promise<DonationRefund | null> {
  return prisma.donationRefund.findFirst({
    where: { donationId, status: "pending", stripeRefundId: null },
  });
}

/** Settle a waiting refund: found at Stripe under its key, or sent again under the same one. */
async function settle(
  config: StripeConfig,
  waiting: DonationRefund,
  intent: string,
  actor: FinanceActor,
  deps: RefundDeps,
): Promise<RefundState> {
  const held = await refundsAtStripe(config, intent, deps);
  if (held === null) {
    await recordFinance(prisma, actor, { ...facts(waiting), action: "refund.unknown" });
    return "unknown";
  }
  const made = held.find(
    (refund) => str(obj(refund, "metadata"), "requestKey") === waiting.requestKey,
  );
  const state = made
    ? await recordMade(waiting, made, actor, clock(deps))
    : await send(config, waiting, intent, actor, deps);
  return state === "refunded" || state === "unknown" ? state : "not_made";
}

/**
 * "Check the refund again". It can only settle a refund already confirmed with a code, never
 * make a new one, so it asks for no code.
 */
export async function checkRefund(
  donationId: string,
  admin: RefundAdmin,
  deps: RefundDeps = {},
): Promise<RefundState> {
  const waiting = await waitingRefund(donationId);
  if (!waiting) return "none_waiting";
  const gift = await prisma.donation.findUnique({ where: { id: donationId } });
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config || !gift?.stripePaymentIntentId) return "unknown";
  return settle(config, waiting, gift.stripePaymentIntentId, admin, deps);
}

export type RefundAsk = {
  donationId: string;
  /** Null: everything that can still be refunded. */
  amountCents: number | null;
  reason: RefundReason;
  code: string;
};

/**
 * The same press sent twice, or the page sent again with a code already used: what became of
 * that code's refund, waiting a while for an answer that is on its way. A used code stands for
 * no other refund.
 */
async function askedBefore(codeId: string, ask: RefundAsk, deps: RefundDeps): Promise<RefundState> {
  const until = Date.now() + (deps.waitMs ?? 20_000);
  for (;;) {
    const refund = await prisma.donationRefund.findUnique({ where: { requestKey: codeId } });
    const amount = ask.amountCents ?? refund?.amountCents;
    if (!refund || refund.amountCents !== amount || refund.reason !== ask.reason) return "code";
    const state = stateOf(refund);
    const fresh = Date.now() - refund.createdAt.getTime() < 60_000;
    if (state !== "unknown" || !fresh || Date.now() >= until) return state;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

type Opened = { refund: DonationRefund; intent: string };

/** Use the code and store the refund and its audit row, together or not at all, before anything is sent. */
async function open(
  ask: RefundAsk,
  codeId: string,
  admin: RefundAdmin,
  now: Date,
): Promise<Opened | "again" | "not_refundable" | "amount" | "unknown"> {
  try {
    return await prisma.$transaction(async (tx) => {
      // The row's lock: refunds of one gift are opened one after another.
      await tx.$queryRaw`SELECT "id" FROM "Donation" WHERE "id" = ${ask.donationId} FOR UPDATE`;
      const gift = await tx.donation.findUniqueOrThrow({
        where: { id: ask.donationId },
        include: { refunds: true },
      });
      if (gift.refunds.some((refund) => refund.requestKey === codeId)) return "again";
      const remaining = refundable(gift);
      if (remaining === 0) return "not_refundable";
      if (ask.amountCents !== null && ask.amountCents > remaining) return "amount";
      if (!(await spendRefundCode(tx, codeId, now))) return "again";
      const refund = await tx.donationRefund.create({
        data: {
          id: crypto.randomUUID(),
          donationId: gift.id,
          requestKey: codeId,
          amountCents: ask.amountCents ?? remaining,
          status: "pending",
          reason: ask.reason,
          source: "console",
          requestedBy: admin.id,
          createdAt: now,
        },
      });
      await recordFinance(tx, admin, { ...facts(refund), action: "refund.asked" });
      return { refund, intent: gift.stripePaymentIntentId! };
    });
  } catch (error) {
    // Another refund of this gift began waiting in between; nothing here was kept.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "unknown";
    }
    throw error;
  }
}

/** Refund a gift, once the code is right. */
export async function refundGift(
  ask: RefundAsk,
  admin: RefundAdmin,
  deps: RefundDeps = {},
): Promise<RefundState> {
  const now = clock(deps);
  const gift = await prisma.donation.findUnique({
    where: { id: ask.donationId },
    include: { refunds: true },
  });
  if (!gift) return "not_found";
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config) return "failed";

  const code = await matchRefundCode(admin, gift.id, ask.code, now);
  if (!code) {
    await recordFinance(prisma, admin, { action: "refund.code_refused", donationId: gift.id });
    return "code";
  }
  if (code.usedAt) return askedBefore(code.id, ask, deps);

  // Only a page left open from before can ask while another refund waits: that one comes first.
  const waiting = gift.refunds.find(isWaiting);
  if (waiting && gift.stripePaymentIntentId) {
    if (!(await spendRefundCode(prisma, code.id, now))) return askedBefore(code.id, ask, deps);
    const state = await settle(config, waiting, gift.stripePaymentIntentId, admin, deps);
    const same =
      waiting.amountCents === (ask.amountCents ?? waiting.amountCents) &&
      waiting.reason === ask.reason;
    return state === "refunded" && !same ? "earlier" : state;
  }

  const opened = await open(ask, code.id, admin, now);
  if (opened === "again") return askedBefore(code.id, ask, deps);
  if (typeof opened === "string") return opened;
  return send(config, opened.refund, opened.intent, admin, deps);
}
