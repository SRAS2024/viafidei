import type { Donation } from "@prisma/client";

import type { Tone } from "@/components/admin/finance/Pill";
import type { RefundReason, RefundState } from "./refund";
import { DISPUTE_MONEY_OUT, DISPUTE_TO_ANSWER } from "./totals";

/**
 * How Finances says things: a donation's status and method, a refund's reason and state, a
 * dispute, a deposit, and the one sentence a form comes back with. A state Stripe adds one day
 * is written as it came, never left out.
 */

/** Where the money goes, said wherever deposits are. */
export const DEPOSITED_TO =
  "Donations are deposited to Averentium LLC’s business bank account for now.";
/** Said wherever a time is, because the rest of the console gives the reader's own. */
export const TIMES_ARE = "Times are Eastern.";
/** How Finances counts, said wherever sums are. */
export const COUNTED_IN = "Days, months and years are counted in Eastern time.";
export const NET_IS =
  "Net is what donors were charged, less Stripe’s fees, refunds and disputes. Stripe bills fraud screening and dispute fees apart, so they are not taken off.";

/** "needs_response" as "Needs response": Stripe's own word, for one without a sentence here. */
export function humanize(value: string): string {
  const words = value.replace(/_/g, " ").trim();
  return words === "" ? "Not known" : words.charAt(0).toUpperCase() + words.slice(1);
}

type Labelled = { label: string; tone: Tone };
const labelled = (table: Record<string, Labelled>, value: string): Labelled =>
  Object.hasOwn(table, value) ? table[value]! : { label: humanize(value), tone: "firm" };

/* ---- Donations --------------------------------------------------------------------------- */

const DONATION_STATUS: Record<string, Labelled> = {
  created: { label: "Started", tone: "quiet" },
  unknown: { label: "Checking with Stripe", tone: "firm" },
  requires_action: { label: "Waiting for the donor", tone: "firm" },
  processing: { label: "Processing", tone: "firm" },
  succeeded: { label: "Received", tone: "done" },
  failed: { label: "Failed", tone: "quiet" },
  canceled: { label: "Canceled", tone: "quiet" },
};

export const donationStatus = (status: string): Labelled => labelled(DONATION_STATUS, status);

const METHOD: Record<string, string> = {
  card: "Card",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  link: "Link",
  other: "Another way",
};
const BRAND: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
};

export function cardBrand(brand: string | null): string | null {
  return brand && (BRAND[brand] ?? humanize(brand));
}

/** "Card, Visa", "Apple Pay, Visa ending 4242". */
export function methodWords(
  gift: Pick<Donation, "method" | "cardBrand">,
  last4: string | null = null,
): string {
  const card = [cardBrand(gift.cardBrand), last4 && `ending ${last4}`].filter(Boolean).join(" ");
  const method = gift.method ? (METHOD[gift.method] ?? humanize(gift.method)) : null;
  return [method, card].filter(Boolean).join(", ") || "Not known yet";
}

/* ---- Refunds ----------------------------------------------------------------------------- */

export const REFUND_REASON: Record<RefundReason, string> = {
  duplicate: "Made twice",
  requested_by_customer: "Another mistake",
  fraudulent: "Fraud",
};

export function refundReason(reason: string | null): string {
  if (!reason) return "Not given";
  return Object.hasOwn(REFUND_REASON, reason)
    ? REFUND_REASON[reason as RefundReason]
    : humanize(reason);
}

const REFUND_STATUS: Record<string, Labelled> = {
  pending: { label: "On its way", tone: "firm" },
  requires_action: { label: "Needs you in Stripe", tone: "filled" },
  succeeded: { label: "Refunded", tone: "done" },
  failed: { label: "Not made", tone: "quiet" },
  canceled: { label: "Canceled", tone: "quiet" },
};

export function refundStatus(refund: { status: string; stripeRefundId: string | null }): Labelled {
  if (refund.status === "pending" && refund.stripeRefundId === null) {
    return { label: "Waiting for Stripe", tone: "filled" };
  }
  return labelled(REFUND_STATUS, refund.status);
}

/* ---- Card disputes ------------------------------------------------------------------------ */

const DISPUTE_STATUS: Record<string, Labelled & { note: string }> = {
  warning_needs_response: {
    label: "Question to answer",
    tone: "filled",
    note: "The bank asks before it makes a dispute of it.",
  },
  warning_under_review: {
    label: "Question answered",
    tone: "strong",
    note: "The bank is reading the answer.",
  },
  warning_closed: { label: "Question closed", tone: "done", note: "It did not become a dispute." },
  needs_response: {
    label: "Needs an answer",
    tone: "filled",
    note: "Stripe has taken the money back for now.",
  },
  under_review: {
    label: "Bank is deciding",
    tone: "strong",
    note: "Stripe holds the money until it does.",
  },
  won: { label: "Won", tone: "done", note: "The money is back." },
  lost: { label: "Lost", tone: "quiet", note: "The cardholder has the money." },
};

export function disputeStatus(status: string): Labelled & { note: string } {
  return { note: "", ...labelled(DISPUTE_STATUS, status) };
}

export const needsAnswer = (status: string | null) =>
  (DISPUTE_TO_ANSWER as readonly string[]).includes(status ?? "");
/** The states in which nothing is decided yet. */
export const isOpenDispute = (status: string | null) =>
  needsAnswer(status) || status === "under_review" || status === "warning_under_review";
export const heldByDispute = (status: string | null) =>
  (DISPUTE_MONEY_OUT as readonly string[]).includes(status ?? "");

const DISPUTE_REASON: Record<string, string> = {
  fraudulent: "The cardholder says they did not make it",
  duplicate: "The cardholder says it was charged twice",
  product_not_received: "The cardholder says they got nothing for it",
  product_unacceptable: "The cardholder is not satisfied",
  subscription_canceled: "The cardholder says they had canceled",
  unrecognized: "The cardholder does not recognize it",
  credit_not_processed: "The cardholder says a refund did not arrive",
  general: "No particular reason",
};

export function disputeReason(reason: string): string {
  return DISPUTE_REASON[reason] ?? humanize(reason);
}

/* ---- Deposits ----------------------------------------------------------------------------- */

const DEPOSIT_STATUS: Record<string, Labelled> = {
  pending: { label: "Scheduled", tone: "firm" },
  in_transit: { label: "On its way to the bank", tone: "firm" },
  paid: { label: "Deposited", tone: "done" },
  failed: { label: "Failed", tone: "filled" },
  canceled: { label: "Canceled", tone: "quiet" },
};

export const depositStatus = (status: string): Labelled => labelled(DEPOSIT_STATUS, status);

export function bankWords(deposit: { bank: string | null; last4: string | null }): string {
  if (!deposit.last4) return "Not known";
  return `${deposit.bank ? `${deposit.bank}, ` : ""}ending ${deposit.last4}`;
}

/** What a line of a deposit is, by Stripe's reporting category first: it tells disputes apart. */
export function lineWords(line: { type: string; category: string }): string {
  const known: Record<string, string> = {
    charge: "Donation",
    payment: "Donation",
    refund: "Refund",
    payment_refund: "Refund",
    refund_failure: "Refund returned",
    dispute: "Card dispute",
    dispute_reversal: "Card dispute returned",
    fee: "Stripe fee",
    stripe_fee: "Stripe fee",
    payout_failure: "Earlier deposit returned",
  };
  return known[line.category] ?? known[line.type] ?? humanize(line.category || line.type);
}

/* ---- What a form came back with ------------------------------------------------------------- */

/** Everything a refund form can come back with: how the refund ended, or what to correct. */
export type OutcomeCode =
  | Exclude<RefundState, "not_found">
  | "code_sent"
  | "rate"
  | "email"
  | "reason"
  | "confirm";

export type Outcome = {
  tone: "done" | "problem";
  text: string;
  /** The step of the refund it is said in, one move before what to do next; else at the top. */
  step?: 1 | 2;
};

const OUTCOMES: Record<OutcomeCode, Outcome> = {
  code_sent: {
    tone: "done",
    text: "A 6-digit code is on its way to your email. Enter it below to confirm the refund.",
    step: 2,
  },
  refunded: {
    tone: "done",
    text: "Stripe accepted the refund. It returns the money to the donor’s card.",
  },
  earlier: {
    tone: "done",
    text: "An earlier refund of this donation, which Stripe had not yet confirmed, went through. Nothing more was refunded. Check the amounts below before refunding again.",
  },
  not_made: {
    tone: "done",
    text: "The waiting refund was not made, and no money moved. You can start a new refund.",
  },
  none_waiting: {
    tone: "done",
    text: "No refund of this donation is waiting for an answer.",
  },
  rate: {
    tone: "problem",
    text: "That is too many codes. Wait 15 minutes, then ask for another.",
    step: 1,
  },
  email: {
    tone: "problem",
    text: "The code could not be emailed just now. Try again in a minute.",
    step: 1,
  },
  code: {
    tone: "problem",
    text: "The code is missing, not right or no longer good. Check the email, or ask for a new code, and try again.",
    step: 2,
  },
  reason: {
    tone: "problem",
    text: "Choose why this donation is being refunded: a mistake or fraud.",
    step: 2,
  },
  amount: {
    tone: "problem",
    text: "Enter an amount no larger than what can still be refunded, or choose everything.",
    step: 2,
  },
  confirm: {
    tone: "problem",
    text: "Tick the confirmation box to refund.",
    step: 2,
  },
  not_refundable: {
    tone: "problem",
    text: "This donation cannot be refunded (already refunded, disputed or not completed).",
  },
  failed: {
    tone: "problem",
    text: "Stripe did not make the refund, and no money moved. Try again later.",
  },
  unknown: {
    tone: "problem",
    text: "Stripe has not said yet whether the refund went through. Do not start another one: in a few minutes, use Check the refund again, below.",
    step: 2,
  },
};

export type Said = { code: OutcomeCode } & Outcome;

/** What an address says a form came to. A code of anybody else's making says nothing. */
export function outcomeOf(query: Record<string, string | string[] | undefined>): Said | null {
  const code = query.problem ?? query.done;
  if (typeof code !== "string" || !Object.hasOwn(OUTCOMES, code)) return null;
  return { code: code as OutcomeCode, ...OUTCOMES[code as OutcomeCode] };
}

/** The address of a donation's page saying how a form went, with what to keep in its fields. */
export function outcomePath(
  donationId: string,
  code: OutcomeCode,
  keep: Record<string, string> = {},
): string {
  const query = new URLSearchParams({ [OUTCOMES[code].tone]: code });
  for (const [name, value] of Object.entries(keep)) if (value !== "") query.set(name, value);
  return `/admin/finance/donations/${encodeURIComponent(donationId)}?${query}`;
}

/** What the refund form held, as the address carries it back when there is something to correct. */
export type RefundFields = { reason: RefundReason | ""; part: boolean; dollars: string };

export function refundFields(query: Record<string, string | string[] | undefined>): RefundFields {
  const text = (name: string) => (typeof query[name] === "string" ? (query[name] as string) : "");
  const reason = text("reason");
  const dollars = text("dollars");
  return {
    reason: Object.hasOwn(REFUND_REASON, reason) ? (reason as RefundReason) : "",
    part: text("amount") === "part",
    dollars: /^[\d.,$ ]{1,20}$/.test(dollars) ? dollars : "",
  };
}
