import crypto from "node:crypto";

import { getPurposeKey } from "@/lib/security/keys";
import { privateMailboxKeyPart, rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { takePlaces, type Place, type PlacesTaken } from "@/lib/security/rate-limit-group";

import { signInNetwork } from "./login-guard";

/**
 * What stands between a script and the apps' sign-up (POST /api/v1/auth/register,
 * docs/api-v1.md §7.2): a signed note, and the limits on the accounts and the emails.
 *
 * The note is the app's counterpart of the sign-up form's (./signup-guard.ts). The
 * website's sign-up refuses a post that did not come from its own page, sooner than a
 * person can type, or twice from one copy of the form; those guards stopped the bots of
 * September to November 2026. An app has no page, so it asks
 * `POST /api/v1/auth/registration-token` for a note when its sign-up screen opens and
 * sends it back with the new account. A note is refused when it is forged, younger than
 * APP_REGISTRATION_MIN_MS (no person fills the screen in faster), older than
 * APP_REGISTRATION_MAX_AGE_MS, or already used.
 *
 * The limits (RATE_POLICIES `app…`) are wide on purpose: the apps open only with an
 * account, and one address can hold many people (a parish that announces the app on a
 * Sunday is one Wi-Fi, a phone carrier puts thousands behind one address). What a bot would
 * want here is the email a new account sends to whatever address it gave, so the emails are
 * what is held tightly (takeAppWelcomeAllowance): past them the account is made all the
 * same, and the app says the email could not be sent and offers Resend. Many new accounts
 * in a day tell the administrator (./new-accounts.ts). No check of the device stands behind
 * any of this (./app-attestation.ts).
 *
 * A "connection" is the address Railway's edge saw (getEdgeClientIp), an IPv6 /64 counted
 * as one (signInNetwork), as for sign-in.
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
  /** The note's nonce: what a device check would have the device sign (./app-attestation.ts). */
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

/**
 * One of this connection's tries of the hour, taken before the accounts are asked about the
 * address, so a burst cannot slip past. Given back when it makes an account: what stays
 * counted is the tries that made none, so nobody is refused because others signed up here.
 */
export function takeAppSignupTry(ip: string): Promise<PlacesTaken> {
  return takePlaces([
    [
      {
        key: `app-register:${signInNetwork(ip)}`,
        policy: "appRegister",
        context: { ipAddress: ip },
      },
    ],
  ]);
}

/**
 * One more account today: for this connection, and in the apps together. Taken just before
 * the account is made, and given back when none is.
 */
export function takeAppSignupAllowance(ip: string): Promise<PlacesTaken> {
  return takePlaces([
    [
      {
        key: `app-register-day:${signInNetwork(ip)}`,
        policy: "appRegisterDaily",
        context: { ipAddress: ip },
      },
    ],
    [{ key: "app-register-site-day", policy: "appRegisterSiteDaily" }],
  ]);
}

/**
 * One more email sent by itself to a new account today: for this connection, to this mailbox
 * (counted with Resend's, ./email-verification.ts), and in the apps together. Taken once the
 * account is made, and given back when the email does not go out.
 */
export function takeAppWelcomeAllowance(ip: string, email: string): Promise<PlacesTaken> {
  return takePlaces([
    [
      {
        key: `app-welcome-day:${signInNetwork(ip)}`,
        policy: "appWelcomeDaily",
        context: { ipAddress: ip },
      },
      verificationMailbox(email),
    ],
    [{ key: "app-welcome-site-day", policy: "appWelcomeSiteDaily" }],
  ]);
}

/**
 * The day's verification emails to one mailbox, whoever asks and for however many accounts:
 * an account deleted and made again, or one person's maria+1@, maria+2@ …, must not let one
 * connection fill somebody's inbox.
 */
export function verificationMailbox(email: string): Place {
  return {
    key: `verify-email-mailbox-day:${privateMailboxKeyPart(email)}`,
    policy: "emailVerificationMailboxDaily",
  };
}
