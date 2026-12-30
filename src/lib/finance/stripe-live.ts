import { GIFT_STRIPE_ACCOUNT } from "@/lib/give/config";
import {
  int,
  idOf,
  obj,
  readStripeConfig,
  str,
  stripeRequest,
  type StripeConfig,
  type StripeFetch,
  type StripeObject,
} from "@/lib/give/stripe";
import { logger } from "@/lib/observability/logger";

/**
 * What only Stripe knows, asked for while a Finances page is drawn: the balance and the
 * deposits, the disputes' deadlines, and who a donor is (the site keeps no name, email address
 * or card number of theirs). Nothing here is stored, nothing here changes anything, and a page
 * waits six seconds at most, however many answers it needs: without one it says so and shows
 * the rest.
 */

export const LIVE_TIMEOUT_MS = 6_000;

export type LiveProblem = "none" | "silent" | "refused" | "missing";
export type Live<T> = { ok: true; value: T } | { ok: false; problem: LiveProblem };
export type LiveDeps = { stripe?: StripeConfig | null; fetchImpl?: StripeFetch };

export const LIVE_PROBLEM: Record<LiveProblem, string> = {
  none: "Stripe is not connected: the site has no Stripe key.",
  silent: "Stripe did not answer. Reload the page in a minute.",
  refused:
    "Stripe refused the site’s key for this. What the key may read is set in the Stripe Dashboard, under API keys.",
  missing: "Stripe has no record of this.",
};

async function read(
  path: string,
  params: Record<string, unknown>,
  deps: LiveDeps,
  timeoutMs: number = LIVE_TIMEOUT_MS,
): Promise<Live<StripeObject>> {
  const config = deps.stripe === undefined ? readStripeConfig() : deps.stripe;
  if (!config) return { ok: false, problem: "none" };
  const answer = await stripeRequest(config, "GET", path, params, {
    fetchImpl: deps.fetchImpl,
    timeoutMs,
  });
  if (answer.ok) return { ok: true, value: answer.body };
  logger.warn("finance.stripe_read_failed", {
    path: path.replace(/\/[a-z]+_\w+$/, "/…"),
    status: answer.status,
  });
  if (answer.status === 404) return { ok: false, problem: "missing" };
  const silent = answer.status === 0 || answer.status === 429 || answer.status >= 500;
  return { ok: false, problem: silent ? "silent" : "refused" };
}

const rows = (body: StripeObject): StripeObject[] =>
  Array.isArray(body.data) ? (body.data as StripeObject[]) : [];

/** Up to `pages` hundreds of a list, newest first, in one six-second wait. `more`: not all of it. */
async function readList(
  path: string,
  params: Record<string, unknown>,
  pages: number,
  deps: LiveDeps,
): Promise<Live<{ items: StripeObject[]; more: boolean }>> {
  const until = Date.now() + LIVE_TIMEOUT_MS;
  const items: StripeObject[] = [];
  for (let page = 0; page < pages; page += 1) {
    const left = until - Date.now();
    if (left <= 0) return { ok: true, value: { items, more: true } };
    const after = str(items.at(-1), "id") ?? undefined;
    const got = await read(path, { ...params, limit: 100, starting_after: after }, deps, left);
    if (!got.ok) return page === 0 ? got : { ok: true, value: { items, more: true } };
    items.push(...rows(got.value));
    if (got.value.has_more !== true || rows(got.value).length === 0) {
      return { ok: true, value: { items, more: false } };
    }
  }
  return { ok: true, value: { items, more: true } };
}

const seconds = (object: StripeObject | null, key: string): Date | null => {
  const value = int(object, key);
  return value === null ? null : new Date(value * 1000);
};

/* ---- The balance and the deposits ------------------------------------------------------ */

export type Balance = { availableCents: number; pendingCents: number };

export async function readBalance(deps: LiveDeps = {}): Promise<Live<Balance>> {
  const got = await read("/v1/balance", {}, deps);
  if (!got.ok) return got;
  const dollars = (key: string) =>
    (Array.isArray(got.value[key]) ? (got.value[key] as StripeObject[]) : [])
      .filter((entry) => str(entry, "currency") === "usd")
      .reduce((sum, entry) => sum + (int(entry, "amount") ?? 0), 0);
  return {
    ok: true,
    value: { availableCents: dollars("available"), pendingCents: dollars("pending") },
  };
}

export type Deposit = {
  id: string;
  amountCents: number;
  /** paid | pending | in_transit | canceled | failed */
  status: string;
  /** The day it is due in the bank. Stripe gives a date, as midnight UTC: write it in UTC. */
  arrivesOn: Date | null;
  createdAt: Date | null;
  /** False for one somebody started in the Stripe Dashboard: Stripe does not say what is in it. */
  automatic: boolean;
  bank: string | null;
  last4: string | null;
  failure: string | null;
};

function depositOf(payout: StripeObject): Deposit {
  const bank = obj(payout, "destination");
  return {
    id: str(payout, "id") ?? "",
    amountCents: int(payout, "amount") ?? 0,
    status: str(payout, "status") ?? "",
    arrivesOn: seconds(payout, "arrival_date"),
    createdAt: seconds(payout, "created"),
    automatic: payout.automatic === true,
    bank: str(bank, "bank_name") ?? str(bank, "brand"),
    last4: str(bank, "last4"),
    failure: str(payout, "failure_message"),
  };
}

/** The bank account's last four needs one more permission: without it, the rest still reads. */
async function withBank(
  path: string,
  params: Record<string, unknown>,
  expand: string,
  deps: LiveDeps,
): Promise<Live<StripeObject>> {
  const got = await read(path, { ...params, expand: [expand] }, deps);
  return !got.ok && got.problem === "refused" ? read(path, params, deps) : got;
}

export async function readDeposits(
  query: { after?: string | null; limit?: number } = {},
  deps: LiveDeps = {},
): Promise<Live<{ deposits: Deposit[]; more: boolean }>> {
  const got = await withBank(
    "/v1/payouts",
    { limit: query.limit ?? 25, starting_after: query.after ?? undefined },
    "data.destination",
    deps,
  );
  if (!got.ok) return got;
  return {
    ok: true,
    value: { deposits: rows(got.value).map(depositOf), more: got.value.has_more === true },
  };
}

export async function readDeposit(id: string, deps: LiveDeps = {}): Promise<Live<Deposit>> {
  const got = await withBank(`/v1/payouts/${encodeURIComponent(id)}`, {}, "destination", deps);
  return got.ok ? { ok: true, value: depositOf(got.value) } : got;
}

/** The deposit due soonest among those not yet in the bank. */
export function nextDeposit(deposits: readonly Deposit[]): Deposit | null {
  const due = (deposit: Deposit) => deposit.arrivesOn?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return (
    deposits
      .filter((deposit) => deposit.status === "pending" || deposit.status === "in_transit")
      .sort((a, b) => due(a) - due(b))[0] ?? null
  );
}

export type DepositLine = {
  id: string;
  /** charge | refund | adjustment | stripe_fee | … */
  type: string;
  category: string;
  amountCents: number;
  feeCents: number;
  netCents: number;
  createdAt: Date | null;
  /** The charge, refund or dispute it stands for. */
  sourceId: string | null;
};

export async function readDepositLines(
  id: string,
  deps: LiveDeps = {},
): Promise<Live<{ lines: DepositLine[]; more: boolean }>> {
  const got = await readList("/v1/balance_transactions", { payout: id }, 3, deps);
  if (!got.ok) return got;
  const lines = got.value.items
    // The deposit itself is on its own list too, as the money leaving.
    .filter((entry) => str(entry, "type") !== "payout")
    .map((entry) => ({
      id: str(entry, "id") ?? "",
      type: str(entry, "type") ?? "",
      category: str(entry, "reporting_category") ?? "",
      amountCents: int(entry, "amount") ?? 0,
      feeCents: int(entry, "fee") ?? 0,
      netCents: int(entry, "net") ?? 0,
      createdAt: seconds(entry, "created"),
      sourceId: idOf(entry, "source"),
    }));
  return { ok: true, value: { lines, more: got.value.more } };
}

/* ---- Card disputes --------------------------------------------------------------------- */

export type Dispute = {
  id: string;
  paymentIntentId: string | null;
  amountCents: number;
  reason: string;
  status: string;
  openedAt: Date | null;
  /** When Stripe must have the answer. Null when none can be given. */
  answerBy: Date | null;
  answered: boolean;
};

export async function readDisputes(
  query: { paymentIntentId?: string } = {},
  deps: LiveDeps = {},
): Promise<Live<{ disputes: Dispute[]; more: boolean }>> {
  const got = await readList(
    "/v1/disputes",
    { payment_intent: query.paymentIntentId },
    query.paymentIntentId ? 1 : 3,
    deps,
  );
  if (!got.ok) return got;
  const disputes = got.value.items.map((entry) => {
    const evidence = obj(entry, "evidence_details");
    return {
      id: str(entry, "id") ?? "",
      paymentIntentId: idOf(entry, "payment_intent"),
      amountCents: int(entry, "amount") ?? 0,
      reason: str(entry, "reason") ?? "",
      status: str(entry, "status") ?? "",
      openedAt: seconds(entry, "created"),
      answerBy: seconds(evidence, "due_by"),
      answered: (int(evidence, "submission_count") ?? 0) > 0,
    };
  });
  return { ok: true, value: { disputes, more: got.value.more } };
}

/* ---- The donor and the card ------------------------------------------------------------ */

export type ChargeFacts = {
  id: string;
  paymentIntentId: string | null;
  createdAt: Date | null;
  name: string | null;
  /** The one the wallet gave, or the one the receipt went to. */
  email: string | null;
  receiptEmail: string | null;
  receiptNumber: string | null;
  receiptUrl: string | null;
  brand: string | null;
  last4: string | null;
  /** normal | elevated | highest */
  riskLevel: string | null;
  /** Stripe's own sentence on what became of the payment. */
  outcome: string | null;
};

export function chargeFacts(charge: StripeObject): ChargeFacts {
  const billing = obj(charge, "billing_details");
  const card = obj(obj(charge, "payment_method_details"), "card");
  const outcome = obj(charge, "outcome");
  const receiptUrl = str(charge, "receipt_url");
  const said = (value: string | null) => value?.trim() || null;
  return {
    id: str(charge, "id") ?? "",
    paymentIntentId: idOf(charge, "payment_intent"),
    createdAt: seconds(charge, "created"),
    name: said(str(billing, "name")),
    email: said(str(billing, "email")) ?? said(str(charge, "receipt_email")),
    receiptEmail: said(str(charge, "receipt_email")),
    receiptNumber: said(str(charge, "receipt_number")),
    receiptUrl: receiptUrl?.startsWith("https://pay.stripe.com/") ? receiptUrl : null,
    brand: str(card, "brand"),
    last4: str(card, "last4"),
    riskLevel: str(outcome, "risk_level"),
    outcome: said(str(outcome, "seller_message")),
  };
}

export async function readCharge(id: string, deps: LiveDeps = {}): Promise<Live<ChargeFacts>> {
  const got = await read(`/v1/charges/${encodeURIComponent(id)}`, {}, deps);
  return got.ok ? { ok: true, value: chargeFacts(got.value) } : got;
}

/** How far back a search reads: Stripe cannot search payments by name, so they are read. */
export const SEARCH_PAGES = 5;

/** The newest payments (of a range), to look for a donor in. */
export async function readCharges(
  range: { from: Date | null; to: Date | null },
  deps: LiveDeps = {},
): Promise<Live<{ charges: ChargeFacts[]; more: boolean }>> {
  const unix = (at: Date | null) => (at ? Math.floor(at.getTime() / 1000) : undefined);
  const got = await readList(
    "/v1/charges",
    { created: { gte: unix(range.from), lt: unix(range.to) } },
    SEARCH_PAGES,
    deps,
  );
  if (!got.ok) return got;
  return { ok: true, value: { charges: got.value.items.map(chargeFacts), more: got.value.more } };
}

/* ---- Links into the Stripe Dashboard ----------------------------------------------------- */

/** A page of the Via Fidei account's Dashboard: naming the account opens that one, not the owner's other. */
export function stripePage(path: string, config: StripeConfig | null = readStripeConfig()): string {
  const mode = config && /^(sk|rk)_test_/.test(config.secretKey) ? "/test" : "";
  return `https://dashboard.stripe.com/${GIFT_STRIPE_ACCOUNT}${mode}/${path}`;
}
