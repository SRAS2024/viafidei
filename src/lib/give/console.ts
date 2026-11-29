import crypto from "node:crypto";
import type { Donation, DonationRefund } from "@prisma/client";
import { prisma } from "@/lib/db";
import { GIFT_PRODUCT } from "./config";
import { recountRefunds } from "./reconcile";
import {
  readStripeConfig,
  str,
  stripeRequest,
  type StripeConfig,
  type StripeFetch,
} from "./stripe";

/**
 * What the Averentium Console reads and does with gifts (contract in docs/give.md):
 * a page of gifts newest first with the range's totals, and a refund (full or part),
 * idempotent on the console's requestKey. Nothing here is a donor's personal data:
 * the record holds amounts, statuses, the method and Stripe's ids.
 */

export const CONSOLE_PAGE_MAX = 100;
export const CONSOLE_PAGE_DEFAULT = 50;

type Db = Pick<
  typeof prisma,
  "donation" | "donationRefund" | "giftRiskEvent" | "consoleRequestNonce"
>;

export type ConsoleRefund = {
  id: string;
  amountCents: number;
  status: string;
  reason: string | null;
  source: string;
  stripeRefundId: string | null;
  createdAt: string;
};

export type ConsoleDonation = {
  id: string;
  createdAt: string;
  succeededAt: string | null;
  status: string;
  currency: string;
  giftCents: number;
  feeCents: number;
  totalCents: number;
  coverFee: boolean;
  method: string | null;
  cardBrand: string | null;
  stripeFeeCents: number | null;
  /** Stripe's balance net for the charge; Radar's per-screening fee is billed apart and not in it. */
  netCents: number | null;
  refundedCents: number;
  refundStatus: "none" | "partial" | "full";
  disputed: boolean;
  disputeStatus: string | null;
  disputedCents: number;
  riskFlag: boolean;
  receiptRequested: boolean;
  locale: string;
  stripePaymentIntentId: string | null;
  stripeChargeId: string | null;
  refunds: ConsoleRefund[];
};

export function refundStatusOf(
  row: Pick<Donation, "refundedCents" | "totalCents">,
): "none" | "partial" | "full" {
  if (row.refundedCents <= 0) return "none";
  return row.refundedCents >= row.totalCents ? "full" : "partial";
}

function refundOut(r: DonationRefund): ConsoleRefund {
  return {
    id: r.id,
    amountCents: r.amountCents,
    status: r.status,
    reason: r.reason,
    source: r.source,
    stripeRefundId: r.stripeRefundId,
    createdAt: r.createdAt.toISOString(),
  };
}

export function donationOut(row: Donation & { refunds?: DonationRefund[] }): ConsoleDonation {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    succeededAt: row.succeededAt?.toISOString() ?? null,
    status: row.status,
    currency: row.currency,
    giftCents: row.giftCents,
    feeCents: row.feeCents,
    totalCents: row.totalCents,
    coverFee: row.coverFee,
    method: row.method,
    cardBrand: row.cardBrand,
    stripeFeeCents: row.stripeFeeCents,
    netCents: row.netCents,
    refundedCents: row.refundedCents,
    refundStatus: refundStatusOf(row),
    disputed: row.disputed,
    disputeStatus: row.disputeStatus,
    disputedCents: row.disputedCents,
    riskFlag: row.riskFlag,
    receiptRequested: row.receiptRequested,
    locale: row.locale,
    stripePaymentIntentId: row.stripePaymentIntentId,
    stripeChargeId: row.stripeChargeId,
    refunds: (row.refunds ?? []).map(refundOut),
  };
}

export const DONATION_STATUSES = [
  "created",
  "unknown",
  "requires_action",
  "processing",
  "succeeded",
  "failed",
  "canceled",
] as const;

export type ListQuery = {
  from: Date | null;
  to: Date | null;
  cursor: { createdAt: Date; id: string } | null;
  limit: number;
  status: (typeof DONATION_STATUSES)[number] | null;
};

export function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`, "utf8").toString("base64url");
}

export function decodeCursor(value: string): { createdAt: Date; id: string } | null {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(value)) return null;
  const text = Buffer.from(value, "base64url").toString("utf8");
  const [iso, id] = text.split("|");
  if (!iso || !id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const createdAt = new Date(iso);
  return Number.isNaN(createdAt.getTime()) ? null : { createdAt, id };
}

/** Reads the list's query string; null names the parameter that is wrong. */
export function parseListQuery(params: URLSearchParams): ListQuery | { invalid: string } {
  const date = (name: string): Date | null | "bad" => {
    const raw = params.get(name);
    if (raw === null || raw === "") return null;
    const parsed = new Date(raw);
    return /^\d{4}-\d{2}-\d{2}/.test(raw) && !Number.isNaN(parsed.getTime()) ? parsed : "bad";
  };
  const from = date("from");
  if (from === "bad") return { invalid: "from" };
  const to = date("to");
  if (to === "bad") return { invalid: "to" };
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? CONSOLE_PAGE_DEFAULT : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > CONSOLE_PAGE_MAX)
    return { invalid: "limit" };
  const rawCursor = params.get("cursor");
  const cursor = rawCursor ? decodeCursor(rawCursor) : null;
  if (rawCursor && !cursor) return { invalid: "cursor" };
  const rawStatus = params.get("status");
  if (rawStatus && !(DONATION_STATUSES as readonly string[]).includes(rawStatus))
    return { invalid: "status" };
  return { from, to, cursor, limit, status: (rawStatus as ListQuery["status"]) ?? null };
}

export type ConsoleTotals = {
  /** Every attempt in the range, whatever became of it. */
  attempts: number;
  /** Gifts that succeeded in the range, and their sums. */
  succeeded: number;
  giftCents: number;
  feeCents: number;
  totalCents: number;
  refundedCents: number;
  stripeFeeCents: number;
  netCents: number;
  disputedCents: number;
  flagged: number;
};

export async function listDonations(
  query: ListQuery,
  db: Db = prisma,
): Promise<{ donations: ConsoleDonation[]; nextCursor: string | null; totals: ConsoleTotals }> {
  const range: Record<string, Date> = {};
  if (query.from) range.gte = query.from;
  if (query.to) range.lt = query.to;
  const inRange = Object.keys(range).length ? { createdAt: range } : {};
  const where = {
    ...inRange,
    ...(query.status ? { status: query.status } : {}),
    ...(query.cursor
      ? {
          OR: [
            { createdAt: { lt: query.cursor.createdAt } },
            { createdAt: query.cursor.createdAt, id: { lt: query.cursor.id } },
          ],
        }
      : {}),
  };
  const rows = await db.donation.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    include: { refunds: { orderBy: { createdAt: "asc" } } },
  });
  const page = rows.slice(0, query.limit);
  const nextCursor = rows.length > query.limit ? encodeCursor(page[page.length - 1]!) : null;

  const [attempts, sums, flagged] = await Promise.all([
    db.donation.count({ where: inRange }),
    db.donation.aggregate({
      where: { ...inRange, status: "succeeded" },
      _count: { _all: true },
      _sum: {
        giftCents: true,
        feeCents: true,
        totalCents: true,
        refundedCents: true,
        stripeFeeCents: true,
        netCents: true,
        disputedCents: true,
      },
    }),
    db.donation.count({ where: { ...inRange, status: "succeeded", riskFlag: true } }),
  ]);
  return {
    donations: page.map(donationOut),
    nextCursor,
    totals: {
      attempts,
      succeeded: sums._count._all,
      giftCents: sums._sum.giftCents ?? 0,
      feeCents: sums._sum.feeCents ?? 0,
      totalCents: sums._sum.totalCents ?? 0,
      refundedCents: sums._sum.refundedCents ?? 0,
      stripeFeeCents: sums._sum.stripeFeeCents ?? 0,
      netCents: sums._sum.netCents ?? 0,
      disputedCents: sums._sum.disputedCents ?? 0,
      flagged,
    },
  };
}

export const REFUND_REASONS = ["requested_by_customer", "duplicate", "fraudulent"] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export type RefundBody = {
  v: 1;
  donationId: string;
  requestKey: string;
  /** Omitted or null: everything not yet refunded. */
  amountCents: number | null;
  reason: RefundReason;
};

/** The refund body, strictly: anything else names the field that is wrong. */
export function parseRefundBody(raw: string): RefundBody | { invalid: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { invalid: "body" };
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) return { invalid: "body" };
  const body = json as Record<string, unknown>;
  const allowed = new Set(["v", "donationId", "requestKey", "amountCents", "reason"]);
  for (const key of Object.keys(body)) if (!allowed.has(key)) return { invalid: key };
  if (body.v !== 1) return { invalid: "v" };
  if (typeof body.donationId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(body.donationId)) {
    return { invalid: "donationId" };
  }
  if (typeof body.requestKey !== "string" || !/^[A-Za-z0-9_.:-]{8,100}$/.test(body.requestKey)) {
    return { invalid: "requestKey" };
  }
  const amount = body.amountCents;
  if (
    amount !== undefined &&
    amount !== null &&
    (!Number.isInteger(amount) || (amount as number) < 1)
  ) {
    return { invalid: "amountCents" };
  }
  if (
    typeof body.reason !== "string" ||
    !(REFUND_REASONS as readonly string[]).includes(body.reason)
  ) {
    return { invalid: "reason" };
  }
  return {
    v: 1,
    donationId: body.donationId,
    requestKey: body.requestKey,
    amountCents: (amount as number | null | undefined) ?? null,
    reason: body.reason as RefundReason,
  };
}

export type RefundAnswer =
  | {
      status: 201 | 200;
      body: { ok: true; duplicate?: true; refund: ConsoleRefund; donation: ConsoleDonation };
    }
  | { status: 400; body: { error: "invalid"; field: string } }
  | { status: 404; body: { error: "not_found" } }
  | { status: 409; body: { error: "not_refundable" | "conflict" } }
  | { status: 502 | 503; body: { error: "stripe_failed" | "unavailable" } };

export async function refundDonation(
  body: RefundBody,
  deps: { db?: Db; stripe?: StripeConfig | null; fetchImpl?: StripeFetch; now?: () => Date } = {},
): Promise<RefundAnswer> {
  const db = deps.db ?? prisma;
  const now = (deps.now ?? (() => new Date()))();
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config) return { status: 503, body: { error: "unavailable" } };
  const row = await db.donation.findUnique({ where: { id: body.donationId } });
  if (!row) return { status: 404, body: { error: "not_found" } };

  let refund = await db.donationRefund.findUnique({ where: { requestKey: body.requestKey } });
  if (refund) {
    if (
      refund.donationId !== row.id ||
      (body.amountCents !== null && refund.amountCents !== body.amountCents)
    ) {
      return { status: 409, body: { error: "conflict" } };
    }
    if (refund.stripeRefundId) {
      const fresh = await db.donation.findUnique({
        where: { id: row.id },
        include: { refunds: true },
      });
      return {
        status: 200,
        body: {
          ok: true,
          duplicate: true,
          refund: refundOut(refund),
          donation: donationOut(fresh!),
        },
      };
    }
  } else {
    if (row.status !== "succeeded" || !row.stripePaymentIntentId) {
      return { status: 409, body: { error: "not_refundable" } };
    }
    const remaining = row.totalCents - row.refundedCents;
    const amount = body.amountCents ?? remaining;
    if (remaining <= 0) return { status: 409, body: { error: "not_refundable" } };
    if (amount > remaining)
      return { status: 400, body: { error: "invalid", field: "amountCents" } };
    refund = await db.donationRefund.create({
      data: {
        id: crypto.randomUUID(),
        donationId: row.id,
        requestKey: body.requestKey,
        amountCents: amount,
        status: "pending",
        reason: body.reason,
        source: "console",
        createdAt: now,
      },
    });
  }

  const made = await stripeRequest(
    config,
    "POST",
    "/v1/refunds",
    {
      payment_intent: row.stripePaymentIntentId,
      amount: refund.amountCents,
      reason: refund.reason ?? undefined,
      metadata: { product: GIFT_PRODUCT, donationId: row.id, requestKey: body.requestKey },
    },
    { idempotencyKey: `viafidei-refund:${body.requestKey}`, fetchImpl: deps.fetchImpl },
  );
  if (!made.ok) {
    const transient = made.status === 0 || made.status === 429 || made.status >= 500;
    if (transient) {
      // The row stays pending with no Stripe id: the same requestKey tries again safely.
      return { status: 503, body: { error: "unavailable" } };
    }
    await db.donationRefund.update({ where: { id: refund.id }, data: { status: "failed" } });
    return { status: 502, body: { error: "stripe_failed" } };
  }
  refund = await db.donationRefund.update({
    where: { id: refund.id },
    data: { stripeRefundId: str(made.body, "id"), status: str(made.body, "status") ?? "pending" },
  });
  await recountRefunds(db, row.id, now);
  const fresh = await db.donation.findUnique({ where: { id: row.id }, include: { refunds: true } });
  return {
    status: 201,
    body: { ok: true, refund: refundOut(refund), donation: donationOut(fresh!) },
  };
}
