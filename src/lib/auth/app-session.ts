import type { AppSession, User } from "@prisma/client";

import { prisma } from "../db/client";
import { hashOpaqueToken, isOpaqueToken, issueOpaqueToken, sameDigest } from "./opaque-token";

/**
 * App sign-ins (docs/api-v1.md §7): one `AppSession` row per signed-in install.
 *
 * The app holds two opaque secrets in the Keychain / Android Keystore: an access token
 * (1 hour) sent as `Authorization: Bearer`, and a refresh token (60 days, renewed by
 * every refresh) that buys a new pair. The row holds only their SHA-256. Every refresh
 * replaces both and remembers the refresh token it replaced:
 *
 *  - the same old refresh token again within REFRESH_RETRY_GRACE_MS of the refresh
 *    that replaced it (an app whose refresh answer was lost on a bad connection and
 *    asks again) gets a fresh pair once, so a flaky network never signs anyone out.
 *    The window is measured from that first refresh and is not renewed by the retry;
 *  - the replaced token a second time or after the window, or the pair a retry
 *    superseded (`supersededRefreshHash`) coming back, means two holders of one token
 *    (a copied token): the device's session ends and both must sign in again.
 *
 * Signing out deletes the row; "sign out everywhere", a password change or reset and
 * deleting the account delete them all.
 */
export const ACCESS_TOKEN_TTL_MS = 60 * 60_000;
export const REFRESH_TOKEN_TTL_MS = 60 * 24 * 60 * 60_000;
export const REFRESH_RETRY_GRACE_MS = 60_000;
const TOUCH_EVERY_MS = 5 * 60_000;

export const APP_PLATFORMS = ["ios", "android"] as const;
export type AppPlatform = (typeof APP_PLATFORMS)[number];

export interface AppTokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

function freshPair(now: Date) {
  const accessToken = issueOpaqueToken("access");
  const refreshToken = issueOpaqueToken("refresh");
  const accessExpiresAt = new Date(now.getTime() + ACCESS_TOKEN_TTL_MS);
  const refreshExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
  return {
    tokens: {
      accessToken,
      accessTokenExpiresAt: accessExpiresAt.toISOString(),
      refreshToken,
      refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
    } satisfies AppTokens,
    columns: {
      accessTokenHash: hashOpaqueToken(accessToken),
      accessExpiresAt,
      refreshTokenHash: hashOpaqueToken(refreshToken),
      refreshExpiresAt,
    },
  };
}

/** A short, clean device name: printable characters only, at most 80. */
export function cleanDeviceName(name: unknown, platform: AppPlatform): string {
  const text =
    typeof name === "string"
      ? name
          .replace(/[\p{C}]/gu, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80)
      : "";
  return text || (platform === "ios" ? "iPhone or iPad" : "Android device");
}

export async function createAppSession(
  userId: string,
  device: { name?: unknown; platform: AppPlatform },
  now: Date = new Date(),
): Promise<{ session: AppSession; tokens: AppTokens }> {
  const { tokens, columns } = freshPair(now);
  const session = await prisma.appSession.create({
    data: {
      userId,
      ...columns,
      deviceName: cleanDeviceName(device.name, device.platform),
      platform: device.platform,
      createdAt: now,
      lastSeenAt: now,
    },
  });
  return { session, tokens };
}

/** The signed-in member and their device session for an access token, or null. */
export async function authenticateAccessToken(
  raw: unknown,
  now: Date = new Date(),
): Promise<{ user: User; session: AppSession } | null> {
  if (!isOpaqueToken("access", raw)) return null;
  const hash = hashOpaqueToken(raw);
  const row = await prisma.appSession.findUnique({
    where: { accessTokenHash: hash },
    include: { user: true },
  });
  if (!row || !sameDigest(row.accessTokenHash, hash)) return null;
  if (row.accessExpiresAt.getTime() <= now.getTime()) return null;
  if (row.refreshExpiresAt.getTime() <= now.getTime()) return null;
  if (row.user.role !== "USER") return null;
  if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    void Promise.resolve()
      .then(() => prisma.appSession.update({ where: { id: row.id }, data: { lastSeenAt: now } }))
      .catch(() => undefined);
  }
  const { user, ...session } = row;
  return { user, session };
}

export type RefreshOutcome =
  | { ok: true; tokens: AppTokens; userId: string; sessionId: string }
  | { ok: false; reason: "invalid" | "expired" | "reused" };

/** Trade a refresh token for a new pair (see the module comment on reuse). */
export async function refreshAppSession(
  raw: unknown,
  now: Date = new Date(),
): Promise<RefreshOutcome> {
  if (!isOpaqueToken("refresh", raw)) return { ok: false, reason: "invalid" };
  const hash = hashOpaqueToken(raw);
  const current = await prisma.appSession.findUnique({ where: { refreshTokenHash: hash } });
  if (current && sameDigest(current.refreshTokenHash, hash)) {
    if (current.refreshExpiresAt.getTime() <= now.getTime()) {
      await prisma.appSession.deleteMany({ where: { id: current.id } });
      return { ok: false, reason: "expired" };
    }
    return rotate(current.id, current.refreshTokenHash, current.userId, now);
  }
  const replaced = await prisma.appSession.findUnique({ where: { previousRefreshHash: hash } });
  if (replaced && replaced.previousRefreshHash && sameDigest(replaced.previousRefreshHash, hash)) {
    const sinceRotation = replaced.rotatedAt
      ? now.getTime() - replaced.rotatedAt.getTime()
      : Infinity;
    const retriedAlready =
      replaced.regrantedAt != null &&
      replaced.rotatedAt != null &&
      replaced.regrantedAt.getTime() >= replaced.rotatedAt.getTime();
    if (sinceRotation <= REFRESH_RETRY_GRACE_MS && !retriedAlready) {
      // The same app asking again: one fresh pair, once. The window still runs from the
      // refresh that replaced this token (rotatedAt is kept), and the pair this replaces
      // is remembered, so it is known as a copy if it is ever presented.
      return regrant(replaced.id, replaced.refreshTokenHash, replaced.userId, now);
    }
    await prisma.appSession.deleteMany({ where: { id: replaced.id } });
    return { ok: false, reason: "reused" };
  }
  const superseded = await prisma.appSession.findUnique({
    where: { supersededRefreshHash: hash },
  });
  if (
    superseded &&
    superseded.supersededRefreshHash &&
    sameDigest(superseded.supersededRefreshHash, hash)
  ) {
    // A pair that a retry with the older token replaced: two holders of one session.
    await prisma.appSession.deleteMany({ where: { id: superseded.id } });
    return { ok: false, reason: "reused" };
  }
  return { ok: false, reason: "invalid" };
}

async function rotate(
  id: string,
  spentHash: string,
  userId: string,
  now: Date,
): Promise<RefreshOutcome> {
  const { tokens, columns } = freshPair(now);
  // Conditional on the row still holding the token we read, so two refreshes racing
  // with one token cannot both win.
  const result = await prisma.appSession.updateMany({
    where: { id, refreshTokenHash: spentHash },
    data: {
      ...columns,
      previousRefreshHash: spentHash,
      rotatedAt: now,
      lastSeenAt: now,
    },
  });
  if (result.count !== 1) return { ok: false, reason: "invalid" };
  return { ok: true, tokens, userId, sessionId: id };
}

/** The one retry inside the grace window: rotatedAt and previousRefreshHash stay. */
async function regrant(
  id: string,
  currentHash: string,
  userId: string,
  now: Date,
): Promise<RefreshOutcome> {
  const { tokens, columns } = freshPair(now);
  const result = await prisma.appSession.updateMany({
    where: { id, refreshTokenHash: currentHash },
    data: { ...columns, supersededRefreshHash: currentHash, regrantedAt: now, lastSeenAt: now },
  });
  if (result.count !== 1) return { ok: false, reason: "invalid" };
  return { ok: true, tokens, userId, sessionId: id };
}

export async function revokeAppSession(userId: string, sessionId: string): Promise<boolean> {
  const result = await prisma.appSession.deleteMany({ where: { id: sessionId, userId } });
  return result.count > 0;
}

export async function revokeAllAppSessions(userId: string, exceptId?: string): Promise<number> {
  const result = await prisma.appSession.deleteMany({
    where: { userId, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  return result.count;
}

export async function listAppSessions(userId: string, now: Date = new Date()) {
  return prisma.appSession.findMany({
    where: { userId, refreshExpiresAt: { gt: now } },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, deviceName: true, platform: true, createdAt: true, lastSeenAt: true },
  });
}

/** Removes app sessions whose refresh token has run out (the cleanup job). */
export async function pruneExpiredAppSessions(now: Date = new Date()): Promise<number> {
  const result = await prisma.appSession.deleteMany({ where: { refreshExpiresAt: { lt: now } } });
  return result.count;
}
