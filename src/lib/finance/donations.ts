import type { Donation, DonationRefund, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { emailForRisk, riskHash } from "@/lib/give/risk";
import { pageWindow, type PageWindow } from "@/lib/support/pagination";
import { dayRange, parseDay, type Range } from "./periods";
import {
  type ChargeFacts,
  type Live,
  type LiveDeps,
  type LiveProblem,
  readCharge,
  readCharges,
} from "./stripe-live";

/**
 * The gifts, as the console lists, finds and opens them: the site's own records, with who the
 * donor is read from Stripe, because the site keeps only a keyed digest of an email address and
 * nothing else about them.
 */

export type Gift = Donation & { refunds: DonationRefund[] };

/** The list's choices, in the order they are offered. */
export const STATUS_FILTERS = [
  { key: "received", label: "Received", where: { status: "succeeded" } },
  { key: "refunded", label: "Refunded, all or part", where: { refundedCents: { gt: 0 } } },
  { key: "disputed", label: "Disputed", where: { disputed: true } },
  { key: "flagged", label: "Flagged as risky", where: { riskFlag: true } },
  {
    key: "open",
    label: "Not finished",
    where: { status: { in: ["created", "unknown", "requires_action", "processing"] } },
  },
  { key: "failed", label: "Failed", where: { status: "failed" } },
  { key: "canceled", label: "Canceled", where: { status: "canceled" } },
] as const satisfies readonly { key: string; label: string; where: Prisma.DonationWhereInput }[];

export type DonationFilter = {
  status: string;
  /** As typed ("2026-12-03"), and empty when it was not a date. */
  from: string;
  to: string;
  q: string;
};

type Query = Record<string, string | string[] | undefined>;

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** The filter in an address. Anything it does not know is left out rather than refused. */
export function readFilter(query: Query): DonationFilter {
  const day = (value: string) => (parseDay(value) ? value : "");
  const status = one(query.status);
  return {
    status: STATUS_FILTERS.some((choice) => choice.key === status) ? status : "",
    from: day(one(query.from)),
    to: day(one(query.to)),
    q: one(query.q).slice(0, 200),
  };
}

/** The filter as an address says it, with nothing empty in it. */
export function filterQuery(filter: DonationFilter): URLSearchParams {
  return new URLSearchParams(Object.entries(filter).filter(([, value]) => value !== ""));
}

export function filterRange(filter: DonationFilter): Range {
  return dayRange(parseDay(filter.from), parseDay(filter.to));
}

function created({ from, to }: Range): Prisma.DonationWhereInput {
  if (!from && !to) return {};
  return { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } };
}

/** An id somebody pasted: the donation's own, or one of Stripe's. */
function byId(text: string): Prisma.DonationWhereInput | null {
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text)) return { id: text.toLowerCase() };
  if (/^pi_\w+$/.test(text)) return { stripePaymentIntentId: text };
  if (/^(ch|py)_\w+$/.test(text)) return { stripeChargeId: text };
  if (/^re_\w+$/.test(text)) return { refunds: { some: { stripeRefundId: text } } };
  return null;
}

/** Gifts whose donor asked for a receipt at this address, however it was typed that day. */
export function giftsFrom(email: string): Prisma.DonationWhereInput {
  return { emailHash: riskHash("email", emailForRisk(email)) };
}

const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Whether a payment at Stripe is the one looked for: part of a name or address, or a receipt number. */
export function chargeMatches(charge: ChargeFacts, text: string): boolean {
  const wanted = plain(text);
  if (wanted === "") return false;
  const receipt = (value: string) => value.replace(/[\s#-]/g, "");
  return (
    [charge.name, charge.email, charge.receiptEmail].some(
      (value) => value !== null && plain(value).includes(wanted),
    ) ||
    (charge.receiptNumber !== null &&
      receipt(wanted) !== "" &&
      receipt(plain(charge.receiptNumber)) === receipt(wanted))
  );
}

export type Search = {
  where: Prisma.DonationWhereInput;
  /** The payments read at Stripe that matched, so they are not read again. */
  charges: ChargeFacts[];
  /** Why Stripe could not be searched too, or null when it was, or did not need to be. */
  problem: LiveProblem | null;
  /** How many of the newest payments were looked through, when there were more than that. */
  readOnly: number | null;
};

const EVERYTHING: Search = { where: {}, charges: [], problem: null, readOnly: null };

/** What a typed search finds, as a condition on the site's own gifts. */
export async function search(filter: DonationFilter, deps: LiveDeps = {}): Promise<Search> {
  if (filter.q === "") return EVERYTHING;
  const id = byId(filter.q);
  if (id) return { ...EVERYTHING, where: id };

  const own = filter.q.includes("@") ? [giftsFrom(filter.q)] : [];
  const read = await readCharges(filterRange(filter), deps);
  const charges = read.ok
    ? read.value.charges.filter((charge) => chargeMatches(charge, filter.q))
    : [];
  const intents = charges.flatMap((charge) => charge.paymentIntentId ?? []);
  return {
    where: { OR: [...own, { stripePaymentIntentId: { in: intents } }] },
    charges,
    problem: read.ok ? null : read.problem,
    readOnly: read.ok && read.value.more ? read.value.charges.length : null,
  };
}

export function giftsWhere(filter: DonationFilter, found: Search): Prisma.DonationWhereInput {
  const status = STATUS_FILTERS.find((choice) => choice.key === filter.status);
  return { AND: [created(filterRange(filter)), status?.where ?? {}, found.where] };
}

export const GIFTS_PER_PAGE = 25;

const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.DonationOrderByWithRelationInput[];

const WITH_REFUNDS = {
  refunds: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.DonationInclude;

export async function listGifts(
  where: Prisma.DonationWhereInput,
  page: number,
): Promise<{ gifts: Gift[]; pages: PageWindow }> {
  const pages = pageWindow(page, await prisma.donation.count({ where }), GIFTS_PER_PAGE);
  const gifts = await prisma.donation.findMany({
    where,
    orderBy: NEWEST_FIRST,
    skip: pages.offset,
    take: pages.perPage,
    include: WITH_REFUNDS,
  });
  return { gifts, pages };
}

/** The newest gifts that were received. */
export function newestGifts(take: number): Promise<Gift[]> {
  return prisma.donation.findMany({
    where: { status: "succeeded" },
    orderBy: NEWEST_FIRST,
    take,
    include: WITH_REFUNDS,
  });
}

/** Every gift a filter names, oldest page last, for a file. */
export async function* everyGift(where: Prisma.DonationWhereInput): AsyncGenerator<Gift[]> {
  let after: string | undefined;
  for (;;) {
    const gifts: Gift[] = await prisma.donation.findMany({
      where,
      orderBy: NEWEST_FIRST,
      take: 500,
      include: WITH_REFUNDS,
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
    });
    if (gifts.length > 0) yield gifts;
    if (gifts.length < 500) return;
    after = gifts.at(-1)!.id;
  }
}

/** One gift, or null when there is none by that id. */
export async function findGift(id: string): Promise<Gift | null> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  return prisma.donation.findUnique({ where: { id }, include: WITH_REFUNDS });
}

/** What Stripe says of each gift's payment, by the gift's id, and why some of it is missing. */
export async function donorsOf(
  gifts: readonly Pick<Gift, "id" | "stripeChargeId" | "stripePaymentIntentId">[],
  known: readonly ChargeFacts[] = [],
  deps: LiveDeps = {},
): Promise<{ facts: Map<string, ChargeFacts>; problem: LiveProblem | null }> {
  const byIntent = new Map(known.map((charge) => [charge.paymentIntentId, charge]));
  const answers = await Promise.all(
    gifts.map(async (gift): Promise<[string, Live<ChargeFacts>] | null> => {
      const read = byIntent.get(gift.stripePaymentIntentId);
      if (read) return [gift.id, { ok: true, value: read }];
      return gift.stripeChargeId ? [gift.id, await readCharge(gift.stripeChargeId, deps)] : null;
    }),
  );
  const facts = new Map<string, ChargeFacts>();
  let problem: LiveProblem | null = null;
  for (const answer of answers) {
    if (!answer) continue;
    const [id, read] = answer;
    if (read.ok) facts.set(id, read.value);
    else if (read.problem !== "missing") problem = read.problem;
  }
  return { facts, problem };
}
