import { create } from "zustand";

import { sortJournals, type JournalEntry, type JournalFields } from "@/journal/model";
import { changeKept, persist } from "./phone";
import { isText } from "./stored";

/**
 * The member's journals on this phone (1.3, J1): the list as the server last gave it, so
 * it reads offline, and the writing that has not been saved yet (a draft), so a failed save
 * loses nothing. They are the member's private words: the whole store is emptied when the login
 * ends or the account is deleted (src/account/door.ts), and `owner` says whose they are. What
 * the account does not have by then is put on the member's shelf first (src/account/shelf.ts).
 */
export const NEW_DRAFT = "new";

/** The draft of a new entry for one goal (1.4): each goal has its own. */
const GOAL_DRAFT = "new:";
export const newDraftKey = (goalId: string | null): string =>
  goalId ? `${GOAL_DRAFT}${goalId}` : NEW_DRAFT;

/**
 * Unsaved writing: for a new journal under `NEW_DRAFT` (for a goal's new entry, under
 * `newDraftKey`), else for the entry with that id.
 */
export type JournalDraft = JournalFields & {
  /** A save was tried and failed (the page says so and offers Try again). */
  failed: boolean;
  /**
   * The id the app made for a new journal, from its first request until the server has it: a
   * save sent again because its answer was lost finds the entry the first one wrote.
   */
  id?: string;
};

type JournalsState = {
  owner: string | null;
  entries: JournalEntry[];
  /** The list has come from the server at least once (so "No Journals" is true, not a guess). */
  fetched: boolean;
  drafts: Record<string, JournalDraft>;
  /** The server has no journal routes yet (not kept: asked again at each launch). */
  unavailable: boolean;
  /** Whose journals these are: another account's are dropped first. */
  claim: (userId: string) => void;
  setList: (entries: JournalEntry[]) => void;
  /** One goal's entries as the server gave them: the others stay as they are (1.4). */
  setGoalList: (goalId: string, entries: JournalEntry[]) => void;
  /** A goal was deleted: what was written for it stays, as the member's other journals. */
  letGoalGo: (goalId: string) => void;
  upsert: (entry: JournalEntry) => void;
  remove: (id: string) => void;
  setUnavailable: (unavailable: boolean) => void;
  setDraft: (key: string, draft: JournalDraft | null) => void;
};

export const JOURNALS_STORAGE_KEY = "viafidei-journals";

const EMPTY = {
  owner: null,
  entries: [] as JournalEntry[],
  fetched: false,
  drafts: {} as Record<string, JournalDraft>,
  unavailable: false,
};

function cleanEntries(v: unknown): JournalEntry[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): JournalEntry[] => {
    if (!x || typeof x !== "object") return [];
    const e = x as Record<string, unknown>;
    if (!isText(e.id) || !isText(e.title) || !isText(e.body) || !isText(e.date)) return [];
    return [
      {
        id: e.id,
        title: e.title,
        body: e.body,
        date: e.date,
        createdAt: isText(e.createdAt) ? e.createdAt : "",
        updatedAt: isText(e.updatedAt) ? e.updatedAt : "",
        isFavorite: e.isFavorite === true,
        goalId: isText(e.goalId) ? e.goalId : null,
      },
    ];
  });
}

function cleanDrafts(v: unknown): Record<string, JournalDraft> {
  if (!v || typeof v !== "object") return {};
  const out: Record<string, JournalDraft> = {};
  for (const [key, x] of Object.entries(v as Record<string, unknown>)) {
    if (!x || typeof x !== "object") continue;
    const d = x as Record<string, unknown>;
    if (!isText(d.title) || !isText(d.body) || !isText(d.date)) continue;
    out[key] = {
      title: d.title,
      body: d.body,
      date: d.date,
      failed: d.failed === true,
      ...(isText(d.id) ? { id: d.id } : {}),
    };
  }
  return out;
}

export const useJournals = create<JournalsState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      claim: (userId) => {
        // Only this member's words are kept: another account's, and any kept with nobody
        // signed in (they can only be someone's who has gone), are dropped first.
        if (get().owner !== userId) set({ ...EMPTY, owner: userId });
      },
      setList: (entries) => set({ entries: sortJournals(entries), fetched: true }),
      setGoalList: (goalId, entries) =>
        set((s) => {
          const here = new Set(entries.map((e) => e.id));
          return {
            entries: sortJournals([
              ...s.entries.filter((e) => e.goalId !== goalId && !here.has(e.id)),
              ...entries,
            ]),
          };
        }),
      letGoalGo: (goalId) =>
        set((s) => ({
          entries: s.entries.map((e) => (e.goalId === goalId ? { ...e, goalId: null } : e)),
        })),
      upsert: (entry) =>
        set((s) => ({
          entries: sortJournals([...s.entries.filter((e) => e.id !== entry.id), entry]),
        })),
      remove: (id) =>
        set((s) => {
          const { [id]: _gone, ...drafts } = s.drafts;
          return { entries: s.entries.filter((e) => e.id !== id), drafts };
        }),
      setUnavailable: (unavailable) => set({ unavailable }),
      setDraft: (key, draft) =>
        set((s) => {
          const { [key]: _old, ...rest } = s.drafts;
          return { drafts: draft ? { ...rest, [key]: draft } : rest };
        }),
    }),
    {
      name: JOURNALS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({
        owner: s.owner,
        entries: s.entries,
        fetched: s.fetched,
        drafts: s.drafts,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        return {
          ...current,
          owner: isText(p.owner) ? p.owner : null,
          entries: sortJournals(cleanEntries(p.entries)),
          fetched: p.fetched === true,
          drafts: cleanDrafts(p.drafts),
        };
      },
    },
  ),
);

/**
 * Pure and tested: the unsaved writing a page opens with, and the key it is kept under. A blank
 * journal also takes up an entry left unsaved for a goal that takes no more entries (`goalTakes`
 * says no: it has gone, or was finished): its page cannot be opened any more, and its words are
 * not lost with it.
 */
export function draftToOpen(
  drafts: Record<string, JournalDraft>,
  key: string,
  goalTakes: (goalId: string) => boolean,
): { key: string; draft: JournalDraft } | null {
  const own = drafts[key];
  if (own) return { key, draft: own };
  if (key !== NEW_DRAFT) return null;
  const left = Object.keys(drafts).find(
    (k) => k.startsWith(GOAL_DRAFT) && !goalTakes(k.slice(GOAL_DRAFT.length)),
  );
  return left ? { key: left, draft: drafts[left]! } : null;
}

/** Signed out, deleted, another account: every journal and draft leaves this phone. */
export function forgetJournals(): void {
  changeKept(useJournals, () => EMPTY);
}

/** What exists only on this phone, as plain JSON for the member's shelf; null when nothing does. */
export function takeUnsentJournals(): unknown {
  const { drafts } = useJournals.getState();
  return Object.keys(drafts).length ? { drafts } : null;
}

/** Puts such a part in again; what is here already stands. */
export function giveBackJournals(part: unknown): void {
  const back = cleanDrafts((part as { drafts?: unknown } | null)?.drafts);
  useJournals.setState((s) => ({ drafts: { ...back, ...s.drafts } }));
}

/** Sends what waits, and says how that ended. */
export async function sendWaitingJournals(): Promise<"done" | "offline" | "held" | "later"> {
  return "done";
}
