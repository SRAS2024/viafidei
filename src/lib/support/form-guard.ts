import crypto from "node:crypto";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { getPurposeKey } from "@/lib/security/keys";
import { SUPPORT_FORM_MIN_FILL_MS } from "./fields";

/**
 * The support form's guards against machines, the same three the sign-up form has (see
 * @/lib/auth/signup-guard): a field only a machine fills in, a signed note of when this
 * copy of the form was handed out (refused when it comes back sooner than a person could
 * write a message, or after a day), and what the page's own script writes into the form.
 * The note has its own key, so a sign-up note is no support note and the other way round.
 *
 * The desk may write to the address a request gives, so a bot posting strangers'
 * addresses here would make the desk write to them. These guards and the limits in
 * @/lib/support/limits keep that to what a person could type.
 */

export const SUPPORT_FORM_MAX_AGE_MS = 24 * 60 * 60_000;

const CLOCK_SKEW_MS = 5 * 60_000;

const TOKEN_VERSION = "v1";

// v1.<milliseconds since 1970 in base 36>.<12 random bytes>.<HMAC-SHA256>, all base64url.
const TOKEN_PATTERN = /^v1\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/;

function signatureOf(body: string): Buffer {
  return crypto.createHmac("sha256", getPurposeKey("support-form")).update(body).digest();
}

/** A fresh note for one copy of the form, made when the page is. */
export function issueSupportFormToken(now: number = Date.now()): string {
  const body = `${TOKEN_VERSION}.${now.toString(36)}.${crypto.randomBytes(12).toString("base64url")}`;
  return `${body}.${signatureOf(body).toString("base64url")}`;
}

/** What the page's script writes from the note; the sign-up form's rule, on this note. */
export const supportFormProof = signupFormProof;

export type SupportFormRefusal =
  | "trap_filled"
  | "token_missing"
  | "token_malformed"
  | "token_forged"
  | "too_fast"
  | "expired"
  | "from_future"
  | "no_script"
  | "proof_wrong";

export type SupportFormCheck =
  | { ok: true; nonce: string; issuedAt: number }
  | { ok: false; reason: SupportFormRefusal };

export function checkSupportForm(
  fields: { token: unknown; trap: unknown; proof: unknown },
  now: number = Date.now(),
): SupportFormCheck {
  if (fields.trap !== null && fields.trap !== undefined && fields.trap !== "") {
    return { ok: false, reason: "trap_filled" };
  }
  const token = fields.token;
  if (typeof token !== "string" || token.length === 0) {
    return { ok: false, reason: "token_missing" };
  }
  const match = TOKEN_PATTERN.exec(token);
  if (!match) return { ok: false, reason: "token_malformed" };
  const [, stamp, nonce, signature] = match as unknown as [string, string, string, string];
  const expected = signatureOf(`${TOKEN_VERSION}.${stamp}.${nonce}`);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return { ok: false, reason: "token_forged" };
  }
  const issuedAt = Number.parseInt(stamp, 36);
  const age = now - issuedAt;
  if (age < -CLOCK_SKEW_MS) return { ok: false, reason: "from_future" };
  if (age < SUPPORT_FORM_MIN_FILL_MS) return { ok: false, reason: "too_fast" };
  if (age > SUPPORT_FORM_MAX_AGE_MS) return { ok: false, reason: "expired" };
  if (typeof fields.proof !== "string" || fields.proof.length === 0) {
    return { ok: false, reason: "no_script" };
  }
  if (fields.proof !== supportFormProof(token)) return { ok: false, reason: "proof_wrong" };
  return { ok: true, nonce, issuedAt };
}
