import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { sortJournals, type JournalEntry, type JournalFields } from "@/journal/model";

/**
 * The member's journals on this phone (1.3, J1): the list as the server last gave it, so
 * it reads offline, and the writing that has not been saved yet (a draft), so a failed save
 * loses nothing. They are the member's private words: the whole store is emptied when the
 * account signs out, is deleted, or another account takes the phone's place
 * (src/account/index.ts), and `owner` says whose they are.
 */
export const NEW_DRAFT = "new";

/** Unsaved writing: for a new journal under `NEW_DRAFT`, else for the entry with that id. */
export type JournalDraft = JournalFields & {
  /** A save was tried and failed (the page says so and offers Try again). */
  failed: boolean;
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
  upsert: (entry: JournalEntry) => void;
  remove: (id: string) => void;
  setUnavailable: (unavailable: boolean) => void;
  setDraft: (key: string, draft: JournalDraft | null) => void;
  /** Everything is forgotten (signed out, deleted, another account). */
  clear: () => void;
};

export const JOURNALS_STORAGE_KEY = "viafidei-journals";

const EMPTY = {
  owner: null,
  entries: [] as JournalEntry[],
  fetched: false,
  drafts: {} as Record<string, JournalDraft>,
  unavailable: false,
};

const str = (v: unknown): v is string => typeof v === "string";

function cleanEntries(v: unknown): JournalEntry[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): JournalEntry[] => {
    if (!x || typeof x !== "object") return [];
    const e = x as Record<string, unknown>;
    if (!str(e.id) || !str(e.title) || !str(e.body) || !str(e.date)) return [];
    return [
      {
        id: e.id,
        title: e.title,
        body: e.body,
        date: e.date,
        createdAt: str(e.createdAt) ? e.createdAt : "",
        updatedAt: str(e.updatedAt) ? e.updatedAt : "",
        isFavorite: e.isFavorite === true,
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
    if (!str(d.title) || !str(d.body) || !str(d.date)) continue;
    out[key] = { title: d.title, body: d.body, date: d.date, failed: d.failed === true };
  }
  return out;
}

export const useJournals = create<JournalsState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      claim: (userId) => {
        const { owner } = get();
        if (owner === userId) return;
        // Another account's words never reach this one; an unclaimed store (nobody signed in
        // when it was written) belongs to whoever is here now.
        set(owner === null ? { owner: userId } : { ...EMPTY, owner: userId });
      },
      setList: (entries) => set({ entries: sortJournals(entries), fetched: true }),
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
      clear: () => set({ ...EMPTY }),
    }),
    {
      name: JOURNALS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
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
          owner: str(p.owner) ? p.owner : null,
          entries: sortJournals(cleanEntries(p.entries)),
          fetched: p.fetched === true,
          drafts: cleanDrafts(p.drafts),
        };
      },
    },
  ),
);

/** Tests and the account layer: forget every journal and draft on this phone. */
export function forgetJournals(): void {
  useJournals.getState().clear();
}
