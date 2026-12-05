/**
 * The six-digit code that travels with every email-verification link (owner, 2026-12-05:
 * the email says "Verify email", and the member may instead type its code on the website or
 * in the apps, so an email read on another device still verifies the address).
 *
 * The rules, kept in src/lib/auth/tokens.ts (verifyEmailCode) and pinned by its tests:
 *  - six digits from the CSPRNG (`crypto.randomInt`, no modulo bias), zero-padded;
 *  - one per verification link, on the link's own row, for the link's own 24 hours;
 *  - at most EMAIL_CODE_MAX_TRIES tries at it; then the code stops working and the link in
 *    the same email still works;
 *  - checked only for the signed-in member it was sent to, under per-account and
 *    per-connection limits (RATE_POLICIES.emailCodeAccount / emailCodeNetwork);
 *  - stored only as an HMAC under its own purpose key (security/keys.ts "email-code"),
 *    salted with the row's token hash, compared in constant time; never logged, never
 *    returned by any endpoint, and written nowhere but the email.
 *
 * This file has no database import, so the browser tests can make a code's hash too.
 */
import crypto from "node:crypto";

import { getPurposeKey } from "../security/keys";

import { EMAIL_CODE_LENGTH } from "./email-code-format";

export { EMAIL_CODE_LENGTH, formatEmailCode, normalizeEmailCode } from "./email-code-format";

/** Tries at one code before it stops working (the link in the same email still works). */
export const EMAIL_CODE_MAX_TRIES = 5;

/** A new code: six digits from the CSPRNG, "000123" included. */
export function generateEmailCode(): string {
  return String(crypto.randomInt(0, 10 ** EMAIL_CODE_LENGTH)).padStart(EMAIL_CODE_LENGTH, "0");
}

/**
 * The stored form of a code: HMAC-SHA256 under the "email-code" subkey, salted with the
 * verification row's token hash, so the same code on two rows never stores the same value
 * and the million possible codes cannot be tried against a table dump without the key.
 */
export function emailCodeHash(tokenHash: string, code: string): string {
  return crypto
    .createHmac("sha256", getPurposeKey("email-code"))
    .update(`email-code:${tokenHash}:${code}`)
    .digest("hex");
}

/** Constant-time comparison of two stored-form hashes (hex strings). */
export function emailCodeHashesMatch(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}
