import type { User } from "@prisma/client";

import { prisma } from "../db/client";
import { deviceCredentialFingerprint } from "../security/hash";
import { deviceLabelFor } from "./device-label";
import { hashOpaqueToken, isOpaqueToken, issueOpaqueToken } from "./opaque-token";
import type { SessionData } from "./session";

/**
 * Website sign-ins the server can end.
 *
 * The sealed `vf_session` cookie used to be the whole sign-in: signing out deleted the
 * browser's copy, and any other copy of it kept working for up to 14 days. Now each
 * sign-in is also a `Session` row. The cookie carries the raw id (`webSessionId`,
 * sealed, so a browser can neither read nor forge it); the row holds only its SHA-256.
 * A cookie counts as signed in only while its row exists and has not expired, so
 * signing out, changing the password, resetting it, "sign out everywhere" and deleting
 * the account all end it at once, everywhere.
 *
 * Cookies sealed before this change carry no `webSessionId`. They keep working (nobody
 * is signed out by the deploy) under the old rule, the account's credential version,
 * until iron-session's 14-day seal expires them. Signing out with one rotates that
 * version, which ends every pre-change cookie of the account (rows are not affected).
 */
export const WEB_SESSION_TTL_MS = 14 * 24 * 60 * 60_000;

/** lastSeenAt is written at most this often per session. */
const TOUCH_EVERY_MS = 5 * 60_000;

/** The browser a sign-in comes from. */
export interface WebClient {
  userAgent: string | null | undefined;
  /** The raw `vf_dev_id` cookie (DEVICE_CREDENTIAL_COOKIE); stored only as its HMAC. */
  deviceCredential: string | null | undefined;
}

export async function createWebSession(
  userId: string,
  client: WebClient,
  now: Date = new Date(),
): Promise<string> {
  const raw = issueOpaqueToken("webSession");
  const deviceCredentialHash = deviceCredentialFingerprint(client.deviceCredential);
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashOpaqueToken(raw),
      expiresAt: new Date(now.getTime() + WEB_SESSION_TTL_MS),
      lastSeenAt: now,
      deviceLabel: deviceLabelFor(client.userAgent),
      // So a ban of this device (the signed ban link) ends its sign-ins, and so the
      // sign-in guard knows this browser has signed in to the account (login-guard.ts).
      ...(deviceCredentialHash ? { deviceCredentialHash } : {}),
    },
  });
  return raw;
}

/**
 * A cookie made before server-side sessions: still honoured while the account's
 * credential version matches. NULL (never reset since that column arrived) accepts it.
 */
function legacyCookieCurrent(
  session: Pick<SessionData, "credentialVersion">,
  account: Pick<User, "credentialVersion">,
): boolean {
  return (
    account.credentialVersion == null || session.credentialVersion === account.credentialVersion
  );
}

/**
 * The account a reader's cookie speaks for, or null. One query either way.
 */
export async function userForSession(
  session: Pick<SessionData, "userId" | "role" | "webSessionId" | "credentialVersion">,
  now: Date = new Date(),
): Promise<User | null> {
  if (!session.userId || session.role !== "USER") return null;
  if (session.webSessionId !== undefined) {
    if (!isOpaqueToken("webSession", session.webSessionId)) return null;
    const row = await prisma.session.findUnique({
      where: { tokenHash: hashOpaqueToken(session.webSessionId) },
      include: { user: true },
    });
    if (!row || row.userId !== session.userId) return null;
    if (row.expiresAt.getTime() <= now.getTime()) return null;
    if (row.user.role !== "USER") return null;
    if (!row.lastSeenAt || now.getTime() - row.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
      void Promise.resolve()
        .then(() => prisma.session.update({ where: { id: row.id }, data: { lastSeenAt: now } }))
        .catch(() => undefined);
    }
    return row.user;
  }
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !legacyCookieCurrent(session, user)) return null;
  return user;
}

/** Ends the sign-in this cookie carries, on the server. Safe to call when signed out. */
export async function revokeWebSession(
  session: Pick<SessionData, "userId" | "role" | "webSessionId">,
): Promise<void> {
  if (!session.userId || session.role !== "USER") return;
  if (session.webSessionId && isOpaqueToken("webSession", session.webSessionId)) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashOpaqueToken(session.webSessionId), userId: session.userId },
    });
    return;
  }
  // A pre-change cookie has no row to delete: a new credential version ends it (and
  // every other pre-change cookie of this account; signed-in rows are untouched).
  await prisma.user
    .update({
      where: { id: session.userId },
      data: { credentialVersion: issueOpaqueToken("webSession").slice(4) },
    })
    .catch(() => undefined);
}

/** Ends every website sign-in of an account, except `keepRawId` when given. */
export async function revokeAllWebSessions(userId: string, keepRawId?: string): Promise<number> {
  const keep =
    keepRawId && isOpaqueToken("webSession", keepRawId) ? hashOpaqueToken(keepRawId) : null;
  const result = await prisma.session.deleteMany({
    where: { userId, ...(keep ? { tokenHash: { not: keep } } : {}) },
  });
  return result.count;
}

/**
 * Ends every website sign-in of an account, cookies from before server-side sessions
 * included (a new credential version): "sign out everywhere".
 */
export async function endEveryWebSignIn(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId } }),
    prisma.user.update({
      where: { id: userId },
      data: { credentialVersion: issueOpaqueToken("webSession").slice(4) },
    }),
  ]);
}
