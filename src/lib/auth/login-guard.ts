import { prisma } from "../db/client";
import { deviceCredentialFingerprint, securityFingerprint } from "../security/hash";
import {
  clearRateLimit,
  privateKeyPart,
  rateLimit,
  rateLimitFull,
  RATE_POLICIES,
} from "../security/rate-limit";

/**
 * The per-account sign-in limit, shared by the website and the apps.
 *
 * Many connections sharing out a guessing run against one account are stopped by
 * counting wrong passwords at that account from everywhere together
 * (RATE_POLICIES.loginAccount). Counting every attempt, before the password, would let
 * anyone keep a member out of their own account by sending wrong passwords. So:
 *
 *  - only wrong passwords count (recordSignInFailure, after the check);
 *  - while an account is at its limit, the browsers and app installs that have signed
 *    in to it before (KnownSignInDevice) may still sign in; any other may not try;
 *  - a password reset empties the count (the member's way back on a new device).
 *
 * A device is known by an HMAC of the website's device cookie (vf_dev_id) or of the
 * app's installId, never by the value itself.
 */

/** A browser (its device-credential cookie) or an app install (its installId). */
export type SignInDevice =
  | { kind: "web"; credential: string | null | undefined }
  | { kind: "app"; installId: string | null | undefined };

export function signInDeviceHash(device: SignInDevice): string | null {
  return device.kind === "web"
    ? deviceCredentialFingerprint(device.credential)
    : securityFingerprint("app-install", device.installId);
}

function accountKey(email: string): string {
  return `login-account:${privateKeyPart(email)}`;
}

function normalized(email: string): string {
  return email.trim().toLowerCase();
}

export type SignInGate = { open: true } | { open: false; retryAfterSeconds: number };

/** Whether this device may try a password at this account now. */
export async function signInGate(email: string, device: SignInDevice): Promise<SignInGate> {
  const state = await rateLimitFull(accountKey(email), RATE_POLICIES.loginAccount);
  if (!state.full) return { open: true };
  const retryAfterSeconds = Math.max(1, Math.ceil((state.resetAt - Date.now()) / 1000));
  const deviceHash = signInDeviceHash(device);
  if (!deviceHash) return { open: false, retryAfterSeconds };
  let known: { id: string } | null = null;
  try {
    known = await prisma.knownSignInDevice.findFirst({
      where: { deviceHash, user: { email: normalized(email) } },
      select: { id: true },
    });
  } catch {
    known = null;
  }
  return known ? { open: true } : { open: false, retryAfterSeconds };
}

/** Counts a wrong password (or an unknown address) against the account. */
export async function recordSignInFailure(email: string, ip: string | null): Promise<void> {
  await rateLimit(accountKey(email), RATE_POLICIES.loginAccount, { ipAddress: ip });
}

/** Remembers the device a member just signed in from. Best-effort. */
export async function recordSignInSuccess(
  userId: string,
  device: SignInDevice,
  now: Date = new Date(),
): Promise<void> {
  const deviceHash = signInDeviceHash(device);
  if (!deviceHash) return;
  try {
    await prisma.knownSignInDevice.upsert({
      where: { userId_deviceHash: { userId, deviceHash } },
      create: { userId, deviceHash, createdAt: now, lastSignInAt: now },
      update: { lastSignInAt: now },
    });
  } catch {
    // Remembering the device is a convenience; the sign-in goes ahead regardless.
  }
}

/** A password reset: the account's wrong-password count starts again. */
export async function clearSignInFailures(email: string): Promise<void> {
  await clearRateLimit(accountKey(email));
}

/** Known devices that have not signed in for this long are forgotten (the cleanup job). */
export const KNOWN_DEVICE_TTL_MS = 400 * 24 * 60 * 60_000;
