import type { MemberAction, Prisma, PrismaClient } from "@prisma/client";

import type { AdminPrincipal } from "@/lib/auth/admin";
import { prisma } from "@/lib/db/client";
import { supportActor } from "@/lib/support/actor";
import { cleanText } from "@/lib/support/markup";

/**
 * What admins did to members' accounts: who held, lifted, signed out, wrote to or deleted
 * whom, when and why (migration 0203). The moderation log and an account's own history read it.
 *
 * Add-only. Nothing here changes or removes a row but to clear the note of an account that
 * has been deleted, and the table's trigger refuses anything else. If a row is wrong, the
 * remedy is another row, a note that says so.
 */

export const MEMBER_ACTION_KINDS = [
  "held",
  "lifted",
  "signed-out",
  "session-ended",
  "reset-link",
  "note",
  "deleted",
] as const;
export type MemberActionKind = (typeof MEMBER_ACTION_KINDS)[number];

/** What the console calls each (the console is English only). */
export const MEMBER_ACTION_LABELS: Record<MemberActionKind, string> = {
  held: "Put on hold",
  lifted: "Hold lifted",
  "signed-out": "Signed out everywhere",
  "session-ended": "One session ended",
  "reset-link": "Password reset link sent",
  note: "Note",
  deleted: "Account deleted",
};

export function isMemberActionKind(value: unknown): value is MemberActionKind {
  return MEMBER_ACTION_KINDS.includes(value as MemberActionKind);
}

/** The reasons offered for a hold. A reason says which kind of thing; the note says what happened. */
export const HOLD_REASONS = {
  security: "Somebody else may be using the account",
  impersonation: "Pretending to be somebody else",
  harassment: "Harassment or threats",
  spam: "Spam",
  underage: "Younger than 13",
  terms: "Another break of the Terms & Conditions",
  asked: "The member asked for it",
  other: "Something else",
} as const;
export type HoldReason = keyof typeof HOLD_REASONS;

/** The reasons offered for a deletion: a list only, because a note about the account goes with it. */
export const DELETE_REASONS = {
  asked: "The member asked for it",
  bot: "Shown to be a bot, not a person",
  underage: "Younger than 13",
  terms: "It broke the Terms & Conditions",
  other: "Something else",
} as const;
export type DeleteReason = keyof typeof DELETE_REASONS;

export function isHoldReason(value: unknown): value is HoldReason {
  return typeof value === "string" && Object.hasOwn(HOLD_REASONS, value);
}

export function isDeleteReason(value: unknown): value is DeleteReason {
  return typeof value === "string" && Object.hasOwn(DELETE_REASONS, value);
}

function reasonInWords(kind: string, reason: string | null): string | null {
  if (reason === null) return null;
  const list: Record<string, string> = kind === "deleted" ? DELETE_REASONS : HOLD_REASONS;
  return Object.hasOwn(list, reason) ? list[reason]! : reason;
}

/** Long enough that "ok" and "fine" are not a reason. */
export const MIN_NOTE_LENGTH = 10;
export const MAX_NOTE_LENGTH = 4000;

/** A typed note: its text, or why it cannot be kept ("note": too short, "long": too long). */
export function readNote(
  value: unknown,
): { ok: true; note: string } | { ok: false; code: "note" | "long" } {
  const note = typeof value === "string" ? cleanText(value).toWellFormed().trim() : "";
  if (note.length < MIN_NOTE_LENGTH) return { ok: false, code: "note" };
  if (note.length > MAX_NOTE_LENGTH) return { ok: false, code: "long" };
  return { ok: true, note };
}

/** The admin who does it: the name is copied, so it stays on what they did. */
export type MemberActor = { id: string; name: string };

export function memberActor(admin: AdminPrincipal): MemberActor {
  const { id, name } = supportActor(admin);
  return { id, name };
}

type Db = PrismaClient | Prisma.TransactionClient;

/** Writes one down, in the transaction of the change it is about. */
export async function recordMemberAction(
  db: Db,
  input: {
    userId: string;
    kind: MemberActionKind;
    by: MemberActor;
    reason?: string | null;
    note?: string | null;
    at?: Date;
  },
): Promise<void> {
  await db.memberAction.create({
    data: {
      userId: input.userId,
      kind: input.kind,
      reason: input.reason ?? null,
      note: input.note ?? null,
      adminId: input.by.id,
      adminName: input.by.name,
      ...(input.at ? { at: input.at } : {}),
    },
  });
}

/**
 * What remains of a deleted account names nobody (Agreement section 38): the rows about it
 * stay, by its id alone, without their notes. For the transaction that deletes it.
 */
export async function clearMemberActionNotes(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.memberAction.updateMany({
    where: { userId, note: { not: null } },
    data: { note: null },
  });
}

/** The same for accounts deleted some other way (a script, a database console). */
export async function clearNotesOfDeletedAccounts(): Promise<number> {
  return prisma.$executeRaw`
    UPDATE "MemberAction" a SET "note" = NULL
    WHERE a."note" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = a."userId")`;
}

export type MemberActionRow = {
  id: string;
  at: Date;
  kind: string;
  what: string;
  /** The reason from the list, in words; null when the action has none. */
  reason: string | null;
  note: string | null;
  adminName: string;
  /** `name` is null once the account is deleted. */
  member: { id: string; name: string | null };
};

function rowOf(row: MemberAction, names: ReadonlyMap<string, string>): MemberActionRow {
  return {
    id: row.id,
    at: row.at,
    kind: row.kind,
    what: isMemberActionKind(row.kind) ? MEMBER_ACTION_LABELS[row.kind] : row.kind,
    reason: reasonInWords(row.kind, row.reason),
    note: row.note,
    adminName: row.adminName,
    member: { id: row.userId, name: names.get(row.userId) ?? null },
  };
}

export function memberName(user: { firstName: string; lastName: string }): string {
  return `${user.firstName} ${user.lastName}`.replace(/\s+/g, " ").trim();
}

/** One page of the log, newest first, with how many there are in all. */
export async function listMemberActions(
  filter: { userId?: string; kind?: MemberActionKind } = {},
  page: { skip?: number; take?: number } = {},
): Promise<{ rows: MemberActionRow[]; total: number }> {
  const where: Prisma.MemberActionWhereInput = {
    ...(filter.userId ? { userId: filter.userId } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.memberAction.findMany({
      where,
      orderBy: [{ at: "desc" }, { id: "desc" }],
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    prisma.memberAction.count({ where }),
  ]);
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((row) => row.userId))] } },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  const names = new Map(users.map((user) => [user.id, memberName(user) || user.email]));
  return { rows: rows.map((row) => rowOf(row, names)), total };
}

/** The kinds the log has a row of, in the order above: what it can be filtered by. */
export async function recordedKinds(): Promise<MemberActionKind[]> {
  const rows = await prisma.memberAction.findMany({ distinct: ["kind"], select: { kind: true } });
  const found = new Set(rows.map((row) => row.kind));
  return MEMBER_ACTION_KINDS.filter((kind) => found.has(kind));
}

/** Of accounts on hold: who held each last, when and why. */
export async function latestHolds(userIds: string[]): Promise<Map<string, MemberActionRow>> {
  if (userIds.length === 0) return new Map();
  const rows = await prisma.memberAction.findMany({
    where: { kind: "held", userId: { in: userIds } },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    distinct: ["userId"],
  });
  return new Map(rows.map((row) => [row.userId, rowOf(row, new Map())]));
}
