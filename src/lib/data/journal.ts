import { prisma } from "../db/client";
import type { Prisma } from "@prisma/client";

import { compareJournalByDate } from "./journal-date";

export const DEFAULT_JOURNAL_PAGE_SIZE = 50;
export const MAX_JOURNAL_PAGE_SIZE = 200;

export type JournalSort = "newest" | "oldest" | "updated" | "favorite";

export type ListJournalOptions = {
  take?: number;
  skip?: number;
  sort?: JournalSort;
  favoritesOnly?: boolean;
  /**
   * Restrict the result set to journal entries scoped to a single goal.
   * Used by the per-goal journaling panel and the completed-goals view
   * on the profile.
   */
  goalId?: string;
};

function orderByForSort(sort: JournalSort): Prisma.JournalEntryOrderByWithRelationInput[] {
  switch (sort) {
    case "newest":
      return [{ createdAt: "desc" }];
    case "oldest":
      return [{ createdAt: "asc" }];
    case "favorite":
      return [{ isFavorite: "desc" }, { updatedAt: "desc" }];
    case "updated":
    default:
      return [{ updatedAt: "desc" }];
  }
}

/**
 * A page of entries by their date (journal-date.ts), newest first. The date is
 * `entryDate ?? date of createdAt`, which the database cannot order by through Prisma, so
 * the order is worked out here from the three small columns of every entry, and only the
 * page's rows are read in full.
 */
export async function listJournalEntriesByDate(
  userId: string,
  options: { take?: number; skip?: number; favoritesOnly?: boolean; goalId?: string } = {},
) {
  const take = Math.min(
    Math.max(options.take ?? DEFAULT_JOURNAL_PAGE_SIZE, 1),
    MAX_JOURNAL_PAGE_SIZE,
  );
  const skip = Math.max(options.skip ?? 0, 0);
  const keys = await prisma.journalEntry.findMany({
    where: {
      userId,
      ...(options.favoritesOnly ? { isFavorite: true } : {}),
      ...(options.goalId ? { goalId: options.goalId } : {}),
    },
    select: { id: true, entryDate: true, createdAt: true },
  });
  const ids = keys.sort(compareJournalByDate).slice(skip, skip + take);
  if (ids.length === 0) return { total: keys.length, entries: [] };
  const rows = await prisma.journalEntry.findMany({
    where: { userId, id: { in: ids.map((k) => k.id) } },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return {
    total: keys.length,
    entries: ids.flatMap((k) => {
      const row = byId.get(k.id);
      return row ? [row] : [];
    }),
  };
}

export function listJournalEntries(userId: string, options: ListJournalOptions = {}) {
  const take = Math.min(
    Math.max(options.take ?? DEFAULT_JOURNAL_PAGE_SIZE, 1),
    MAX_JOURNAL_PAGE_SIZE,
  );
  const skip = Math.max(options.skip ?? 0, 0);
  const sort = options.sort ?? "updated";
  return prisma.journalEntry.findMany({
    where: {
      userId,
      ...(options.favoritesOnly ? { isFavorite: true } : {}),
      ...(options.goalId ? { goalId: options.goalId } : {}),
    },
    orderBy: orderByForSort(sort),
    take,
    skip,
  });
}

/**
 * Convenience helper: fetch every journal entry attached to a single goal,
 * ordered by most recent first. Used by the goal detail view and the
 * completed-goals section on the profile.
 */
export function listJournalEntriesForGoal(userId: string, goalId: string) {
  return prisma.journalEntry.findMany({
    where: { userId, goalId },
    orderBy: [{ createdAt: "desc" }],
  });
}

export function countJournalEntries(userId: string) {
  return prisma.journalEntry.count({ where: { userId } });
}

export async function createJournalEntry(input: {
  userId: string;
  title: string;
  body: string;
  goalId?: string | null;
  /** The date the member gave it (the apps); null on the website. */
  entryDate?: Date | null;
}) {
  // An entry is attached only to one of its author's own goals (discovery S8: any goal id
  // was stored, so text could appear on another member's completed-goals page).
  const ownGoal = input.goalId
    ? await prisma.goal.findFirst({
        where: { id: input.goalId, userId: input.userId },
        select: { id: true },
      })
    : null;
  return prisma.journalEntry.create({
    data: {
      userId: input.userId,
      title: input.title,
      body: input.body,
      goalId: ownGoal?.id ?? null,
      entryDate: input.entryDate ?? null,
    },
  });
}

export type DeleteJournalResult = { ok: true } | { ok: false; reason: "not_found" | "forbidden" };

export async function deleteJournalEntry(
  entryId: string,
  userId: string,
): Promise<DeleteJournalResult> {
  const entry = await prisma.journalEntry.findUnique({
    where: { id: entryId },
    select: { id: true, userId: true },
  });
  if (!entry) return { ok: false, reason: "not_found" };
  if (entry.userId !== userId) return { ok: false, reason: "forbidden" };
  // deleteMany: two deletes of the same entry at once must not throw (the second finds nothing).
  await prisma.journalEntry.deleteMany({ where: { id: entry.id, userId } });
  return { ok: true };
}

export type JournalLookupResult<T> =
  | { ok: true; entry: T }
  | { ok: false; reason: "not_found" | "forbidden" };

export async function getJournalEntry(
  entryId: string,
  userId: string,
): Promise<JournalLookupResult<Awaited<ReturnType<typeof prisma.journalEntry.findUnique>>>> {
  const entry = await prisma.journalEntry.findUnique({ where: { id: entryId } });
  if (!entry) return { ok: false, reason: "not_found" };
  if (entry.userId !== userId) return { ok: false, reason: "forbidden" };
  return { ok: true, entry };
}

export async function updateJournalEntry(
  entryId: string,
  userId: string,
  patch: { title?: string; body?: string; entryDate?: Date },
) {
  const lookup = await getJournalEntry(entryId, userId);
  if (!lookup.ok) return lookup;
  const updated = await prisma.journalEntry.update({
    where: { id: entryId },
    data: {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.body !== undefined ? { body: patch.body } : {}),
      ...(patch.entryDate !== undefined ? { entryDate: patch.entryDate } : {}),
    },
  });
  return { ok: true as const, entry: updated };
}

export async function setJournalFavorite(entryId: string, userId: string, isFavorite: boolean) {
  const lookup = await getJournalEntry(entryId, userId);
  if (!lookup.ok) return lookup;
  const updated = await prisma.journalEntry.update({
    where: { id: entryId },
    data: { isFavorite },
  });
  return { ok: true as const, entry: updated };
}
