/**
 * Verifying the email address (docs/api-v1.md §7.6): the rule a typed code is checked by
 * before it is sent (the website's src/lib/auth/email-code-format.ts), and the words for each
 * answer: the website's (`site:auth.verify.*`), and the app's own where an expired link stands
 * above its resend button. Pure and tested.
 */
import { ApiError } from "@/api/errors";
import { pluralMessage, type Translate } from "@/i18n";
import { offlineNow } from "@/offline/network";
import { noAnswerWords } from "@/offline/words";

/** Exactly six digits. */
export const EMAIL_CODE_LENGTH = 6;

/** Spaces, hyphens and dashes a reader may type or paste between the digits. */
const SEPARATORS = /[\s  \-‐-―−.·・]/g;

/**
 * What a member typed, as six ASCII digits, or null. Accepts the code as the email shows it
 * ("123 456"), pasted with a hyphen, or in full-width digits from a Chinese or Korean
 * keyboard ("１２３"), as the server does.
 */
export function normalizeEmailCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 64) return null;
  let text = input;
  try {
    text = text.normalize("NFKC");
  } catch {
    // An engine without normalize: full-width digits are folded below.
  }
  const digits = text
    .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(SEPARATORS, "");
  return new RegExp(`^[0-9]{${EMAIL_CODE_LENGTH}}$`).test(digits) ? digits : null;
}

/** A wrong code says how many tries are left once this few remain (the website's rule). */
const WARN_AT_TRIES_LEFT = 2;

export type CodeRefusal =
  | "format"
  | "invalid_code"
  | "expired"
  | "too_many_tries"
  | "rate_limited"
  | "signed_out"
  | "offline"
  | "error";

export function codeRefusalOf(e: unknown): CodeRefusal {
  if (!(e instanceof ApiError)) return "error";
  if (e.code === "offline") return "offline";
  if (e.status === 401) return "signed_out";
  if (e.status === 429) return "rate_limited";
  if (e.status === 400) {
    if (e.reason === "invalid_code" || e.reason === "expired" || e.reason === "too_many_tries")
      return e.reason;
  }
  return "error";
}

/** "That code is not right. You have 2 tries left." in the reader's own plural. */
const wrongLeft = (t: Translate, count: number): string =>
  pluralMessage(t.locale, "site:auth.verify.code.wrongLeft", count);

/**
 * `offline` (each of these words): the phone is offline now (src/offline/network.ts). No answer
 * came while it is online: Via Fidei is not answering (round 4), never "You're offline".
 */
export function codeRefusalText(
  t: Translate,
  kind: CodeRefusal,
  triesLeft: number | null = null,
  offline = offlineNow(),
): string {
  switch (kind) {
    case "format":
      return t("site:auth.verify.code.format");
    case "invalid_code":
      return triesLeft !== null && triesLeft <= WARN_AT_TRIES_LEFT
        ? wrongLeft(t, triesLeft)
        : t("site:auth.verify.code.wrong");
    case "expired":
      return t("site:auth.verify.code.expired");
    case "too_many_tries":
      return t("site:auth.verify.code.tooManyTries");
    case "rate_limited":
      return t("site:auth.verify.code.rateLimited");
    case "signed_out":
      return t("site:auth.verify.code.signIn");
    case "offline":
      return noAnswerWords(t, offline);
    default:
      return t("site:auth.verify.code.error");
  }
}

export type ResendRefusal =
  "already_verified" | "rate_limited" | "not_sent" | "signed_out" | "offline" | "error";

export function resendRefusalOf(e: unknown): ResendRefusal {
  if (!(e instanceof ApiError)) return "error";
  if (e.code === "offline") return "offline";
  if (e.status === 409) return "already_verified";
  if (e.status === 401) return "signed_out";
  if (e.status === 429) return "rate_limited";
  if (e.status === 503) return "not_sent";
  return "error";
}

export function resendRefusalText(
  t: Translate,
  kind: ResendRefusal,
  offline = offlineNow(),
): string {
  switch (kind) {
    case "already_verified":
      return t("site:auth.verify.alreadyVerified");
    case "rate_limited":
      return t("site:auth.verify.resendRateLimited");
    case "not_sent":
      return t("site:auth.verify.resendDeliveryFailed");
    case "signed_out":
      return t("site:auth.verify.code.signIn");
    case "offline":
      return noAnswerWords(t, offline);
    default:
      return t("site:auth.verify.resendError");
  }
}

export type LinkRefusal =
  "invalid_link" | "expired" | "used" | "rate_limited" | "offline" | "error";

export function linkRefusalOf(e: unknown): LinkRefusal {
  if (!(e instanceof ApiError)) return "error";
  if (e.code === "offline") return "offline";
  if (e.status === 429) return "rate_limited";
  if (e.status === 400) {
    if (e.reason === "invalid_link" || e.reason === "expired" || e.reason === "used")
      return e.reason;
  }
  return "error";
}

/**
 * `resendHere`: the page draws "Resend verification email" under the sentence (logged in). Then an
 * expired link is told by that button's name, not sent to the profile.
 */
export function linkRefusalText(
  t: Translate,
  kind: LinkRefusal,
  resendHere = false,
  offline = offlineNow(),
): string {
  switch (kind) {
    case "invalid_link":
      return t("site:auth.verify.invalidToken");
    case "expired":
      return resendHere
        ? t("account.verifyLinkExpired", { resend: t("site:auth.verify.resend") })
        : t("site:auth.verify.expiredToken");
    case "used":
      return t("site:auth.verify.usedToken");
    case "rate_limited":
      return t("site:auth.verify.code.rateLimited");
    case "offline":
      return noAnswerWords(t, offline);
    default:
      return t("site:auth.verify.code.error");
  }
}

/** A link the member can do something about with a new email (signed in: Resend). */
export function linkNeedsNewEmail(kind: LinkRefusal): boolean {
  return kind === "expired" || kind === "used";
}

/** Worth asking again as it is (no answer came, or the server failed). */
export function linkRetryable(kind: LinkRefusal): boolean {
  return kind === "offline" || kind === "error" || kind === "rate_limited";
}
