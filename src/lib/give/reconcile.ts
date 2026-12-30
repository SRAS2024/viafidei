import { prisma } from "@/lib/db";
import { recordFinance, THE_SITE } from "@/lib/finance/audit";
import { logger } from "@/lib/observability";
import { alertDeclineSpikeOnce } from "./alerts";
import { GIFT_PRODUCT } from "./config";
import { cancelGiftIntent, factsOf } from "./intent";
import { pruneRiskEvents, recordFailure, riskHash, type RiskDb } from "./risk";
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
 * Keeps every gift's record true to Stripe with no webhook: every ten minutes the server
 * asks Stripe for
 *  1. each gift still open (created, unknown, requires_action, processing), and each
 *     failed gift whose PaymentIntent is not yet known to be cancelled, by its
 *     PaymentIntent, or by its donationId metadata when the PaymentIntent's id was never
 *     heard (a timeout while it was made);
 *  2. the PaymentIntents tagged product:'viafidei' made in the last 3 days (Search API);
 *  3. the charges of the last 3 days: Stripe's fee and the net, failed attempts (counted
 *     by the card-testing guard), refunds and disputes on each gift's charge;
 *  4. the refunds and disputes made in the last 7 days, however old the gift (a refund in
 *     the Stripe Dashboard shows up here, and a dispute's later status too).
 * Whenever it sees a gift's PaymentIntent waiting for a new card (requires_payment_method)
 * it cancels it at once, whatever its age, and a 3-D Secure step left for 30 minutes too;
 * the row says failed or canceled only after Stripe confirms the cancel, so a cancel that
 * did not go through is tried again on the next pass.
 * Then it prunes the guard's old rows, and emails the owner once a day when failures spike.
 * Never throws.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const LIST_PAGES = 5;

type Db = RiskDb & Pick<typeof prisma, "donation" | "donationRefund" | "financeAuditEvent">;

export type ReconcileReport = {
  refreshed: number;
  cancelled: number;
  charges: number;
  failures: number;
  refunds: number;
  disputes: number;
  pruned: number;
  skipped?: "stripe_not_configured";
};

type Deps = { db?: Db; stripe?: StripeConfig | null; fetchImpl?: StripeFetch; now?: () => Date };

async function listAll(
  config: StripeConfig,
  path: string,
  params: Record<string, unknown>,
  fetchImpl: StripeFetch | undefined,
): Promise<StripeObject[]> {
  const out: StripeObject[] = [];
  let startingAfter: string | null = null;
  for (let page = 0; page < LIST_PAGES; page += 1) {
    const result = await stripeRequest(
      config,
      "GET",
      path,
      { ...params, limit: 100, starting_after: startingAfter ?? undefined },
      { fetchImpl },
    );
    if (!result.ok) {
      // A restricted key missing a permission answers 403 here: said, never silent.
      logger.warn("give.reconcile.stripe_list_failed", { path, status: result.status });
      break;
    }
    const data = Array.isArray(result.body.data) ? (result.body.data as StripeObject[]) : [];
    out.push(...data);
    if (result.body.has_more !== true || data.length === 0) break;
    startingAfter = str(data[data.length - 1], "id");
  }
  return out;
}

async function searchAll(
  config: StripeConfig,
  query: string,
  fetchImpl: StripeFetch | undefined,
): Promise<StripeObject[]> {
  const out: StripeObject[] = [];
  let page: string | null = null;
  for (let n = 0; n < LIST_PAGES; n += 1) {
    const result = await stripeRequest(
      config,
      "GET",
      "/v1/payment_intents/search",
      { query, limit: 100, page: page ?? undefined },
      { fetchImpl },
    );
    if (!result.ok) {
      logger.warn("give.reconcile.stripe_list_failed", {
        path: "/v1/payment_intents/search",
        status: result.status,
      });
      break;
    }
    const data = Array.isArray(result.body.data) ? (result.body.data as StripeObject[]) : [];
    out.push(...data);
    page = str(result.body, "next_page");
    if (result.body.has_more !== true || !page) break;
  }
  return out;
}

function isOurs(pi: StripeObject | null): boolean {
  return str(obj(pi, "metadata"), "product") === GIFT_PRODUCT;
}

const STALE_ACTION_MS = 30 * MINUTE;

type Applied = "refreshed" | "cancelled" | false;

/**
 * Writes a PaymentIntent's state onto its gift's row. A PaymentIntent waiting for a new
 * card, or a 3-D Secure step left for 30 minutes, is cancelled first; when Stripe does
 * not confirm that cancel the row is left as it was (still open, or failed with no
 * reconciledAt), so the next pass tries again.
 */
async function applyIntent(
  db: Db,
  pi: StripeObject,
  now: Date,
  config: StripeConfig,
  fetchImpl: StripeFetch | undefined,
): Promise<Applied> {
  if (!isOurs(pi)) return false;
  const donationId = str(obj(pi, "metadata"), "donationId");
  if (!donationId) return false;
  const row = await db.donation.findUnique({ where: { id: donationId } });
  if (!row) return false;
  const facts = factsOf(pi);
  const raw = str(pi, "status");
  const piId = str(pi, "id");
  const waitingForCard = raw === "requires_payment_method";
  const staleStep =
    (raw === "requires_action" || raw === "requires_confirmation") &&
    now.getTime() - row.createdAt.getTime() > STALE_ACTION_MS;
  if ((waitingForCard || staleStep) && piId && row.status !== "succeeded") {
    if (!(await cancelGiftIntent(config, piId, fetchImpl))) return false;
    await db.donation.update({
      where: { id: row.id },
      data: {
        status: waitingForCard || row.status === "failed" ? "failed" : "canceled",
        stripePaymentIntentId: row.stripePaymentIntentId ?? piId,
        reconciledAt: now,
      },
    });
    return "cancelled";
  }
  const data: Record<string, unknown> = { reconciledAt: now };
  if (!row.stripePaymentIntentId) data.stripePaymentIntentId = piId;
  // A gift that succeeded stays so (refunds are kept beside it); a failed attempt that was
  // then cancelled stays "failed".
  const keep =
    row.status === "succeeded" || (row.status === "failed" && facts.status === "canceled");
  if (facts.status !== "created" && facts.status !== row.status && !keep) {
    data.status = facts.status;
    if (facts.status === "succeeded") data.succeededAt = row.succeededAt ?? now;
  }
  if (facts.chargeId && !row.stripeChargeId) data.stripeChargeId = facts.chargeId;
  if (facts.method && !row.method) data.method = facts.method;
  if (facts.brand && !row.cardBrand) data.cardBrand = facts.brand;
  await db.donation.update({ where: { id: row.id }, data });
  return "refreshed";
}

function count(report: ReconcileReport, applied: Applied): void {
  if (applied === "refreshed") report.refreshed += 1;
  else if (applied === "cancelled") report.cancelled += 1;
}

export async function reconcileGifts(deps: Deps = {}): Promise<ReconcileReport> {
  const db = deps.db ?? prisma;
  const now = (deps.now ?? (() => new Date()))();
  const report: ReconcileReport = {
    refreshed: 0,
    cancelled: 0,
    charges: 0,
    failures: 0,
    refunds: 0,
    disputes: 0,
    pruned: 0,
  };
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config) return { ...report, skipped: "stripe_not_configured" };
  const fetchImpl = deps.fetchImpl;

  // 1. Open gifts, and failed ones whose PaymentIntent is not yet known to be cancelled.
  const open = await db.donation.findMany({
    where: {
      OR: [
        { status: { in: ["created", "unknown", "requires_action", "processing"] } },
        { status: "failed", reconciledAt: null, stripePaymentIntentId: { not: null } },
      ],
      createdAt: { gt: new Date(now.getTime() - 7 * DAY), lt: new Date(now.getTime() - MINUTE) },
    },
    take: 200,
    orderBy: { createdAt: "asc" },
  });
  for (const row of open) {
    let pi: StripeObject | null = null;
    if (row.stripePaymentIntentId) {
      const got = await stripeRequest(
        config,
        "GET",
        `/v1/payment_intents/${encodeURIComponent(row.stripePaymentIntentId)}`,
        { expand: ["latest_charge"] },
        { fetchImpl },
      );
      pi = got.ok ? got.body : null;
    } else {
      const found = await searchAll(config, `metadata['donationId']:'${row.id}'`, fetchImpl);
      pi = found[0] ?? null;
      // Not made at all: the attempt never reached Stripe.
      if (!pi && now.getTime() - row.createdAt.getTime() > 30 * MINUTE) {
        await db.donation.update({
          where: { id: row.id },
          data: { status: "canceled", reconciledAt: now },
        });
        continue;
      }
    }
    if (!pi || !isOurs(pi)) continue;
    count(report, await applyIntent(db, pi, now, config, fetchImpl));
  }

  // 2. Recent PaymentIntents by their metadata.
  const since3 = Math.floor((now.getTime() - 3 * DAY) / 1000);
  for (const pi of await searchAll(
    config,
    `metadata['product']:'${GIFT_PRODUCT}' AND created>${since3}`,
    fetchImpl,
  )) {
    count(report, await applyIntent(db, pi, now, config, fetchImpl));
  }

  // 3. Recent charges: fees, failures, refunds, disputes.
  const charges = await listAll(
    config,
    "/v1/charges",
    { created: { gte: since3 }, expand: ["data.balance_transaction"] },
    fetchImpl,
  );
  const chargeIntentIds = [
    ...new Set(
      charges.map((c) => idOf(c, "payment_intent")).filter((id): id is string => Boolean(id)),
    ),
  ];
  const rows = chargeIntentIds.length
    ? await db.donation.findMany({ where: { stripePaymentIntentId: { in: chargeIntentIds } } })
    : [];
  const byIntent = new Map(rows.map((row) => [row.stripePaymentIntentId as string, row]));
  for (const charge of charges) {
    const row = byIntent.get(idOf(charge, "payment_intent") ?? "");
    if (!row) continue;
    report.charges += 1;
    const status = str(charge, "status");
    const chargeId = str(charge, "id");
    if (status === "failed" && chargeId) {
      const details = obj(charge, "payment_method_details");
      const card = cardFacts({ type: str(details, "type"), card: obj(details, "card") });
      await recordFailure(
        db,
        {
          key: chargeId,
          paymentIntentId: row.stripePaymentIntentId,
          giftCents: row.giftCents,
          keys: {
            ip: row.ipHash,
            email: row.emailHash,
            device: row.deviceHash,
            card: card.fingerprint ? riskHash("card", card.fingerprint) : null,
          },
        },
        now,
      );
      report.failures += 1;
      continue;
    }
    if (status !== "succeeded" || chargeId !== (row.stripeChargeId ?? chargeId)) continue;
    const balance = obj(charge, "balance_transaction");
    const data: Record<string, unknown> = { reconciledAt: now, stripeChargeId: chargeId };
    if (balance) {
      data.stripeFeeCents = int(balance, "fee");
      data.netCents = int(balance, "net");
    }
    data.disputed = charge.disputed === true || row.disputed;
    await db.donation.update({ where: { id: row.id }, data });
  }

  // 4. Refunds and disputes of the last week.
  const since7 = Math.floor((now.getTime() - 7 * DAY) / 1000);
  for (const refund of await listAll(
    config,
    "/v1/refunds",
    { created: { gte: since7 } },
    fetchImpl,
  )) {
    if (await applyRefund(db, refund, now)) report.refunds += 1;
  }
  for (const dispute of await listAll(
    config,
    "/v1/disputes",
    { created: { gte: since7 } },
    fetchImpl,
  )) {
    if (await applyDispute(db, dispute, now)) report.disputes += 1;
  }

  // 5. Housekeeping and the spike alert.
  report.pruned = await pruneRiskEvents(db, now).catch(() => 0);
  await alertDeclineSpikeOnce(now, db);
  return report;
}

/** A refund Stripe holds (made here or in the Dashboard) on the gift's record. */
export async function applyRefund(db: Db, refund: StripeObject, now: Date): Promise<boolean> {
  const piId = idOf(refund, "payment_intent");
  const refundId = str(refund, "id");
  if (!piId || !refundId) return false;
  const row = await db.donation.findUnique({ where: { stripePaymentIntentId: piId } });
  if (!row) return false;
  const status = str(refund, "status") ?? "pending";
  const amount = int(refund, "amount") ?? 0;
  const requestKey = str(obj(refund, "metadata"), "requestKey");
  const existing =
    (await db.donationRefund.findUnique({ where: { stripeRefundId: refundId } })) ??
    (requestKey ? await db.donationRefund.findUnique({ where: { requestKey } }) : null);
  if (existing) {
    // Changed only from what was read, so a refund the console settles at the same moment is
    // written down in the finance audit log once.
    const { count: changed } = await db.donationRefund.updateMany({
      where: {
        id: existing.id,
        status: existing.status,
        stripeRefundId: existing.stripeRefundId,
      },
      data: { status, stripeRefundId: refundId, amountCents: amount },
    });
    const undone = status === "failed" || status === "canceled";
    const news = existing.stripeRefundId === null || (undone && existing.status !== status);
    if (changed === 1 && news) {
      await recordFinance(db, THE_SITE, {
        action: undone ? "refund.failed" : "refund.done",
        donationId: row.id,
        refundId: existing.id,
        stripeRefundId: refundId,
        amountCents: amount,
        reason: existing.reason,
        detail: { status },
      });
    }
  } else {
    await db.donationRefund.create({
      data: {
        id: `rf_${refundId}`,
        donationId: row.id,
        stripeRefundId: refundId,
        amountCents: amount,
        status,
        reason: str(refund, "reason"),
        source: "stripe",
        createdAt: now,
      },
    });
  }
  await recountRefunds(db, row.id, now);
  return true;
}

/** A gift's refunded total: every refund that has gone or is on its way. */
export async function recountRefunds(db: Db, donationId: string, now: Date): Promise<number> {
  const refunds = await db.donationRefund.findMany({
    where: {
      donationId,
      stripeRefundId: { not: null },
      status: { in: ["succeeded", "pending", "requires_action"] },
    },
    select: { amountCents: true },
  });
  const refundedCents = refunds.reduce((sum, r) => sum + r.amountCents, 0);
  await db.donation.update({
    where: { id: donationId },
    data: { refundedCents, reconciledAt: now },
  });
  return refundedCents;
}

export async function applyDispute(db: Db, dispute: StripeObject, now: Date): Promise<boolean> {
  const piId = idOf(dispute, "payment_intent");
  if (!piId) return false;
  const row = await db.donation.findUnique({ where: { stripePaymentIntentId: piId } });
  if (!row) return false;
  await db.donation.update({
    where: { id: row.id },
    data: {
      disputed: true,
      disputeStatus: str(dispute, "status"),
      disputedCents: int(dispute, "amount") ?? row.disputedCents,
      reconciledAt: now,
    },
  });
  return true;
}

export async function reconcileGiftsSafely(): Promise<ReconcileReport | null> {
  try {
    return await reconcileGifts();
  } catch (error) {
    logger.warn("give.reconcile.failed", {
      error: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}
