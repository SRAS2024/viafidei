import type { Prisma } from "@prisma/client";

import { memberName } from "@/lib/accounts/member-actions";
import {
  doorsForMembers,
  SIGN_IN_DOOR_LABELS,
  usesInWords,
  type MemberDoors,
} from "@/lib/accounts/sign-ins";
import type { MemberSessionRef } from "@/lib/accounts/holds";
import { listAppSessions } from "@/lib/auth/app-session";
import { prisma } from "@/lib/db/client";
import { emailForRisk, riskHash } from "@/lib/give/risk";
import { cleanText } from "@/lib/support/markup";
import { pageWindow, type PageWindow } from "@/lib/support/pagination";

/**
 * What the console's Accounts pages read: the list with its filters and its search, and one
 * account with its open sign-ins, its agreements and its gifts.
 *
 * Members only: a User row with the role ADMIN is not one, and the console's own people are
 * elsewhere (src/lib/admin/directory.ts). Never a password hash or a token, and nothing of what
 * a member saved, wrote or prayed: that is theirs, and no page of the console shows it.
 */

export const MEMBERS_PER_PAGE = 50;

/** The list's filters. The three in the middle say which doors an account has come through. */
export const MEMBER_SHOWS = ["all", "website", "app", "both", "held"] as const;
export type MemberShow = (typeof MEMBER_SHOWS)[number];

export const MEMBER_SHOW_LABELS: Record<MemberShow, string> = {
  all: "All accounts",
  website: "Website only",
  app: "App only",
  both: "Website and app",
  held: "On hold",
};

export function isMemberShow(value: unknown): value is MemberShow {
  return MEMBER_SHOWS.includes(value as MemberShow);
}

const WEBSITE_ROW = { door: "website" };
const APP_ROW = { door: { in: ["ios", "android"] } };

/**
 * Read from the same record as the list's Uses column, so a filter and its rows agree. An app
 * sign-in more than 400 days ago is gone from the log, and `firstAppSignInAt` still tells.
 */
const USED_WEBSITE: Prisma.UserWhereInput = { signIns: { some: WEBSITE_ROW } };
const NEVER_WEBSITE: Prisma.UserWhereInput = { signIns: { none: WEBSITE_ROW } };
const USED_APP: Prisma.UserWhereInput = {
  OR: [{ firstAppSignInAt: { not: null } }, { signIns: { some: APP_ROW } }],
};
const NEVER_APP: Prisma.UserWhereInput = { firstAppSignInAt: null, signIns: { none: APP_ROW } };

const SHOW_WHERE: Record<MemberShow, Prisma.UserWhereInput[]> = {
  all: [],
  website: [USED_WEBSITE, NEVER_APP],
  app: [USED_APP, NEVER_WEBSITE],
  both: [USED_WEBSITE, USED_APP],
  held: [{ heldAt: { not: null } }],
};

/** What was typed into the search, or null when it is too short or too long to look for. */
export function memberSearchWords(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const words = cleanText(value).replace(/\s+/g, " ").trim().toWellFormed();
  return words.length >= 2 && words.length <= 120 ? words : null;
}

/**
 * Every word is in the name or the address ("emma dawson"), or it is the account's own id.
 * Prisma hands `contains` to LIKE as it is, where % and _ stand for any letters: an address
 * with an underscore in it is looked for as it was typed.
 */
function matching(words: string): Prisma.UserWhereInput {
  const has = (word: string) =>
    ({ contains: word.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" }) as const;
  return {
    OR: [
      { id: words },
      {
        AND: words.split(" ").map((word) => ({
          OR: [{ firstName: has(word) }, { lastName: has(word) }, { email: has(word) }],
        })),
      },
    ],
  };
}

function whereFor(show: MemberShow, words: string | null): Prisma.UserWhereInput {
  return {
    role: "USER",
    AND: [...SHOW_WHERE[show], ...(words ? [matching(words)] : [])],
  };
}

export type MemberRow = {
  id: string;
  name: string;
  email: string;
  joinedAt: Date;
  heldAt: Date | null;
  /** "Website", "iPhone or iPad app", "Android app" or "Not known". */
  signedUpOn: string;
  /** Every door the account has come through, by name. */
  uses: string;
  lastSignInAt: Date | null;
  lastSignInOn: string | null;
};

const ROW_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  createdAt: true,
  heldAt: true,
  firstAppSignInAt: true,
} satisfies Prisma.UserSelect;
type RowUser = Prisma.UserGetPayload<{ select: typeof ROW_SELECT }>;

function rowOf(user: RowUser, doors: MemberDoors): MemberRow {
  return {
    id: user.id,
    name: memberName(user) || user.email,
    email: user.email,
    joinedAt: user.createdAt,
    heldAt: user.heldAt,
    signedUpOn: doors.signedUpAt ? SIGN_IN_DOOR_LABELS[doors.signedUpAt] : "Not known",
    uses: usesInWords({ ...doors, app: doors.app || user.firstAppSignInAt !== null }),
    lastSignInAt: doors.lastSignInAt,
    lastSignInOn: doors.lastSignInDoor ? SIGN_IN_DOOR_LABELS[doors.lastSignInDoor] : null,
  };
}

/** One page of accounts, the newest first. `words` narrows any filter. */
export async function listMembers(query: {
  show: MemberShow;
  words: string | null;
  page: number;
}): Promise<{ rows: MemberRow[]; window: PageWindow }> {
  const where = whereFor(query.show, query.words);
  const window = pageWindow(query.page, await prisma.user.count({ where }), MEMBERS_PER_PAGE);
  const users = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: window.offset,
    take: MEMBERS_PER_PAGE,
    select: ROW_SELECT,
  });
  const doors = await doorsForMembers(users.map((user) => user.id));
  return { rows: users.map((user) => rowOf(user, doors.get(user.id)!)), window };
}

/** How many accounts each filter has. */
export async function countMembersByShow(
  words: string | null,
): Promise<Record<MemberShow, number>> {
  const counts = await Promise.all(
    MEMBER_SHOWS.map(
      async (show) => [show, await prisma.user.count({ where: whereFor(show, words) })] as const,
    ),
  );
  return Object.fromEntries(counts) as Record<MemberShow, number>;
}

export type MemberDetails = MemberRow & {
  firstName: string;
  language: string;
  emailVerified: boolean;
};

export async function findMember(id: string): Promise<MemberDetails | null> {
  if (id.length === 0 || id.length > 64) return null;
  const user = await prisma.user.findFirst({
    where: { id, role: "USER" },
    select: { ...ROW_SELECT, language: true, emailVerifiedAt: true },
  });
  if (!user) return null;
  const doors = await doorsForMembers([user.id]);
  return {
    ...rowOf(user, doors.get(user.id)!),
    firstName: user.firstName.trim(),
    language: user.language,
    emailVerified: user.emailVerifiedAt !== null,
  };
}

export type HeldMember = MemberRow & { heldAt: Date };

/** Every account on hold, the one held longest first. */
export async function listHeldMembers(): Promise<HeldMember[]> {
  const users = await prisma.user.findMany({
    where: whereFor("held", null),
    orderBy: [{ heldAt: "asc" }, { id: "asc" }],
    take: 500,
    select: ROW_SELECT,
  });
  const doors = await doorsForMembers(users.map((user) => user.id));
  return users.map((user) => ({ ...rowOf(user, doors.get(user.id)!), heldAt: user.heldAt! }));
}

export type OpenSession = {
  ref: MemberSessionRef;
  /** "Website", "iPhone or iPad app" or "Android app". */
  door: string;
  device: string;
  signedInAt: Date;
  lastUsedAt: Date;
};

/** Where the member is signed in now, on the website and in the apps, the last used first. */
export async function openSessionsOf(
  userId: string,
  now: Date = new Date(),
): Promise<OpenSession[]> {
  const [apps, browsers] = await Promise.all([
    listAppSessions(userId, now),
    prisma.session.findMany({
      where: { userId, expiresAt: { gt: now } },
      select: { id: true, deviceLabel: true, createdAt: true, lastSeenAt: true },
    }),
  ]);
  return [
    ...apps.map((session) => ({
      ref: { place: "app", id: session.id } as const,
      door: SIGN_IN_DOOR_LABELS[session.platform === "android" ? "android" : "ios"],
      device: session.deviceName,
      signedInAt: session.createdAt,
      lastUsedAt: session.lastSeenAt,
    })),
    ...browsers.map((session) => ({
      ref: { place: "website", id: session.id } as const,
      door: SIGN_IN_DOOR_LABELS.website,
      device: session.deviceLabel ?? "A browser",
      signedInAt: session.createdAt,
      lastUsedAt: session.lastSeenAt ?? session.createdAt,
    })),
  ].sort((a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime());
}

export type AcceptedAgreement = {
  id: string;
  version: string;
  acceptedAt: Date;
  /** The door it was accepted at, with the app's version. */
  door: string;
  appVersion: string | null;
  /** The language the text was shown in. */
  language: string;
};

/** The versions of the Agreement the member accepted, the newest first, and any opt-out. */
export async function agreementsOf(
  userId: string,
): Promise<{ accepted: AcceptedAgreement[]; optedOutAt: Date | null }> {
  const [rows, optOut] = await Promise.all([
    prisma.agreementAcceptance.findMany({
      where: { userId },
      orderBy: [{ acceptedAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        id: true,
        version: true,
        acceptedAt: true,
        platform: true,
        appVersion: true,
        shownLocale: true,
      },
    }),
    prisma.legalOptOut.findFirst({
      where: { userId },
      orderBy: { receivedAt: "asc" },
      select: { receivedAt: true },
    }),
  ]);
  return {
    accepted: rows.map((row) => ({
      id: row.id,
      version: row.version,
      acceptedAt: row.acceptedAt,
      door:
        row.platform === "ios" || row.platform === "android"
          ? SIGN_IN_DOOR_LABELS[row.platform]
          : SIGN_IN_DOOR_LABELS.website,
      appVersion: row.appVersion,
      language: row.shownLocale,
    })),
    optedOutAt: optOut?.receivedAt ?? null,
  };
}

export const GIFTS_SHOWN = 50;

/**
 * Gifts made with the account's email address, the newest first. A gift names no account and
 * holds no address, only a keyed fingerprint of the one given for its receipt
 * (src/lib/give/risk.ts), so a gift without a receipt is never found here.
 */
export async function giftsFrom(email: string) {
  return prisma.donation.findMany({
    where: { emailHash: riskHash("email", emailForRisk(email)), status: "succeeded" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: GIFTS_SHOWN + 1,
    select: {
      id: true,
      createdAt: true,
      succeededAt: true,
      giftCents: true,
      totalCents: true,
      refundedCents: true,
      currency: true,
      method: true,
    },
  });
}
