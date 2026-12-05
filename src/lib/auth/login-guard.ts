import { prisma } from "../db/client";
import { logger } from "../observability/logger";
import { deviceCredentialFingerprint, securityFingerprint } from "../security/hash";
import {
  clearRateLimit,
  privateKeyPart,
  rateLimit,
  rateLimitFull,
  releaseRateLimit,
  RATE_POLICIES,
} from "../security/rate-limit";
import { reportSuspiciousActivity } from "../security/security-events";

/**
 * The sign-in limits, shared by the website and the apps.
 *
 * Many connections sharing out a guessing run against one account are stopped by
 * counting wrong passwords at that account from everywhere together
 * (RATE_POLICIES.loginAccount). One connection trying one breached password at each of
 * many accounts (credential stuffing) never fills that, so wrong passwords are also
 * counted per connection, at every account together (RATE_POLICIES.loginNetwork; an
 * IPv6 /64 is one connection). And wrong passwords on the whole site warn the
 * administrator when many connections guess together (RATE_POLICIES.loginSiteAlarm), at
 * most a few emails a day, without refusing anyone.
 *
 * Counting every attempt would let anyone keep a member out of their own account, or
 * everyone behind a shared address out of theirs. So:
 *
 *  - in the end only wrong passwords count. At the account they are counted after the
 *    check (recordSignInFailure). At the connection each attempt takes its place first,
 *    in one step of the database (signInGate), so a burst of attempts sent all at once
 *    cannot all pass before any is counted; the place is given back (releaseSignInSlot)
 *    when the password is right or the attempt is refused for another reason;
 *  - while an account or a connection is at its limit, the browsers and app installs
 *    that have signed in to the account before (KnownSignInDevice) may still sign in;
 *    any other may not try;
 *  - a password reset empties the account's count, and the browser that made the reset
 *    is remembered for the account, so the member's way back works on a new device even
 *    while the connection they share is held;
 *  - a connection is held for at most the 15-minute window, never a day: a parish hall's
 *    Wi-Fi or a phone carrier's shared address holds many members.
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

/** The first four groups (the /64) of an IPv6 address, or null when it is not one. */
function ipv6Prefix64(ip: string): string | null {
  let host: string;
  try {
    // The URL parser checks the address and writes it one way (lower case, zeros run
    // together, an IPv4 tail as hex), so differently written forms of it agree.
    host = new URL(`http://[${ip}]/`).hostname;
  } catch {
    return null;
  }
  const inner = host.slice(1, -1);
  const split = inner.indexOf("::");
  const head = split === -1 ? inner : inner.slice(0, split);
  const tail = split === -1 ? "" : inner.slice(split + 2);
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const zeros = 8 - headGroups.length - tailGroups.length;
  if (split === -1 ? zeros !== 0 : zeros < 0) return null;
  const groups = [...headGroups, ...Array<string>(zeros).fill("0"), ...tailGroups];
  return groups.slice(0, 4).join(":");
}

/**
 * The connection a sign-in is counted against: the IPv4 address itself, or the /64 of an
 * IPv6 address (one home or phone holds a whole /64, so counting single IPv6 addresses
 * would give one attacker billions of allowances). Unknown addresses share one bucket.
 */
export function signInNetwork(ip: string | null | undefined): string {
  const value = (ip ?? "").trim();
  if (!value || value === "0.0.0.0" || value === "unknown") return "unknown";
  const v4 = value.replace(/^::ffff:/i, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return v4;
  const prefix = value.includes(":") ? ipv6Prefix64(value) : null;
  return prefix ? `${prefix}::/64` : value.toLowerCase().slice(0, 64);
}

function networkKey(ip: string | null | undefined): string {
  return `login-network:${signInNetwork(ip)}`;
}

const SITE_ALARM_KEY = "login-site-failures";
const SITE_ALARM_EMAIL_KEY = "security-alerts:login-site";

/**
 * Why a device may not try now. "account": many wrong passwords at this account (the
 * member is told so, and offered a reset); "network": many wrong passwords from this
 * connection at any accounts (the visitor is told for how long, and that a reset in this
 * browser, or another network, lets them in now).
 */
export type SignInGate =
  | { open: true }
  | { open: false; reason: "account" | "network"; retryAfterSeconds: number };

/** Whether this browser or app install has signed in to the account before. */
async function hasSignedInBefore(
  device: SignInDevice,
  account: { email: string } | { userId: string },
): Promise<boolean> {
  const deviceHash = signInDeviceHash(device);
  if (!deviceHash) return false;
  try {
    const known = await prisma.knownSignInDevice.findFirst({
      where:
        "userId" in account
          ? { userId: account.userId, deviceHash }
          : { deviceHash, user: { email: normalized(account.email) } },
      select: { id: true },
    });
    return Boolean(known);
  } catch {
    return false;
  }
}

/** Whether this browser or app install has signed in to this account (by id) before. */
export function isKnownDeviceForUser(userId: string, device: SignInDevice): Promise<boolean> {
  return hasSignedInBefore(device, { userId });
}

function secondsUntil(resetAt: number): number {
  return Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
}

/**
 * Whether this device, on this connection, may try a password at this account now.
 *
 * Takes this attempt's place in the connection's count first, in one step of the
 * database, so attempts sent all at once are counted one after another and cannot all
 * slip past the limit. When the gate opens the place stays taken while the password is
 * checked: the caller gives it back with releaseSignInSlot unless the password turns out
 * wrong (or the address unknown), so in the end only wrong passwords count. When the gate
 * stays shut the place is given back here.
 */
export async function signInGate(
  email: string,
  device: SignInDevice,
  ip: string | null,
): Promise<SignInGate> {
  const [network, account] = await Promise.all([
    rateLimit(networkKey(ip), RATE_POLICIES.loginNetwork, { ipAddress: ip }),
    rateLimitFull(accountKey(email), RATE_POLICIES.loginAccount),
  ]);
  if (network.ok && !account.full) return { open: true };
  if (await hasSignedInBefore(device, { email })) return { open: true };
  // Refused before the password: this attempt was not a wrong password.
  await releaseSignInSlot(ip);
  if (account.full) {
    return { open: false, reason: "account", retryAfterSeconds: secondsUntil(account.resetAt) };
  }
  return { open: false, reason: "network", retryAfterSeconds: secondsUntil(network.resetAt) };
}

/**
 * Gives back the place an attempt took in its connection's count (signInGate): the
 * password was right, or the attempt ended for a reason other than a wrong password.
 */
export async function releaseSignInSlot(ip: string | null): Promise<void> {
  await releaseRateLimit(networkKey(ip));
}

/**
 * The administrator's warning when wrong passwords pile up across the whole site. A
 * long run reaches the alarm every 15 minutes, so at most RATE_POLICIES
 * .loginSiteAlarmEmails of these are emailed a day; later ones are still recorded.
 */
function warnOfSiteWideFailures(): void {
  const policy = RATE_POLICIES.loginSiteAlarm;
  const minutes = Math.round(policy.windowMs / 60_000);
  const perDay = RATE_POLICIES.loginSiteAlarmEmails.max;
  logger.warn("auth.login.site_failures", { failures: policy.max, minutes });
  void reportSuspiciousActivity({
    kind: "member_sign_in_failures_site_wide",
    summary: `${policy.max} wrong passwords at member accounts across the site within ${minutes} minutes. Each connection may try only ${RATE_POLICIES.loginNetwork.max} in ${minutes} minutes, so many connections are guessing together: possibly a credential-stuffing run with passwords leaked from other sites.`,
    route: "/api/auth/login",
    attemptedAction: "member_sign_in",
    recommendedAction: `Look at the security events and the request logs for the connections involved. Nothing has been blocked by this warning; members whose passwords were leaked elsewhere should change them. At most ${perDay} of these warnings are emailed a day; any more are still recorded in the security events.`,
    emailAllowance: { key: SITE_ALARM_EMAIL_KEY, policy: "loginSiteAlarmEmails" },
  }).catch(() => undefined);
}

/**
 * Counts a wrong password (or an unknown address) against the account and on the whole
 * site, where the administrator is warned once a window. Its connection's count already
 * holds it: the place the attempt took at the gate (signInGate) is kept.
 */
export async function recordSignInFailure(email: string, ip: string | null): Promise<void> {
  const [, site] = await Promise.all([
    rateLimit(accountKey(email), RATE_POLICIES.loginAccount, { ipAddress: ip }),
    rateLimit(SITE_ALARM_KEY, RATE_POLICIES.loginSiteAlarm),
  ]);
  // The one failure that brings the site's count to the limit (count === max) warns;
  // the ones after it in the same window do not.
  if (site.ok && site.remaining === 0) warnOfSiteWideFailures();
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

/**
 * A password reset made in this browser: it proved the member reads the account's email,
 * so the browser is remembered for the account like one that signed in. Without this, a
 * member on a connection held by someone else's guessing (a shared phone network or
 * public Wi-Fi) could not sign in on a new device even after resetting the password.
 */
export async function rememberResetDevice(userId: string, device: SignInDevice): Promise<void> {
  await recordSignInSuccess(userId, device);
}

/** A password reset: the account's wrong-password count starts again. */
export async function clearSignInFailures(email: string): Promise<void> {
  await clearRateLimit(accountKey(email));
}

/** Known devices that have not signed in for this long are forgotten (the cleanup job). */
export const KNOWN_DEVICE_TTL_MS = 400 * 24 * 60 * 60_000;
