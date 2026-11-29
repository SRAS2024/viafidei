import crypto from "node:crypto";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { getPurposeKey } from "@/lib/security/keys";
import { GIVE_FORM_MIN_FILL_MS } from "./config";

/**
 * The Give form's guards against machines, the sign-up form's three (see
 * @/lib/auth/signup-guard): a field only a machine fills in, a signed note of when this
 * copy of the page was handed out (refused when it comes back sooner than a person could
 * choose an amount and pay, or after a day), and what the page's own script writes from
 * the note. The note has its own key, so no other form's note opens this one, and each
 * note starts one gift (spent in @/lib/give/risk).
 */

export const GIVE_FORM_MAX_AGE_MS = 24 * 60 * 60_000;
const CLOCK_SKEW_MS = 5 * 60_000;
const TOKEN_VERSION = "v1";
const TOKEN_PATTERN = /^v1\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/;

function signatureOf(body: string): Buffer {
  return crypto.createHmac("sha256", getPurposeKey("give-form")).update(body).digest();
}

export function issueGiveFormToken(now: number = Date.now()): string {
  const body = `${TOKEN_VERSION}.${now.toString(36)}.${crypto.randomBytes(12).toString("base64url")}`;
  return `${body}.${signatureOf(body).toString("base64url")}`;
}

/** What the page's script writes from the note (the sign-up form's rule, on this note). */
export const giveFormProof = signupFormProof;

export type GiveFormRefusal =
  | "trap_filled"
  | "token_missing"
  | "token_malformed"
  | "token_forged"
  | "too_fast"
  | "expired"
  | "from_future"
  | "no_script"
  | "proof_wrong";

export type GiveFormCheck = { ok: true; nonce: string } | { ok: false; reason: GiveFormRefusal };

export function checkGiveForm(
  fields: { token: unknown; trap: unknown; proof: unknown },
  now: number = Date.now(),
): GiveFormCheck {
  if (fields.trap !== null && fields.trap !== undefined && fields.trap !== "") {
    return { ok: false, reason: "trap_filled" };
  }
  const token = fields.token;
  if (typeof token !== "string" || token.length === 0)
    return { ok: false, reason: "token_missing" };
  const match = TOKEN_PATTERN.exec(token);
  if (!match) return { ok: false, reason: "token_malformed" };
  const [, stamp, nonce, signature] = match as unknown as [string, string, string, string];
  const expected = signatureOf(`${TOKEN_VERSION}.${stamp}.${nonce}`);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return { ok: false, reason: "token_forged" };
  }
  const age = now - Number.parseInt(stamp, 36);
  if (age < -CLOCK_SKEW_MS) return { ok: false, reason: "from_future" };
  if (age < GIVE_FORM_MIN_FILL_MS) return { ok: false, reason: "too_fast" };
  if (age > GIVE_FORM_MAX_AGE_MS) return { ok: false, reason: "expired" };
  if (typeof fields.proof !== "string" || fields.proof.length === 0) {
    return { ok: false, reason: "no_script" };
  }
  if (fields.proof !== giveFormProof(token)) return { ok: false, reason: "proof_wrong" };
  return { ok: true, nonce };
}
