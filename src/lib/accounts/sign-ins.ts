import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { logger } from "@/lib/observability";

/**
 * The log of members' sign-ups and sign-ins, and the door each came through: the website,
 * the iPhone and iPad app, or the Android app (migration 0201). The admin console reads it
 * to say how each account is used; `User.firstAppSignInAt`, set here, decides whether an
 * email still offers the apps (src/lib/email/app-badges.ts).
 *
 * A row is written when somebody signs up or signs in, never when an app renews its token
 * or a password change replaces the browser's session. It holds no network address.
 */

export const SIGN_IN_KINDS = ["sign-up", "sign-in"] as const;
export type SignInKind = (typeof SIGN_IN_KINDS)[number];

export const SIGN_IN_DOORS = ["website", "ios", "android"] as const;
export type SignInDoor = (typeof SIGN_IN_DOORS)[number];

/** What the console calls each door (the console is English only). */
export const SIGN_IN_DOOR_LABELS: Record<SignInDoor, string> = {
  website: "Website",
  ios: "iPhone or iPad app",
  android: "Android app",
};

export const SIGN_IN_KIND_LABELS: Record<SignInKind, string> = {
  "sign-up": "Sign-up",
  "sign-in": "Sign-in",
};

export function isSignInDoor(value: unknown): value is SignInDoor {
  return SIGN_IN_DOORS.includes(value as SignInDoor);
}

export function isSignInKind(value: unknown): value is SignInKind {
  return SIGN_IN_KINDS.includes(value as SignInKind);
}

const APP_DOORS: SignInDoor[] = ["ios", "android"];

/**
 * Writes one down. Never throws: a member signs in whether or not the log takes it. An app
 * sign-in also marks the account as one that has used an app, whichever of the two writes
 * fails.
 */
export async function recordMemberSignIn(input: {
  userId: string;
  kind: SignInKind;
  door: SignInDoor;
  deviceLabel?: string | null;
  appVersion?: string | null;
  at?: Date;
}): Promise<void> {
  const at = input.at ?? new Date();
  const wrote = await Promise.allSettled([
    // Wrapped, so that a throw before the promise is refused the same way.
    (async () =>
      prisma.memberSignIn.create({
        data: {
          userId: input.userId,
          at,
          kind: input.kind,
          door: input.door,
          deviceLabel: input.deviceLabel?.trim() || null,
          appVersion: input.appVersion?.trim() || null,
        },
        select: { id: true },
      }))(),
    (async () =>
      input.door === "website"
        ? null
        : prisma.user.updateMany({
            where: { id: input.userId, firstAppSignInAt: null },
            data: { firstAppSignInAt: at },
          }))(),
  ]);
  for (const result of wrote) {
    if (result.status === "rejected") {
      logger.error("accounts.sign_in.not_recorded", {
        userId: input.userId,
        kind: input.kind,
        door: input.door,
        message: (result.reason as Error)?.message ?? "unknown_error",
      });
    }
  }
}

/** A sign-in stays in the log as long as the device it was made on counts as known. */
export const SIGN_IN_LOG_DAYS = 400;

/**
 * The first version of the Agreement that names this log (sections 31(e) and 37). Until a
 * member accepts it, the version they accepted before still holds (section 23(a)), and by
 * that one a login's time and device are kept only until they log out: at most 14 days
 * after a login on the website, and 60 after one in an app.
 */
export const SIGN_IN_LOG_AGREED_SINCE = "2026-12-30";
const WEBSITE_DAYS_UNTIL_AGREED = 14;
const APP_DAYS_UNTIL_AGREED = 60;

/**
 * Sign-ins past their time. The sign-up stays with the account: it says no more than the
 * account's own date, and where it was made; but until the member accepts the version above,
 * its device goes when that login ends.
 */
export async function pruneOldSignIns(now: Date = new Date()): Promise<number> {
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000);
  // The columns hold UTC without a zone.
  const utc = (at: Date) => Prisma.sql`(${at}::timestamptz AT TIME ZONE 'UTC')`;
  const old = await prisma.memberSignIn.deleteMany({
    where: { kind: "sign-in", at: { lt: daysAgo(SIGN_IN_LOG_DAYS) } },
  });
  const notAgreed = Prisma.sql`NOT EXISTS (
    SELECT 1 FROM "AgreementAcceptance" a
    WHERE a."userId" = m."userId" AND a."version" >= ${SIGN_IN_LOG_AGREED_SINCE}
  )`;
  // No row names its session: it is the one made within minutes of it.
  const loggedOut = Prisma.sql`NOT EXISTS (
    SELECT 1 FROM "Session" s
    WHERE s."userId" = m."userId" AND m."door" = 'website' AND s."expiresAt" > ${utc(now)}
      AND s."createdAt" BETWEEN m."at" - INTERVAL '5 minutes' AND m."at" + INTERVAL '5 minutes'
  ) AND NOT EXISTS (
    SELECT 1 FROM "AppSession" p
    WHERE p."userId" = m."userId" AND p."platform" = m."door"
      AND p."refreshExpiresAt" > ${utc(now)}
      AND p."createdAt" BETWEEN m."at" - INTERVAL '5 minutes' AND m."at" + INTERVAL '5 minutes'
  )`;
  const ended = await prisma.$executeRaw`
    DELETE FROM "MemberSignIn" m
    WHERE m."kind" = 'sign-in' AND ${notAgreed} AND (
      m."at" < ${utc(daysAgo(APP_DAYS_UNTIL_AGREED))}
      OR (m."door" = 'website' AND m."at" < ${utc(daysAgo(WEBSITE_DAYS_UNTIL_AGREED))})
      OR (${loggedOut})
    )`;
  await prisma.$executeRaw`
    UPDATE "MemberSignIn" m SET "deviceLabel" = NULL
    WHERE m."kind" = 'sign-up' AND m."deviceLabel" IS NOT NULL
      AND ${notAgreed} AND ${loggedOut}`;
  return old.count + ended;
}

/** Which doors an account has come through, and when it was last seen to sign in. */
export type MemberDoors = {
  website: boolean;
  ios: boolean;
  android: boolean;
  /** Either app. */
  app: boolean;
  /** The door the account was made at, when known. */
  signedUpAt: SignInDoor | null;
  lastSignInAt: Date | null;
};

const NO_DOORS: MemberDoors = {
  website: false,
  ios: false,
  android: false,
  app: false,
  signedUpAt: null,
  lastSignInAt: null,
};

/** The doors of each of these accounts (one query). Every id asked for is in the answer. */
export async function doorsForMembers(userIds: string[]): Promise<Map<string, MemberDoors>> {
  const doors = new Map<string, MemberDoors>(userIds.map((id) => [id, { ...NO_DOORS }]));
  if (userIds.length === 0) return doors;
  const rows = await prisma.memberSignIn.groupBy({
    by: ["userId", "door", "kind"],
    where: { userId: { in: userIds } },
    _max: { at: true },
  });
  for (const row of rows) {
    const member = doors.get(row.userId);
    if (!member || !isSignInDoor(row.door)) continue;
    member[row.door] = true;
    if (row.door !== "website") member.app = true;
    if (row.kind === "sign-up") member.signedUpAt = row.door;
    const last = row._max.at;
    if (last && (!member.lastSignInAt || last > member.lastSignInAt)) member.lastSignInAt = last;
  }
  return doors;
}

/** "Website", "App", "Website and App", or "Not known" for an account with no sign-in on file. */
export function doorsInWords(doors: Pick<MemberDoors, "website" | "app">): string {
  if (doors.website && doors.app) return "Website and App";
  if (doors.website) return "Website";
  if (doors.app) return "App";
  return "Not known";
}

export type SignInFilter = {
  userId?: string;
  kind?: SignInKind;
  /** One door, or "app" for either app. */
  door?: SignInDoor | "app";
  from?: Date;
  /** Before this moment, not at it. */
  before?: Date;
};

function whereFor(filter: SignInFilter): Prisma.MemberSignInWhereInput {
  return {
    ...(filter.userId ? { userId: filter.userId } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
    ...(filter.door ? { door: filter.door === "app" ? { in: APP_DOORS } : filter.door } : {}),
    ...(filter.from || filter.before
      ? {
          at: {
            ...(filter.from ? { gte: filter.from } : {}),
            ...(filter.before ? { lt: filter.before } : {}),
          },
        }
      : {}),
  };
}

export type MemberSignInRow = {
  id: string;
  at: Date;
  kind: SignInKind;
  door: SignInDoor;
  deviceLabel: string | null;
  appVersion: string | null;
  member: { id: string; email: string; firstName: string; lastName: string };
};

/** One page of the log, newest first, with how many there are in all. */
export async function listMemberSignIns(
  filter: SignInFilter = {},
  page: { skip?: number; take?: number } = {},
): Promise<{ rows: MemberSignInRow[]; total: number }> {
  const where = whereFor(filter);
  const [rows, total] = await Promise.all([
    prisma.memberSignIn.findMany({
      where,
      orderBy: [{ at: "desc" }, { id: "desc" }],
      skip: page.skip ?? 0,
      take: page.take ?? 50,
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
    }),
    prisma.memberSignIn.count({ where }),
  ]);
  return {
    rows: rows.map((row) => ({
      id: row.id,
      at: row.at,
      kind: row.kind as SignInKind,
      door: row.door as SignInDoor,
      deviceLabel: row.deviceLabel,
      appVersion: row.appVersion,
      member: row.user,
    })),
    total,
  };
}

export async function countMemberSignIns(filter: SignInFilter = {}): Promise<number> {
  return prisma.memberSignIn.count({ where: whereFor(filter) });
}
