import { Prisma, type PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { calendarDay, FINANCE_TIME_ZONE, monthRange, type Range, yearRange } from "./periods";

/**
 * What came in and what was left, from the site's own records of the gifts that were received.
 * Every sum in Finances and on the Dashboard is made here, so no two pages can disagree.
 */

/** The dispute states in which Stripe has taken the money back: held while a bank decides, or lost. */
export const DISPUTE_MONEY_OUT = ["needs_response", "under_review", "lost"] as const;
/** The dispute states in which Stripe waits for an answer from here. */
export const DISPUTE_TO_ANSWER = ["needs_response", "warning_needs_response"] as const;

export type GiftTotals = {
  /** Gifts received. */
  gifts: number;
  givenCents: number;
  /** What donors added to cover the card fee. */
  feeCoveredCents: number;
  chargedCents: number;
  stripeFeeCents: number;
  /** Gifts whose Stripe fee is not known yet (for some minutes after a gift); not taken off. */
  feesUnknown: number;
  refundedCents: number;
  /** Held or lost in card disputes. */
  disputedCents: number;
  /** Charged, less Stripe's fee, refunds and disputes. */
  netCents: number;
};

type Amounts = {
  totalCents: number;
  stripeFeeCents: number | null;
  refundedCents: number;
  disputedCents: number;
  disputeStatus: string | null;
};

/** What a card dispute has taken out of a gift, for now or for good. */
export function disputeTaken(gift: Pick<Amounts, "disputedCents" | "disputeStatus">): number {
  return (DISPUTE_MONEY_OUT as readonly string[]).includes(gift.disputeStatus ?? "")
    ? gift.disputedCents
    : 0;
}

/** What is left of one received gift, or null until Stripe's fee is known. */
export function giftNet(gift: Amounts & { status: string }): number | null {
  if (gift.status !== "succeeded" || gift.stripeFeeCents === null) return null;
  return gift.totalCents - gift.stripeFeeCents - gift.refundedCents - disputeTaken(gift);
}

type Sums = Record<
  "gifts" | "given" | "covered" | "charged" | "fee" | "unknown" | "refunded" | "disputed",
  bigint | null
> & { period: string };

function totalsOf(row: Partial<Sums> | undefined): GiftTotals {
  const n = (value: bigint | null | undefined) => Number(value ?? 0n);
  const charged = n(row?.charged);
  const stripeFeeCents = n(row?.fee);
  const refundedCents = n(row?.refunded);
  const disputedCents = n(row?.disputed);
  return {
    gifts: n(row?.gifts),
    givenCents: n(row?.given),
    feeCoveredCents: n(row?.covered),
    chargedCents: charged,
    stripeFeeCents,
    feesUnknown: n(row?.unknown),
    refundedCents,
    disputedCents,
    netCents: charged - stripeFeeCents - refundedCents - disputedCents,
  };
}

export const NO_GIFTS: GiftTotals = totalsOf(undefined);

const PERIOD = { month: "YYYY-MM", year: "YYYY" } as const;

/** Sums over a range, by Eastern month ("2026-12") or year ("2026"), or as one ("all"). */
async function sums(
  range: Range,
  by: "all" | keyof typeof PERIOD,
  db: Pick<PrismaClient, "$queryRaw">,
): Promise<Map<string, GiftTotals>> {
  const period =
    by === "all"
      ? Prisma.sql`'all'`
      : Prisma.sql`to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${FINANCE_TIME_ZONE}, ${PERIOD[by]})`;
  const rows = await db.$queryRaw<Sums[]>`
    SELECT ${period} AS "period",
           count(*) AS "gifts",
           sum("giftCents") AS "given",
           sum("feeCents") AS "covered",
           sum("totalCents") AS "charged",
           sum("stripeFeeCents") AS "fee",
           count(*) FILTER (WHERE "stripeFeeCents" IS NULL) AS "unknown",
           sum("refundedCents") AS "refunded",
           sum("disputedCents") FILTER (WHERE "disputeStatus" IN (${Prisma.join([...DISPUTE_MONEY_OUT])})) AS "disputed"
      FROM "Donation"
     WHERE "status" = 'succeeded'
       ${range.from ? Prisma.sql`AND "createdAt" >= ${range.from}` : Prisma.empty}
       ${range.to ? Prisma.sql`AND "createdAt" < ${range.to}` : Prisma.empty}
     GROUP BY 1
     ORDER BY 1`;
  return new Map(rows.map((row) => [row.period, totalsOf(row)]));
}

export async function totalsIn(
  range: Range,
  db: Pick<PrismaClient, "$queryRaw"> = prisma,
): Promise<GiftTotals> {
  return (await sums(range, "all", db)).get("all") ?? NO_GIFTS;
}

export type PeriodTotals = { key: string; year: number; month: number | null; totals: GiftTotals };

/** Each month of a year, January first; a month still to come is left out. */
export async function monthsOf(
  year: number,
  now: Date = new Date(),
  db: Pick<PrismaClient, "$queryRaw"> = prisma,
): Promise<PeriodTotals[]> {
  const found = await sums(yearRange(year), "month", db);
  const today = calendarDay(now);
  const last = year < today.year ? 12 : year === today.year ? today.month : 0;
  return Array.from({ length: last }, (_, index) => {
    const month = index + 1;
    const key = `${year}-${String(month).padStart(2, "0")}`;
    return { key, year, month, totals: found.get(key) ?? NO_GIFTS };
  });
}

/** Every year from the first gift's to this one, newest first. This year is always there. */
export async function yearsOf(
  now: Date = new Date(),
  db: Pick<PrismaClient, "$queryRaw"> = prisma,
): Promise<PeriodTotals[]> {
  const found = await sums({ from: null, to: null }, "year", db);
  const current = calendarDay(now).year;
  const first = Math.min(current, ...[...found.keys()].map(Number));
  return Array.from({ length: current - first + 1 }, (_, index) => {
    const year = current - index;
    return { key: String(year), year, month: null, totals: found.get(String(year)) ?? NO_GIFTS };
  });
}

/** Several periods' totals as one. */
export function addTotals(all: readonly GiftTotals[]): GiftTotals {
  return all.reduce(
    (sum, one) =>
      Object.fromEntries(
        (Object.keys(sum) as (keyof GiftTotals)[]).map((key) => [key, sum[key] + one[key]]),
      ) as GiftTotals,
    NO_GIFTS,
  );
}

export function thisMonth(now: Date = new Date()): Range {
  const { year, month } = calendarDay(now);
  return monthRange(year, month);
}

export function thisYear(now: Date = new Date()): Range {
  return yearRange(calendarDay(now).year);
}

/** What waits for a person: disputes to answer, and refunds Stripe has not answered. */
export async function waitingWork(
  db: Pick<PrismaClient, "donation" | "donationRefund"> = prisma,
): Promise<{ disputes: number; refunds: number }> {
  const [disputes, refunds] = await Promise.all([
    db.donation.count({ where: { disputeStatus: { in: [...DISPUTE_TO_ANSWER] } } }),
    db.donationRefund.count({ where: { status: "pending", stripeRefundId: null } }),
  ]);
  return { disputes, refunds };
}
