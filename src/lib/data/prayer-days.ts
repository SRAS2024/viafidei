/**
 * The days a member prayed, for the apps' prayer streak (docs/api-v1.md §7.10): dates and
 * nothing else. The app works out how many days in a row they make.
 *
 * The dates stay between the member and their own apps. They are never written to an audit
 * row, an admin page or a log line, so a database failure leaves here as a
 * PrayerDaysError, which names the failure and quotes nothing: a database's own message
 * can repeat the values it was given.
 */
import { Prisma } from "@prisma/client";

import { prisma } from "../db/client";
import { AccountGoneError, withMember } from "../db/member";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The days of a streak are kept until its last day is this many days ago (Agreement, section 37). */
export const ENDED_STREAK_RETENTION_DAYS = 60;

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

/** A failure by its code or its kind, never by its text. */
export class PrayerDaysError extends Error {
  constructor(cause: unknown) {
    const kind =
      cause instanceof Prisma.PrismaClientKnownRequestError
        ? cause.code
        : cause instanceof Error
          ? cause.name
          : "unknown";
    super(`the prayer days could not be read or saved (${kind})`);
    this.name = "PrayerDaysError";
  }
}

async function quotingNothing<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw error instanceof AccountGoneError ? error : new PrayerDaysError(error);
  }
}

async function daysOf(db: Prisma.TransactionClient, userId: string): Promise<string[]> {
  const rows = await db.userPrayerDay.findMany({
    where: { userId },
    orderBy: { date: "desc" },
    select: { date: true },
  });
  return rows.map((row) => isoDay(row.date));
}

/** Every day kept for the member, newest first ("2026-12-11"). */
export function listPrayerDays(userId: string): Promise<string[]> {
  return quotingNothing(() => daysOf(prisma, userId));
}

/** What to change, in the order it is done. Dates are UTC midnights, as a DATE column keeps them. */
export interface PrayerDaysChange {
  clear: boolean;
  remove: readonly Date[];
  add: readonly Date[];
}

/**
 * Clear, then remove, then add, in one transaction, and answer with every day kept
 * afterwards, newest first. Sending the same change again does no harm. Changes from two of
 * the member's phones follow one another, and each is answered with both.
 */
export function changePrayerDays(userId: string, change: PrayerDaysChange): Promise<string[]> {
  return quotingNothing(() =>
    withMember(
      userId,
      async (tx) => {
        if (change.clear) await tx.userPrayerDay.deleteMany({ where: { userId } });
        if (change.remove.length > 0) {
          await tx.userPrayerDay.deleteMany({
            where: { userId, date: { in: [...change.remove] } },
          });
        }
        if (change.add.length > 0) {
          await tx.userPrayerDay.createMany({
            data: change.add.map((date) => ({ userId, date })),
            skipDuplicates: true,
          });
        }
        return daysOf(tx, userId);
      },
      { oneAtATime: true },
    ),
  );
}

/**
 * Deletes the days of every streak whose last day is more than 60 days ago. A streak that
 * reaches into the last 60 days is kept whole, however long ago it began. Run by the
 * retention sweep (./retention).
 *
 * In a member's dates in order, the date less its place in the order is the same for every
 * day of one streak and different for the next streak, which is what tells them apart. A
 * day that a phone's change or another server's sweep holds at that moment is passed over
 * and goes the next day, so the sweep never waits for anyone.
 */
export async function pruneEndedPrayerStreaks(now: Date = new Date()): Promise<number> {
  const oldestKept = isoDay(new Date(now.getTime() - ENDED_STREAK_RETENTION_DAYS * DAY_MS));
  // While the database's statistics still call the table empty (just restored or just filled),
  // it would pair every day with every other and hold its locks for minutes. Not in loops.
  const [, pruned] = await prisma.$transaction([
    prisma.$executeRaw`SET LOCAL enable_nestloop = off`,
    prisma.$executeRaw`
    WITH numbered AS (
      SELECT "userId", "date",
        "date" - (ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "date"))::int AS streak
      FROM "UserPrayerDay"
    ), dated AS (
      SELECT "userId", "date",
        MAX("date") OVER (PARTITION BY "userId", streak) AS "lastDay"
      FROM numbered
    ), ended AS (
      SELECT d."userId", d."date"
      FROM "UserPrayerDay" d
      JOIN dated ON dated."userId" = d."userId" AND dated."date" = d."date"
      WHERE dated."lastDay" < ${oldestKept}::text::date
      FOR UPDATE OF d SKIP LOCKED
    )
    DELETE FROM "UserPrayerDay" d USING ended
    WHERE d."userId" = ended."userId" AND d."date" = ended."date"`,
  ]);
  return pruned;
}
