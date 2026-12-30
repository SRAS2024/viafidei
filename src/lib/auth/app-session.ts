import type { AppSession, User } from "@prisma/client";

import { prisma } from "../db/client";
import { accountGone } from "../db/member";
import { hashOpaqueToken, isOpaqueToken, issueOpaqueToken, sameDigest } from "./opaque-token";

/**
 * App sign-ins (docs/api-v1.md §7): one `AppSession` row per signed-in install.
 *
 * The app holds two opaque secrets in the Keychain / Android Keystore: an access token
 * (1 hour) sent as `Authorization: Bearer`, and a refresh token (60 days, renewed by
 * every refresh) that buys a new pair. The row holds only their SHA-256. Every refresh
 * replaces both and remembers the refresh token it replaced. Whether that old token may
 * still be used is told by the pair that replaced it, never by a clock:
 *
 *  - as long as nobody has used the new pair (no call with its access token, no refresh
 *    with its refresh token), the answer that carried it has reached nobody: the old token
 *    is the app asking again, a minute or a month later, and is granted a pair again, as
 *    often as the answer is lost. So a bad connection never signs anyone out. Each such
 *    pair takes the place of the unused one before it, whose access token opens nothing
 *    from then on;
 *  - once the pair has been used, the app has it, and the old token in anyone's hand is a
 *    copy of it: the device's session ends and both holders must sign in again. The same
 *    goes for the refresh token of an unused pair that was replaced
 *    (`supersededRefreshHash`) when it comes back after a newer one has been used. Before
 *    that it is granted too: two requests of one app may reach the server in the wrong
 *    order, and then the answer the app has is that one.
 *
 * `lastSeenAt` says which of the two it is. A refresh sets it to the moment of the grant,
 * and the first call with the new access token always writes a later one, before it is
 * answered (`authenticateAccessToken`).
 *
 * Signing out deletes the row; "sign out everywhere", a password change or reset and
 * deleting the account delete them all. While an admin has the account on hold
 * (src/lib/accounts/holds.ts) neither token opens anything, whatever rows there are.
 */
export const ACCESS_TOKEN_TTL_MS = 60 * 60_000;
export const REFRESH_TOKEN_TTL_MS = 60 * 24 * 60 * 60_000;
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
  const clean =
    typeof name === "string"
      ? name
          .replace(/[\p{C}]/gu, "")
          .replace(/\s+/g, " ")
          .trim()
      : "";
  // Counted in whole characters: half of an emoji is not text the database takes.
  const text = [...clean].slice(0, 80).join("");
  return text || (platform === "ios" ? "iPhone or iPad" : "Android device");
}

export async function createAppSession(
  userId: string,
  device: { name?: unknown; platform: AppPlatform },
  now: Date = new Date(),
): Promise<{ session: AppSession; tokens: AppTokens }> {
  const { tokens, columns } = freshPair(now);
  const session = await prisma.appSession
    .create({
      data: {
        userId,
        ...columns,
        deviceName: cleanDeviceName(device.name, device.platform),
        platform: device.platform,
        createdAt: now,
        lastSeenAt: now,
      },
    })
    .catch(accountGone);
  return { session, tokens };
}

/** When the row's present pair was granted; a sign-in's own pair replaced none. */
function grantedAt(row: Pick<AppSession, "rotatedAt" | "regrantedAt">): number {
  return Math.max(row.rotatedAt?.getTime() ?? 0, row.regrantedAt?.getTime() ?? 0);
}

/** Whether anyone has made a call with the row's present pair. */
function pairUsed(row: AppSession): boolean {
  return row.lastSeenAt.getTime() > grantedAt(row);
}

/**
 * The signed-in member and their device session for an access token, or null. The first use
 * of a pair that a refresh granted is written down before the call goes on, because it makes
 * the refresh token before it a copy; after that the device's last use is kept to a few
 * minutes.
 */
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
  if (row.user.role !== "USER" || row.user.heldAt) return null;
  // Only ever on this pair: a refresh that comes in between has granted another, and that one
  // has not been used.
  const thisPair = { id: row.id, accessTokenHash: hash };
  if (grantedAt(row) > 0 && !pairUsed(row)) {
    const used = await prisma.appSession.updateMany({
      where: thisPair,
      data: { lastSeenAt: new Date(Math.max(now.getTime(), grantedAt(row) + 1)) },
    });
    if (used.count !== 1) return null;
  } else if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    void Promise.resolve()
      .then(() => prisma.appSession.updateMany({ where: thisPair, data: { lastSeenAt: now } }))
      .catch(() => undefined);
  }
  const { user, ...session } = row;
  return { user, session };
}

/** "busy" ends nothing: the app keeps its token and asks again. Any other refusal is final. */
export type RefreshOutcome =
  | { ok: true; tokens: AppTokens; userId: string; sessionId: string }
  | { ok: false; reason: "invalid" | "expired" | "reused" | "busy" };

/** How often a refresh that met another one of the same session looks again. */
const LOOKS = 12;

/** Trade a refresh token for a new pair (see the module comment on an old one coming back). */
export async function refreshAppSession(
  raw: unknown,
  now: Date = new Date(),
): Promise<RefreshOutcome> {
  if (!isOpaqueToken("refresh", raw)) return { ok: false, reason: "invalid" };
  const hash = hashOpaqueToken(raw);
  // Every grant names the row as it was read. Requests that arrive together cannot both be
  // granted from one reading: the second looks again, and finds the first one's pair unused.
  for (let look = 0; look < LOOKS; look += 1) {
    const row = await prisma.appSession.findFirst({
      where: {
        OR: [
          { refreshTokenHash: hash },
          { previousRefreshHash: hash },
          { supersededRefreshHash: hash },
        ],
        // On hold: as if the row had gone, which is what the hold did to those it found.
        user: { heldAt: null },
      },
    });
    const is = (stored: string | null) => stored !== null && sameDigest(stored, hash);
    if (
      !row ||
      !(is(row.refreshTokenHash) || is(row.previousRefreshHash) || is(row.supersededRefreshHash))
    ) {
      return { ok: false, reason: "invalid" };
    }
    if (row.refreshExpiresAt.getTime() <= now.getTime()) {
      await prisma.appSession.deleteMany({ where: { id: row.id } });
      return { ok: false, reason: "expired" };
    }
    const tokens = is(row.refreshTokenHash)
      ? await grantNext(row, hash, now)
      : await grantAgain(row, is(row.previousRefreshHash), hash, now);
    if (tokens === "reused") {
      // Unused a moment ago, and used while this request was on its way: the app may have sent
      // both. Asked again, the token is plainly a copy, or nobody asks.
      if (look > 0) return { ok: false, reason: "busy" };
      await prisma.appSession.deleteMany({ where: { id: row.id } });
      return { ok: false, reason: "reused" };
    }
    if (tokens) return { ok: true, tokens, userId: row.userId, sessionId: row.id };
  }
  return { ok: false, reason: "busy" };
}

/** The present refresh token, spent: it is the one to be remembered from now on. */
async function grantNext(row: AppSession, spentHash: string, now: Date): Promise<AppTokens | null> {
  const { tokens, columns } = freshPair(now);
  const result = await prisma.appSession.updateMany({
    where: { id: row.id, refreshTokenHash: row.refreshTokenHash },
    data: {
      ...columns,
      previousRefreshHash: spentHash,
      rotatedAt: now,
      regrantedAt: null,
      lastSeenAt: now,
    },
  });
  return result.count === 1 ? tokens : null;
}

/**
 * An older refresh token: a pair again while the one that replaced it is unused, "reused" once
 * it is not. `previous` is the token the present pair replaced. The other is the token of an
 * unused pair that such a grant replaced; the app that asks with it has that answer and not the
 * later one, so from then on it is the token the present pair replaced.
 */
async function grantAgain(
  row: AppSession,
  previous: boolean,
  hash: string,
  now: Date,
): Promise<AppTokens | "reused" | null> {
  // A pair replaced before the last refresh is older than a pair that has been used.
  const ofThisRefresh = row.regrantedAt !== null && row.regrantedAt >= (row.rotatedAt ?? 0);
  if (pairUsed(row) || (!previous && !ofThisRefresh)) return "reused";
  const { tokens, columns } = freshPair(now);
  const result = await prisma.appSession.updateMany({
    // Also not used in the meantime.
    where: { id: row.id, refreshTokenHash: row.refreshTokenHash, lastSeenAt: row.lastSeenAt },
    data: {
      ...columns,
      supersededRefreshHash: row.refreshTokenHash,
      regrantedAt: now,
      lastSeenAt: now,
      ...(previous ? {} : { previousRefreshHash: hash, rotatedAt: now }),
    },
  });
  return result.count === 1 ? tokens : null;
}

export async function revokeAppSession(userId: string, sessionId: string): Promise<boolean> {
  const result = await prisma.appSession.deleteMany({ where: { id: sessionId, userId } });
  return result.count > 0;
}

export async function listAppSessions(userId: string, now: Date = new Date()) {
  return prisma.appSession.findMany({
    where: { userId, refreshExpiresAt: { gt: now } },
    orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
    select: { id: true, deviceName: true, platform: true, createdAt: true, lastSeenAt: true },
  });
}

/** Removes app sessions whose refresh token has run out (the cleanup job). */
export async function pruneExpiredAppSessions(now: Date = new Date()): Promise<number> {
  const result = await prisma.appSession.deleteMany({ where: { refreshExpiresAt: { lt: now } } });
  return result.count;
}
