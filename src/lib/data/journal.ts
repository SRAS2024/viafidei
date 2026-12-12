import { prisma } from "../db/client";
import { isUniqueViolation } from "../db/errors";
import { withMember } from "../db/member";
import { couldBeId } from "../db/row-id";
import { Prisma, type JournalEntry } from "@prisma/client";

import { getGoal } from "./goals";
import { compareJournalByDate, journalDateOf } from "./journal-date";
import { changedAt, isNewer } from "./versions";

export const DEFAULT_JOURNAL_PAGE_SIZE = 50;
export const MAX_JOURNAL_PAGE_SIZE = 200;

/**
 * About as much text as one answer holds. An entry may be as long as a booklet, and a page of
 * a hundred such would be tens of megabytes: more than a phone gets within the time it waits,
 * and more than the server should put together at once. So a page also ends where the next
 * entry would go over this, and the next page begins with that one. An everyday journal is
 * never near it, and has pages of the number asked for.
 */
export const JOURNAL_PAGE_BYTES = 1024 * 1024;

export type JournalSort = "newest" | "oldest" | "updated" | "favorite";

/** The member's entries: every one, or only the favorites, or only those kept with these goals. */
type JournalFilter = { favoritesOnly?: boolean; goalId?: string | string[] };

/** What an entry is put in its place by, and how much text it has. */
type JournalKey = Pick<JournalEntry, "id" | "goalId" | "entryDate" | "createdAt" | "updatedAt"> & {
  isFavorite: boolean;
  bytes: number;
};

/** The id comes last, so that entries of the same moment keep their order from page to page. */
const byId = (a: JournalKey, b: JournalKey) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
const byUpdate = (a: JournalKey, b: JournalKey) =>
  b.updatedAt.getTime() - a.updatedAt.getTime() || byId(a, b);

const ORDER: Record<JournalSort, (a: JournalKey, b: JournalKey) => number> = {
  // By the date an entry is shown with, which its writer may have chosen (journal-date.ts).
  newest: compareJournalByDate,
  oldest: (a, b) => compareJournalByDate(b, a),
  updated: byUpdate,
  favorite: (a, b) => Number(b.isFavorite) - Number(a.isFavorite) || byUpdate(a, b),
};

/**
 * The keys of the member's entries in order. They are small whatever the entries hold: a page
 * is worked out from them, and only its own rows are read in full.
 */
async function keysInOrder(
  userId: string,
  { favoritesOnly, goalId }: JournalFilter,
  sort: JournalSort,
): Promise<JournalKey[]> {
  const goals = goalId === undefined ? null : [goalId].flat().filter(couldBeId);
  if (goals?.length === 0) return [];
  const keys = await prisma.$queryRaw<JournalKey[]>`
    SELECT "id", "goalId", "entryDate", "createdAt", "updatedAt", "isFavorite",
           octet_length("title") + octet_length("body") AS "bytes"
    FROM "JournalEntry"
    WHERE "userId" = ${userId}
      ${favoritesOnly ? Prisma.sql`AND "isFavorite"` : Prisma.empty}
      ${goals ? Prisma.sql`AND "goalId" IN (${Prisma.join(goals)})` : Prisma.empty}`;
  return keys.sort(ORDER[sort]);
}

/** Where the page that begins at `from` ends: after `most` entries, or JOURNAL_PAGE_BYTES. */
function pageEnd(keys: JournalKey[], from: number, most: number): number {
  let end = from;
  for (let bytes = 0; end < keys.length && end - from < most; end++) {
    bytes += keys[end]!.bytes;
    if (end > from && bytes > JOURNAL_PAGE_BYTES) break;
  }
  return end;
}

/** The entries of these keys, in the same order, without one deleted at this moment. */
async function readKeys(userId: string, keys: JournalKey[]): Promise<JournalEntry[]> {
  if (keys.length === 0) return [];
  const rows = await prisma.journalEntry.findMany({
    where: { userId, id: { in: keys.map((key) => key.id) } },
  });
  const found = new Map(rows.map((row) => [row.id, row]));
  return keys.flatMap((key) => found.get(key.id) ?? []);
}

const pageSizeOf = (asked: number = DEFAULT_JOURNAL_PAGE_SIZE) =>
  Math.min(Math.max(asked, 1), MAX_JOURNAL_PAGE_SIZE);

/**
 * One numbered page of the journal by its entries' dates, newest first, and how many pages
 * there are. Past the last one is an empty page, or with `lastIfPast` the last one itself,
 * and `page` says which it is.
 */
export async function listJournalEntriesByDate(
  userId: string,
  {
    page = 1,
    pageSize,
    lastIfPast = false,
    ...filter
  }: JournalFilter & { page?: number; pageSize?: number; lastIfPast?: boolean } = {},
) {
  const keys = await keysInOrder(userId, filter, "newest");
  const starts = [0];
  for (;;) {
    const next = pageEnd(keys, starts.at(-1)!, pageSizeOf(pageSize));
    if (next >= keys.length) break;
    starts.push(next);
  }
  const shown = lastIfPast ? Math.min(page, starts.length) : page;
  const from = starts[shown - 1] ?? keys.length;
  return {
    total: keys.length,
    page: shown,
    pageCount: starts.length,
    entries: await readKeys(userId, keys.slice(from, starts[shown] ?? keys.length)),
  };
}

/**
 * Entries from the one at `skip` on, in the order asked for: `take` of them, or fewer where
 * they are long. `nextSkip` is where the rest begins; null when there is no more.
 */
export async function listJournalEntries(
  userId: string,
  {
    sort = "updated",
    take,
    skip = 0,
    ...filter
  }: JournalFilter & { sort?: JournalSort; take?: number; skip?: number } = {},
) {
  const keys = await keysInOrder(userId, filter, sort);
  const from = Math.max(skip, 0);
  const end = pageEnd(keys, from, pageSizeOf(take));
  return {
    entries: await readKeys(userId, keys.slice(from, end)),
    nextSkip: end < keys.length ? end : null,
  };
}

/**
 * The entries kept with each of these goals, newest first, for the page that shows them all:
 * about as much text as one answer holds, the newest of it. `total` counts all of a goal's,
 * and `nextSkip` is where those that are not here begin in its list (listJournalEntries,
 * newest first); null when there are none.
 */
export async function listJournalOfGoals(userId: string, goalIds: string[]) {
  const goals = goalIds.map((id) => ({
    id,
    total: 0,
    nextSkip: null as number | null,
    keys: [] as JournalKey[],
  }));
  const byGoal = new Map(goals.map((goal) => [goal.id, goal]));
  let room = JOURNAL_PAGE_BYTES;
  for (const key of await keysInOrder(userId, { goalId: goalIds }, "newest")) {
    const goal = byGoal.get(key.goalId!)!;
    goal.total += 1;
    if (goal.nextSkip !== null) continue;
    if (key.bytes > room) {
      goal.nextSkip = goal.keys.length;
      continue;
    }
    room -= key.bytes;
    goal.keys.push(key);
  }
  const entries = await readKeys(
    userId,
    goals.flatMap(({ keys }) => keys),
  );
  return goals.map(({ id, total, nextSkip }) => ({
    total,
    nextSkip,
    entries: entries.filter((entry) => entry.goalId === id),
  }));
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

/**
 * Save a new entry. It is attached only to one of its author's own goals (discovery S8: any
 * goal id was stored, so text could appear on another member's completed-goals page). The
 * goal is held while the entry is saved: one deleted at that moment either has the entry,
 * and leaves it behind like the others it had, or is already gone, and the entry is kept
 * without it.
 */
export function createJournalEntry(input: NewJournalEntry) {
  return withMember(input.userId, async (tx) => {
    const ownGoal =
      input.goalId && couldBeId(input.goalId)
        ? await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "Goal" WHERE "id" = ${input.goalId} AND "userId" = ${input.userId}
            FOR KEY SHARE`
        : [];
    return tx.journalEntry.create({
      data: {
        ...(input.id ? { id: input.id } : {}),
        userId: input.userId,
        title: input.title,
        body: input.body,
        goalId: ownGoal[0]?.id ?? null,
        entryDate: input.entryDate ?? null,
      },
    });
  });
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

/**
 * Change one of the member's entries while no other request can: two that cross follow one
 * another, and each sees what the one before it left. One deleted meanwhile is `not_found`.
 * The member's row comes before the entry's (db/member.ts).
 */
async function changeEntry<T>(
  entryId: string,
  userId: string,
  change: (tx: Prisma.TransactionClient, entry: JournalEntry) => Promise<T>,
) {
  const lookup = await getJournalEntry(entryId, userId);
  if (!lookup.ok) return lookup;
  return withMember(userId, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "JournalEntry" WHERE "id" = ${entryId} FOR UPDATE`;
    const entry = await tx.journalEntry.findFirst({ where: { id: entryId, userId } });
    if (!entry) return { ok: false as const, reason: "not_found" as const };
    return change(tx, entry);
  });
}

type JournalPatch = { title?: string; body?: string; entryDate?: Date };

/** Whether the entry is already as a change would have it. */
function isAlready(entry: JournalEntry, { title, body, entryDate }: JournalPatch): boolean {
  return (
    (title === undefined || title === entry.title) &&
    (body === undefined || body === entry.body) &&
    (entryDate === undefined || journalDateOf({ ...entry, entryDate }) === journalDateOf(entry))
  );
}

/**
 * Change an entry's title, text or date. With `base`, the time of the version the change was
 * made on (versions.ts), newer words are never lost: they are the answer, and nothing is
 * written (`changed_elsewhere`). What is there already is no change, so the same words sent
 * again after an answer that was lost are answered with the entry as it stands.
 */
export function updateJournalEntry(
  entryId: string,
  userId: string,
  patch: JournalPatch,
  base?: Date,
) {
  return changeEntry(entryId, userId, async (tx, entry) => {
    if (base) {
      if (isAlready(entry, patch)) return { ok: true as const, entry };
      if (isNewer(entry, base)) {
        return { ok: false as const, reason: "changed_elsewhere" as const, entry };
      }
    }
    const changed = await tx.journalEntry.update({
      where: { id: entry.id },
      data: { ...patch, updatedAt: changedAt(entry) },
    });
    return { ok: true as const, entry: changed };
  });
}

/** Mark an entry as a favorite, or not. Its words are the same, so it is no newer version. */
export function setJournalFavorite(entryId: string, userId: string, isFavorite: boolean) {
  return changeEntry(entryId, userId, async (tx, { id, updatedAt }) => {
    const entry = await tx.journalEntry.update({ where: { id }, data: { isFavorite, updatedAt } });
    return { ok: true as const, entry };
  });
}
