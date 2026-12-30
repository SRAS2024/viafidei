/**
 * Gifts to Via Fidei on /give: what is fixed in code (owner's decisions, 2026-11-28).
 * One-time gifts in US dollars of any amount between the two limits, paid into
 * the separate "Via Fidei" Stripe account (acct_1Ugx0bGwJl4vCVuJ; never Averentium LLC's,
 * which is Help's) by card, Apple Pay or Google Pay. Safe for the
 * browser: no secrets and no node modules.
 */

/** The smallest gift, US$1.00. Stripe's own minimum is $0.50; a dollar keeps a card-testing probe from being cheap. */
export const MIN_GIFT_CENTS = 100;
/** The largest gift, US$10,000.00. */
export const MAX_GIFT_CENTS = 1_000_000;

/** The quick amounts offered as buttons (dollars), with a field for any other amount. */
export const QUICK_GIFTS_CENTS = [1_000, 2_500, 5_000, 10_000] as const;
/** The quick amount chosen when the page opens. */
export const DEFAULT_GIFT_CENTS = 2_500;

/**
 * Every fee Stripe takes for a gift (owner, 2026-11-28: "All fees should be included in a
 * given donation"): the standard US card price (domestic cards, Apple Pay and Google Pay
 * alike), 2.9% + 30 cents, plus Radar for Fraud Teams' 7 cents per screened transaction
 * (the Via Fidei account runs Radar Plus). The card-fee line is worked at this rate, so a
 * gift with the line on leaves Via Fidei the whole gift after both. A wallet sheet does not
 * reveal the card's country before the total is set, so a card from abroad (Stripe's extra
 * 1.5%) leaves Via Fidei a little under the gift.
 */
export const CARD_FEE = { rateThousandths: 29, fixedCents: 30, radarCents: 7 } as const;

/** The "Via Fidei" Stripe account, for links into its Dashboard: the owner has another one too. */
export const GIFT_STRIPE_ACCOUNT = "acct_1Ugx0bGwJl4vCVuJ";

/** What every gift's PaymentIntent carries in its metadata. */
export const GIFT_PRODUCT = "viafidei";
export const GIFT_KIND = "donation";
/** The payment's description, which Stripe shows on its receipt: the owner wanted the
 * not-tax-deductible note in the confirmation rather than on the Give page. */
export const GIFT_DESCRIPTION = "Gift to Via Fidei (not tax-deductible)";
/*
 * No statement_descriptor_suffix: the Via Fidei account's own descriptor is "VIA FIDEI"
 * (owner, 2026-11-28), so a suffix would print "VIA FIDEI* VIA FIDEI".
 */

/** The form's bot guards (the sign-up guard's three, on the Give form's own note). */
export const GIVE_FORM_TOKEN_FIELD = "formToken";
export const GIVE_FORM_PROOF_FIELD = "formProof";
export const GIVE_FORM_TRAP_FIELD = "website";
/** Nobody chooses an amount and pays within two seconds of the page arriving. */
export const GIVE_FORM_MIN_FILL_MS = 2_000;

/** The optional receipt address: Stripe's own limit on receipt_email is far above this. */
export const GIVE_EMAIL_MAX = 200;

/**
 * The outcomes the server answers with. Every refusal reads as one of the generic
 * sentences on the page; none says which rule refused it or what the bank said.
 */
export type GiveOutcome =
  | "succeeded"
  | "processing"
  | "requires_action"
  | "declined"
  | "invalid"
  | "retry"
  | "rate"
  | "paused"
  | "unavailable";
