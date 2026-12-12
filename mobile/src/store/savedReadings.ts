import { create } from "zustand";

import type { ReadingRef } from "@/api/account";
import { changeKept, persist } from "./phone";
import { CHURCHES } from "./settings";

/**
 * Saved Readings (1.3, the Saved tab): the days' readings the member saved, kept with the
 * account (docs/api-v1.md §7.9) and cached here so the list opens offline. They belong to the
 * account signed in (`owner`): the list goes when the member signs out, deletes the account or
 * another account signs in. A change made here waits in `pending` (kept across launches, and on
 * the member's shelf when their login ends: src/account/shelf.ts) until the account has it;
 * src/sync/account.ts sends it at launch, on returning to the app and shortly after the change.
 *
 * A reading is named as `GET /api/v1/readings` names it: the date, the Church, the Mass (only
 * "vigil": the day's Mass is the readings asked without one) and the formulary (`variant`).
 */
export type SavedReading = ReadingRef & {
  /** What the day was called when saved ("Second Sunday of Advent"). */
  title: string;
  savedAt: string;
};

/** A change the account has not heard of yet (the latest change of a reading wins). */
export type SavedReadingOp =
  | { op: "put"; key: string; ref: ReadingRef; title: string }
  | { op: "delete"; key: string; ref: ReadingRef };

export const SAVED_READINGS_STORAGE_KEY = "viafidei-saved-readings";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VARIANT = /^[a-z][a-z-]{0,39}$/;
const TITLE_MAX = 200;

/**
 * Pure and tested: a reading's name as the account keeps it, or null when it is not one the
 * website would accept. The day's Mass ("day") is the readings asked without a Mass.
 */
export function readingRef(r: {
  date?: unknown;
  church?: unknown;
  mass?: unknown;
  variant?: unknown;
}): ReadingRef | null {
  if (typeof r.date !== "string" || !DATE.test(r.date)) return null;
  if (typeof r.church !== "string" || !(CHURCHES as readonly string[]).includes(r.church)) {
    return null;
  }
  const variant = typeof r.variant === "string" && VARIANT.test(r.variant) ? r.variant : null;
  return { date: r.date, church: r.church, mass: r.mass === "vigil" ? "vigil" : null, variant };
}

/** Pure and tested: one reading's key (the account's unique name for it). */
export function readingKey(r: ReadingRef): string {
  return [r.date, r.church, r.mass ?? "", r.variant ?? ""].join("|");
}

type SavedReadingsState = {
  /** The account these are for (null: none yet). */
  owner: string | null;
  /** Newest saved first. */
  items: SavedReading[];
  pending: SavedReadingOp[];
  /** Counts every change made here, so the sync is asked for each (src/sync/account.ts). */
  edits: number;
  /** Saves a reading for `owner` (again: its title is updated, it keeps its place). */
  save: (r: ReadingRef & { title: string }, owner: string) => void;
  remove: (r: ReadingRef) => void;
  /** The result of a merge with the account. */
  replaceAll: (owner: string, items: SavedReading[], pending: SavedReadingOp[]) => void;
  setPending: (pending: SavedReadingOp[]) => void;
};

const empty = (): Pick<SavedReadingsState, "owner" | "items" | "pending"> => ({
  owner: null,
  items: [],
  pending: [],
});

/** Pure and tested: the waiting changes with `op` added (it replaces any for the same reading). */
export function queueOp(pending: readonly SavedReadingOp[], op: SavedReadingOp): SavedReadingOp[] {
  return [...pending.filter((p) => p.key !== op.key), op];
}

function cleanItems(raw: unknown): SavedReading[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedReading[] = [];
  const seen = new Set<string>();
  for (const x of raw as Record<string, unknown>[]) {
    const ref = x && typeof x === "object" ? readingRef(x) : null;
    if (!ref || seen.has(readingKey(ref))) continue;
    seen.add(readingKey(ref));
    out.push({
      ...ref,
      title: typeof x.title === "string" ? x.title.slice(0, TITLE_MAX) : "",
      savedAt: typeof x.savedAt === "string" ? x.savedAt : new Date(0).toISOString(),
    });
  }
  return out;
}

function cleanPending(raw: unknown): SavedReadingOp[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedReadingOp[] = [];
  for (const x of raw as Record<string, unknown>[]) {
    const ref =
      x && typeof x === "object" && x.ref && typeof x.ref === "object"
        ? readingRef(x.ref as Record<string, unknown>)
        : null;
    if (!ref) continue;
    const key = readingKey(ref);
    if (x.op === "put") {
      out.push({ op: "put", key, ref, title: typeof x.title === "string" ? x.title : "" });
    } else if (x.op === "delete") out.push({ op: "delete", key, ref });
  }
  return out;
}

export const useSavedReadings = create<SavedReadingsState>()(
  persist(
    (set) => ({
      ...empty(),
      edits: 0,
      save: (r, owner) =>
        set((s) => {
          const ref = readingRef(r);
          if (!ref) return s;
          const key = readingKey(ref);
          const title = r.title.trim().slice(0, TITLE_MAX);
          // Another account's list never meets this one's (signing out clears it already).
          const mine = s.owner === owner;
          const items = mine ? s.items : [];
          const had = items.find((i) => readingKey(i) === key);
          const kept: SavedReading = {
            ...ref,
            title,
            savedAt: had?.savedAt ?? new Date().toISOString(),
          };
          return {
            owner,
            items: had ? items.map((i) => (readingKey(i) === key ? kept : i)) : [kept, ...items],
            pending: queueOp(mine ? s.pending : [], { op: "put", key, ref, title }),
            edits: s.edits + 1,
          };
        }),
      remove: (r) =>
        set((s) => {
          const ref = readingRef(r);
          if (!ref) return s;
          const key = readingKey(ref);
          return {
            items: s.items.filter((i) => readingKey(i) !== key),
            pending: queueOp(s.pending, { op: "delete", key, ref }),
            edits: s.edits + 1,
          };
        }),
      replaceAll: (owner, items, pending) => set({ owner, items, pending }),
      setPending: (pending) => set({ pending }),
    }),
    {
      name: SAVED_READINGS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({ owner: s.owner, items: s.items, pending: s.pending }),
      same: { items: readingKey, pending: (o) => o.key },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        return {
          ...current,
          owner: typeof p.owner === "string" ? p.owner : null,
          items: cleanItems(p.items),
          pending: cleanPending(p.pending),
        };
      },
    },
  ),
);

/** Whether the reading `r` is saved (the Save box's state). */
export function useIsReadingSaved(r: ReadingRef | null): boolean {
  const key = r ? readingKey(r) : null;
  return useSavedReadings((s) => key !== null && s.items.some((i) => readingKey(i) === key));
}

/** The login ended, or another account: nothing of this one stays here. */
export function forgetSavedReadings(): void {
  changeKept(useSavedReadings, empty);
}

/**
 * The changes of `owner` that their account has not heard of, with the readings these would add,
 * for their shelf (src/account/shelf.ts); null when there are none.
 */
export type ReadingsPart = Pick<SavedReadingsState, "pending" | "items">;

export function takeUnsentReadings(owner: string): ReadingsPart | null {
  const { owner: of, pending, items } = useSavedReadings.getState();
  if (of !== owner || !pending.length) return null;
  const added = new Set(pending.filter((o) => o.op === "put").map((o) => o.key));
  return { pending, items: items.filter((i) => added.has(readingKey(i))) };
}

/** Puts such a part in again. What was changed here since stands, and twice does no more. */
export function giveBackReadings(owner: string, part: unknown): void {
  const p = (part && typeof part === "object" ? part : {}) as Record<string, unknown>;
  const [ops, added] = [cleanPending(p.pending), cleanItems(p.items)];
  useSavedReadings.setState((s) => {
    const mine = s.owner === owner ? s : { ...empty(), owner };
    const since = new Set(mine.pending.map((o) => o.key));
    const back = ops.filter((o) => !since.has(o.key));
    const says = new Map(back.map((o) => [o.key, o.op]));
    const left = mine.items.filter((i) => says.get(readingKey(i)) !== "delete");
    const here = new Set(left.map(readingKey));
    return {
      owner,
      items: [
        ...added.filter((i) => says.get(readingKey(i)) === "put" && !here.has(readingKey(i))),
        ...left,
      ],
      pending: [...back, ...mine.pending],
    };
  });
}
