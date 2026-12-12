import { prisma } from "../db/client";
import { isReferenceGone, isRowGone, isUniqueViolation } from "../db/errors";
import { couldBeId } from "../db/row-id";
import type { JournalEntry, Prisma } from "@prisma/client";

import { getGoal } from "./goals";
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

/** The member's entries: every one, or only the favorites, or only those of one goal. */
function entriesOf(
  userId: string,
  { favoritesOnly, goalId }: Pick<ListJournalOptions, "favoritesOnly" | "goalId">,
): Prisma.JournalEntryWhereInput {
  return {
    userId,
    ...(favoritesOnly ? { isFavorite: true } : {}),
    ...(goalId === undefined ? {} : couldBeId(goalId) ? { goalId } : { id: { in: [] } }),
  };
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
    where: entriesOf(userId, options),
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
    where: entriesOf(userId, options),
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

export type NewJournalEntry = {
  userId: string;
  title: string;
  body: string;
  goalId?: string | null;
  /** The date the member gave it (the apps); null on the website. */
  entryDate?: Date | null;
  /** An id made by whoever asks; the database makes one when there is none. */
  id?: string;
};

export async function createJournalEntry(input: NewJournalEntry) {
  // An entry is attached only to one of its author's own goals (discovery S8: any goal id
  // was stored, so text could appear on another member's completed-goals page).
  const ownGoal =
    input.goalId && couldBeId(input.goalId)
      ? await prisma.goal.findFirst({
          where: { id: input.goalId, userId: input.userId },
          select: { id: true },
        })
      : null;
  const data = {
    ...(input.id ? { id: input.id } : {}),
    userId: input.userId,
    title: input.title,
    body: input.body,
    goalId: ownGoal?.id ?? null,
    entryDate: input.entryDate ?? null,
  };
  try {
    return await prisma.journalEntry.create({ data });
  } catch (error) {
    if (!ownGoal || !isReferenceGone(error)) throw error;
    // The goal was deleted in that moment. The entry is kept without it, as are the entries
    // a goal already had when it was deleted.
    return prisma.journalEntry.create({ data: { ...data, goalId: null } });
  }
}

/**
 * createJournalEntry for whoever may have to ask again because the answer was lost on the
 * way. Sent again with the same `id` (made once per form), it saves nothing new: the answer
 * is the entry as it stands, with `created` false. An id that is another member's is
 * `id_taken`. A goal that is not the member's own is left out, as createJournalEntry does,
 * unless `ownGoalOnly` asks to be told (`goal_not_found`) with nothing saved.
 */
export async function createJournalEntryOnce(
  input: NewJournalEntry,
  { ownGoalOnly = false }: { ownGoalOnly?: boolean } = {},
) {
  const taken = { ok: false as const, reason: "id_taken" as const };
  const madeBefore = async (id: string) => {
    const lookup = await getJournalEntry(id, input.userId);
    if (lookup.ok) return { ok: true as const, entry: lookup.entry, created: false };
    return lookup.reason === "forbidden" ? taken : null;
  };
  if (input.id) {
    const before = await madeBefore(input.id);
    if (before) return before;
  }
  if (ownGoalOnly && input.goalId && !(await getGoal(input.userId, input.goalId)).ok) {
    return { ok: false as const, reason: "goal_not_found" as const };
  }
  try {
    return { ok: true as const, entry: await createJournalEntry(input), created: true };
  } catch (error) {
    if (!input.id || !isUniqueViolation(error)) throw error;
    // The same request arrived twice at once, and the other one was first.
    return (await madeBefore(input.id)) ?? taken;
  }
}

export type DeleteJournalResult = { ok: true } | { ok: false; reason: "not_found" | "forbidden" };

export async function deleteJournalEntry(
  entryId: string,
  userId: string,
): Promise<DeleteJournalResult> {
  const entry = couldBeId(entryId)
    ? await prisma.journalEntry.findUnique({
        where: { id: entryId },
        select: { id: true, userId: true },
      })
    : null;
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
): Promise<JournalLookupResult<JournalEntry>> {
  const entry = couldBeId(entryId)
    ? await prisma.journalEntry.findUnique({ where: { id: entryId } })
    : null;
  if (!entry) return { ok: false, reason: "not_found" };
  if (entry.userId !== userId) return { ok: false, reason: "forbidden" };
  return { ok: true, entry };
}

/** Change an entry already known to be the member's; `not_found` when it has just been deleted. */
async function changeEntry(
  entryId: string,
  data: Prisma.JournalEntryUpdateInput,
): Promise<JournalLookupResult<JournalEntry>> {
  try {
    const entry = await prisma.journalEntry.update({ where: { id: entryId }, data });
    return { ok: true, entry };
  } catch (error) {
    if (isRowGone(error)) return { ok: false, reason: "not_found" };
    throw error;
  }
}

export async function updateJournalEntry(
  entryId: string,
  userId: string,
  patch: { title?: string; body?: string; entryDate?: Date },
) {
  const lookup = await getJournalEntry(entryId, userId);
  if (!lookup.ok) return lookup;
  return changeEntry(entryId, {
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.body !== undefined ? { body: patch.body } : {}),
    ...(patch.entryDate !== undefined ? { entryDate: patch.entryDate } : {}),
  });
}

export async function setJournalFavorite(entryId: string, userId: string, isFavorite: boolean) {
  const lookup = await getJournalEntry(entryId, userId);
  if (!lookup.ok) return lookup;
  return changeEntry(entryId, { isFavorite });
}
