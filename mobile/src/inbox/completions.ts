import { create } from "zustand";

import { addDays } from "@/reminders/model";
import { changeKept, persist } from "@/store/phone";

/**
 * The prayers marked complete (1.2): a prayer opened from its reminder, or from My Content,
 * shows Complete at the top right; pressing it records that reminder as prayed today. Kept on
 * this phone only (as the reminders are), for the last COMPLETIONS_KEEP_DAYS days.
 */
export type Completion = {
  /** The reminder's id, or READINGS_SESSION for the day's readings. */
  id: string;
  /** The civil day (YYYY-MM-DD, the phone's zone) it was prayed on. */
  date: string;
  /** ISO time it was marked. */
  at: string;
};

export const COMPLETIONS_STORAGE_KEY = "viafidei-completions";
export const COMPLETIONS_KEEP_DAYS = 62;
export const COMPLETIONS_MAX = 2000;
/** The session id of the day's readings (they are not a stored reminder). */
export const READINGS_SESSION = "readings";
/** A session id as it may arrive in a route (`?session=`): a reminder id or "readings". */
export const SESSION_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Pure and tested: only well-formed completions survive what was stored, one per prayer and
 * day, none older than COMPLETIONS_KEEP_DAYS before `today` (when given), newest first, at
 * most COMPLETIONS_MAX.
 */
export function cleanCompletions(persisted: unknown, today?: string): Completion[] {
  const list = (persisted as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return [];
  const oldest = today && DATE.test(today) ? addDays(today, -COMPLETIONS_KEEP_DAYS) : null;
  const seen = new Set<string>();
  const out: Completion[] = [];
  for (const c of list as Partial<Completion>[]) {
    if (!c || typeof c !== "object") continue;
    if (typeof c.id !== "string" || !SESSION_ID.test(c.id)) continue;
    if (typeof c.date !== "string" || !DATE.test(c.date)) continue;
    if (oldest && c.date < oldest) continue;
    const key = `${c.id}|${c.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: c.id, date: c.date, at: typeof c.at === "string" ? c.at : `${c.date}T00:00` });
  }
  out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return out.slice(0, COMPLETIONS_MAX);
}

/** Pure: was `id` marked complete on `date`? */
export function isDone(items: readonly Completion[], id: string, date: string): boolean {
  return items.some((c) => c.id === id && c.date === date);
}

type CompletionsState = {
  items: Completion[];
  /** Marks `id` prayed on `date` (once; a second mark leaves the first). */
  complete: (id: string, date: string, at?: Date) => void;
  /** Takes the mark off again ("Mark as not prayed"). */
  uncomplete: (id: string, date: string) => void;
  /** The prayer left My Content: its marks go with it. */
  forget: (id: string) => void;
};

export const useCompletions = create<CompletionsState>()(
  persist(
    (set, get) => ({
      items: [],
      complete: (id, date, at = new Date()) => {
        if (!SESSION_ID.test(id) || !DATE.test(date) || isDone(get().items, id, date)) return;
        set({
          items: cleanCompletions(
            { items: [{ id, date, at: at.toISOString() }, ...get().items] },
            date,
          ),
        });
      },
      uncomplete: (id, date) =>
        set({ items: get().items.filter((c) => !(c.id === id && c.date === date)) }),
      forget: (id) => set({ items: get().items.filter((c) => c.id !== id) }),
    }),
    {
      name: COMPLETIONS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({ items: s.items }),
      same: { items: (c) => `${c.id}|${c.date}` },
      merge: (persisted, current) => ({ ...current, items: cleanCompletions(persisted) }),
    },
  ),
);

/** Another member, or the account was deleted: no prayer stays marked on this phone. */
export function forgetCompletions(): void {
  changeKept(useCompletions, () => ({ items: [] }));
}

/** True while `id` is marked prayed on `date` (re-renders when that changes). */
export function useDone(id: string, date: string): boolean {
  return useCompletions((s) => isDone(s.items, id, date));
}
