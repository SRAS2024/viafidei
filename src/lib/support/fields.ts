/**
 * The support form's fields and limits, as far as the browser needs to know them. Kept
 * apart from ./form-guard and ./desk, which sign with node:crypto and so cannot reach a
 * client component.
 *
 * The lengths are the ones Averentium's support desk accepts (Help's
 * POST /api/support/viafidei), so nothing the form lets a person type is refused there.
 */

/** The address people may write to instead, shown under the form. */
export const SUPPORT_ADDRESS = "support@averentium.com";

/** What a mail program puts in the subject line when the address is followed. */
export const SUPPORT_MAILTO_SUBJECT = "Via Fidei: ";

export const SUPPORT_LIMITS = {
  name: 120,
  email: 200,
  subject: 200,
  message: 5000,
  /** The shortest message the desk files. */
  messageMin: 2,
} as const;

export const SUPPORT_FIELDS = ["name", "email", "subject", "message"] as const;
export type SupportField = (typeof SUPPORT_FIELDS)[number];

/** The hidden field with the signed moment this copy of the form was handed out. */
export const SUPPORT_FORM_TOKEN_FIELD = "formToken";

/** The hidden field the page's own script fills in (see signupFormProof). */
export const SUPPORT_FORM_PROOF_FIELD = "formProof";

/**
 * The field only a machine fills in. Not "website" (the sign-up form's) so that a bot
 * taught to skip one form's trap is not taught to skip the other's.
 */
export const SUPPORT_FORM_TRAP_FIELD = "homepage";

/** Nobody reads the form, writes a message and sends it within five seconds. */
export const SUPPORT_FORM_MIN_FILL_MS = 5_000;

/** Where a request comes from, as the desk files it. */
export type SupportChannel = "site" | "ios" | "android";

/**
 * Every outcome the page can be sent back with, by a redirect (a post without script)
 * or in the JSON answer the page's own script reads.
 */
export type SupportOutcome =
  | "filed" // the desk has it and gave a number
  | "queued" // stored here; it reaches the desk as soon as the desk can be reached
  | "invalid" // a field is missing or too long (with `field`)
  | "retry" // the form's guards turned it away; send it again
  | "rate" // too many requests from this connection or address for now
  | "busy" // the site-wide daily limit was reached
  | "server"; // it could not be stored; nothing was kept
