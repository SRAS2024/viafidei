import crypto from "node:crypto";

import { getPurposeKey } from "@/lib/security/keys";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";

/**
 * The app's counterpart of the sign-up form's signed note (./signup-guard.ts).
 *
 * The website's sign-up refuses a post that did not come from its own page, sooner than
 * a person can type, or twice from one copy of the form; those guards stopped the bots
 * of September to November 2026. An app has no page, so it asks
 * `POST /api/v1/auth/registration-token` for a note when its sign-up screen opens and
 * sends it back with the new account. A note is refused when it is forged, younger than
 * APP_REGISTRATION_MIN_MS (no person fills the screen in faster), older than
 * APP_REGISTRATION_MAX_AGE_MS, or already used. The per-connection and site-wide daily
 * caps (takeSignupAllowance) still apply, and the device's attestation is checked
 * (./app-attestation.ts) with the note's nonce as its challenge.
 */
export const APP_REGISTRATION_MIN_MS = 3_000;
export const APP_REGISTRATION_MAX_AGE_MS = 30 * 60_000;
const CLOCK_SKEW_MS = 5 * 60_000;

const PATTERN = /^r1\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

function sign(body: string): Buffer {
  return crypto.createHmac("sha256", getPurposeKey("app-registration")).update(body).digest();
}

export interface IssuedRegistrationToken {
  token: string;
  /** The nonce an attestation (App Attest / Play Integrity) should be bound to. */
  challenge: string;
  notBefore: string;
  expiresAt: string;
}

export function issueAppRegistrationToken(now: number = Date.now()): IssuedRegistrationToken {
  const nonce = crypto.randomBytes(16).toString("base64url");
  const body = `r1.${now.toString(36)}.${nonce}`;
  return {
    token: `${body}.${sign(body).toString("base64url")}`,
    challenge: nonce,
    notBefore: new Date(now + APP_REGISTRATION_MIN_MS).toISOString(),
    expiresAt: new Date(now + APP_REGISTRATION_MAX_AGE_MS).toISOString(),
  };
}

export type AppRegistrationRefusal =
  | "malformed"
  | "forged"
  | "too_fast"
  | "expired"
  | "from_future";

export type AppRegistrationCheck =
  | { ok: true; nonce: string }
  | { ok: false; reason: AppRegistrationRefusal };

export function checkAppRegistrationToken(
  token: unknown,
  now: number = Date.now(),
): AppRegistrationCheck {
  if (typeof token !== "string") return { ok: false, reason: "malformed" };
  const match = PATTERN.exec(token);
  if (!match) return { ok: false, reason: "malformed" };
  const [, stamp, nonce, signature] = match as unknown as [string, string, string, string];
  const expected = sign(`r1.${stamp}.${nonce}`);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return { ok: false, reason: "forged" };
  }
  const age = now - Number.parseInt(stamp, 36);
  if (age < -CLOCK_SKEW_MS) return { ok: false, reason: "from_future" };
  if (age < APP_REGISTRATION_MIN_MS) return { ok: false, reason: "too_fast" };
  if (age > APP_REGISTRATION_MAX_AGE_MS) return { ok: false, reason: "expired" };
  return { ok: true, nonce };
}

/** Spends a note: false when it already made (or tried to make) an account. */
export async function spendAppRegistrationToken(
  nonce: string,
  ip: string | null,
): Promise<boolean> {
  const result = await rateLimit(`app-register:${nonce}`, RATE_POLICIES.signupFormToken, {
    ipAddress: ip,
  });
  return result.ok;
}
