import { create } from "zustand";

import { newId } from "@/api/ids";
import {
  JOURNAL_WORDS,
  sortJournals,
  type JournalEntry,
  type JournalFields,
  type JournalHere,
} from "@/journal/model";
import { stopSendingJournals } from "@/journal/send";
import {
  entriesFrom,
  listWith,
  unsentJournalsFrom,
  withoutEntry,
  type JournalDraft,
  type UnsentJournals,
  type WaitingJournal,
} from "@/journal/unsent";
import {
  change,
  changedSince,
  changeThing,
  isoNow,
  sendingIn,
  without,
  withoutThing,
  withThing,
  type Changes,
} from "@/waiting/kept";
import { backInTheList } from "@/waiting/listed";
import type { Why } from "@/waiting/model";
import { remembered } from "@/waiting/remembered";
import { leftOf } from "@/waiting/send";
import { raw } from "@/waiting/stored";
import { stillSignedIn, useAccount } from "./account";
import { changeKept, persist } from "./phone";
import { isText } from "./stored";

export { sendWaitingJournals } from "@/journal/send";

/**
 * The member's journals on this phone (1.3, J1): the list as the server last gave it, so it reads
 * offline, and what was written here and is not in the account yet (1.4: entries and changes that
 * were saved, and the words of a form that was not: src/journal/unsent.ts). They are the
 * member's private words: the whole store is emptied when the login ends or the account is deleted
 * (src/account/door.ts), and `owner` says whose they are. What the account does not have by then
 * is put on the member's shelf first (src/account/shelf.ts).
 */
export const NEW_DRAFT = "new";

/** The draft of a new entry for one goal (1.4): each goal has its own. */
const GOAL_DRAFT = "new:";
export const newDraftKey = (goalId: string | null): string =>
  goalId ? `${GOAL_DRAFT}${goalId}` : NEW_DRAFT;
const isNewDraft = (key: string) => key === NEW_DRAFT || key.startsWith(GOAL_DRAFT);

type JournalsState = Changes &
  UnsentJournals & {
    owner: string | null;
    /**
     * Ids that became others since the app was opened: what is open under the old one goes on
     * (idNow).
     */
    renamed: Record<string, string>;
    /** The list as the account last gave it: the pages read `journalsHere`. */
    entries: JournalEntry[];
    /** The list has come from the server at least once (so "No Journals" is true, not a guess). */
    fetched: boolean;
    /** The server has no journal routes yet (not kept: asked again at each launch). */
    unavailable: boolean;
    /** Whose journals these are: another account's are dropped first. */
    claim: (userId: string) => void;
    /** The whole list, as the server gave it when it was asked at `changes` `asked`. */
    setList: (entries: JournalEntry[], asked?: number) => void;
    /** One goal's entries as the server gave them: the others stay as they are (1.4). */
    setGoalList: (goalId: string, entries: JournalEntry[], asked?: number) => void;
    /** A goal was deleted: what was written for it stays, as the member's other journals. */
    letGoalGo: (goalId: string) => void;
    /** A goal that waits has another id now. */
    renameGoal: (goalId: string, id: string) => void;
    /** One entry as the account has it, asked for at `changes` `asked`. */
    upsert: (entry: JournalEntry, asked?: number) => void;
    /** The member deleted it: nothing of it stays. */
    remove: (id: string) => void;
    /** It is no longer in the account; what was written here and did not arrive there stays. */
    lost: (id: string) => void;
    setUnavailable: (unavailable: boolean) => void;
    setDraft: (key: string, draft: JournalDraft | null) => void;
    /** Saved here: it waits from now on, in the place of what waited under its id. */
    wait: (journal: Pick<WaitingJournal, "id" | "fields" | "base" | "goalId">) => void;
    /**
     * What waits under `id` takes these words and waits as it did: one that waits as gone from
     * the account keeps that reason, and what it was written over (polish lane data, round 4:
     * saveJournal).
     */
    rewrite: (id: string, fields: JournalFields) => void;
    /** The member lets go of what waits under `id`: a change, or a new one. */
    drop: (id: string) => void;
    setWhy: (id: string, why: Why | null) => void;
    /** These words go out for `id` (Side.sending). */
    sending: (id: string, words: Partial<JournalFields>) => () => void;
    /**
     * The account has what waited as `words` (Side.arrived). A server older than 1.4 gives a new
     * entry an id of its own.
     */
    arrived: (id: string, words: JournalFields, entry: JournalEntry) => void;
    /** Another row has its id: it gets a new one, which is the answer. */
    rename: (id: string) => string;
  };

export const JOURNALS_STORAGE_KEY = "viafidei-journals";

const EMPTY = {
  owner: null as string | null,
  entries: [] as JournalEntry[],
  fetched: false,
  ...unsentJournalsFrom({}, []),
  unavailable: false,
  changed: {} as Record<string, number>,
  renamed: {} as Record<string, string>,
};

/** What was typed for `id`, and the pages that are open on it, go on under its other id. */
const goesOn = (s: JournalsState, id: string, next: string) => {
  const draft = s.drafts[id];
  return {
    drafts: draft ? { ...without(s.drafts, id), [next]: draft } : s.drafts,
    renamed: { ...s.renamed, [id]: next },
  };
};

export const useJournals = create<JournalsState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      changes: 0,
      claim: (userId) => {
        // Only this member's words are kept: another account's, and any kept with nobody
        // signed in (they can only be someone's who has gone), are dropped first.
        if (get().owner !== userId) set({ ...EMPTY, owner: userId });
      },
      setList: (entries, asked = Infinity) =>
        set((s) => {
          const own = changedSince(s, asked);
          const there = new Set(entries.map((e) => e.id));
          // 1.5: one that waited as gone from the account, and is in its list after all, is a
          // change of it again (src/waiting/listed.ts).
          const back = backInTheList(
            JOURNAL_WORDS,
            s.waiting,
            entries.filter((e) => !own(e.id)),
          );
          // What was written in entries that the account does not have any more stays.
          const written = [
            ...back.map((w) => w.id),
            ...Object.keys(s.drafts).filter((key) => !isNewDraft(key)),
          ].filter((id) => !there.has(id) && !own(id));
          const { drafts, waiting } = written.reduce(withoutEntry, { ...s, waiting: back });
          return {
            drafts,
            waiting,
            entries: sortJournals([
              ...entries.filter((e) => !own(e.id)),
              ...s.entries.filter((e) => own(e.id)),
            ]),
            fetched: true,
          };
        }),
      setGoalList: (goalId, entries, asked = Infinity) =>
        set((s) => {
          const own = changedSince(s, asked);
          const there = new Set(entries.map((e) => e.id));
          // One that is not in this list may still be in the account, without its goal: where
          // something was written in it here, the whole list says whether it is.
          const written = (id: string) => id in s.drafts || s.waiting.some((w) => w.id === id);
          return {
            // 1.5: as in the whole list, one that waited as gone is a change of it again.
            waiting: backInTheList(
              JOURNAL_WORDS,
              s.waiting,
              entries.filter((e) => !own(e.id)),
            ),
            entries: sortJournals([
              ...entries.filter((e) => !own(e.id)),
              ...s.entries.filter(
                (e) => own(e.id) || (!there.has(e.id) && (e.goalId !== goalId || written(e.id))),
              ),
            ]),
          };
        }),
      letGoalGo: (goalId) =>
        set((s) => ({
          entries: s.entries.map((e) => (e.goalId === goalId ? { ...e, goalId: null } : e)),
          waiting: s.waiting.map((w) => (w.goalId === goalId ? { ...w, goalId: null } : w)),
        })),
      renameGoal: (goalId, id) =>
        set((s) => {
          const key = newDraftKey(goalId);
          const draft = s.drafts[key];
          return {
            waiting: s.waiting.map((w) => (w.goalId === goalId ? { ...w, goalId: id } : w)),
            drafts: draft ? { ...without(s.drafts, key), [newDraftKey(id)]: draft } : s.drafts,
          };
        }),
      upsert: (entry, asked = Infinity) =>
        set((s) =>
          changedSince(s, asked)(entry.id)
            ? {}
            : {
                entries: sortJournals([...withoutThing(s.entries, entry.id), entry]),
                ...change(s, entry.id),
                // 1.5: one that waited as gone from the account, which has it, is a change of it.
                waiting: backInTheList(JOURNAL_WORDS, s.waiting, [entry]),
              },
        ),
      remove: (id) =>
        set((s) => ({
          entries: withoutThing(s.entries, id),
          drafts: without(s.drafts, id),
          waiting: withoutThing(s.waiting, id),
          gone: s.gone.filter((g) => g !== id),
          ...change(s, id),
        })),
      lost: (id) =>
        set((s) => {
          const { entries, drafts, waiting } = withoutEntry(s, id);
          return { entries, drafts, waiting, ...change(s, id) };
        }),
      setUnavailable: (unavailable) => set({ unavailable }),
      setDraft: (key, draft) =>
        set((s) => ({ drafts: draft ? { ...s.drafts, [key]: draft } : without(s.drafts, key) })),
      wait: (journal) =>
        set((s) => {
          const before = s.waiting.find((w) => w.id === journal.id);
          const { at, sent } = before ?? { at: isoNow(), sent: [] };
          return { waiting: withThing(s.waiting, { ...journal, at, sent, why: null }) };
        }),
      rewrite: (id, fields) =>
        set((s) => ({ waiting: changeThing(s.waiting, id, () => ({ fields })) })),
      drop: (id) =>
        set((s) => {
          const own = s.waiting.find((w) => w.id === id);
          return {
            waiting: withoutThing(s.waiting, id),
            drafts: without(s.drafts, id),
            // A new one may have arrived without this phone's knowing: the account is told.
            gone: own && !own.base && own.sent.length ? [...s.gone, id] : s.gone,
          };
        }),
      setWhy: (id, why) => set((s) => ({ waiting: changeThing(s.waiting, id, () => ({ why })) })),
      sending: (journal, words) =>
        sendingIn<JournalFields, WaitingJournal>(
          (id, next) => set((s) => ({ waiting: changeThing(s.waiting, id, next) })),
          journal,
          words,
        ),
      arrived: (id, words, entry) =>
        set((s) => {
          const own = s.waiting.find((w) => w.id === id);
          const left = own ? leftOf(JOURNAL_WORDS, own, words, entry) : null;
          const others = withoutThing(s.waiting, id);
          return {
            entries: sortJournals([...withoutThing(s.entries, entry.id), entry]),
            waiting: left ? [...others, left] : others,
            unavailable: false,
            ...(entry.id === id ? null : goesOn(s, id, entry.id)),
            ...change(s, entry.id),
          };
        }),
      rename: (id) => {
        const next = newId();
        set((s) => ({
          waiting: changeThing(s.waiting, id, () => ({ id: next, sent: [] })),
          ...goesOn(s, id, next),
        }));
        return next;
      },
    }),
    {
      name: JOURNALS_STORAGE_KEY,
      version: 1,
      partialize: ({ owner, entries, fetched, drafts, waiting, gone }) => ({
        owner,
        entries,
        fetched,
        drafts,
        waiting,
        gone,
      }),
      merge: (persisted, current) => {
        const p = raw(persisted) ?? {};
        const entries = entriesFrom(p.entries);
        return {
          ...current,
          owner: isText(p.owner) ? p.owner : null,
          entries,
          fetched: p.fetched === true,
          ...unsentJournalsFrom(p, entries),
        };
      },
    },
  ),
);

const here = remembered(listWith);

/** The member's journals as they are on this phone: the account's, with what waits in its place. */
export const journalsHere = (s: JournalsState): JournalHere[] => here(s.entries, s.waiting, s.gone);

/** The id that what was opened as `id` has now. */
export const idNow = (s: JournalsState, id: string): string => s.renamed[id] ?? id;

/** One of them, or null. */
export const findJournal = (s: JournalsState, id: string): JournalHere | null => {
  const now = idNow(s, id);
  return journalsHere(s).find((e) => e.id === now) ?? null;
};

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

// --- The member's leaving and coming back --------------------------------------------------------

/** Signed out, deleted, another account: every journal and draft leaves this phone. */
export function forgetJournals(): void {
  stopSendingJournals();
  changeKept(useJournals, () => EMPTY);
}

/**
 * What exists only on this phone, as plain data, for when its member leaves (null: nothing). It
 * stays where it is: forgetJournals takes it away.
 */
export function takeUnsentJournals(): unknown {
  const { owner, drafts, waiting, gone } = useJournals.getState();
  const some = Object.keys(drafts).length + waiting.length + gone.length;
  return owner && some ? { owner, drafts, waiting, gone } : null;
}

/**
 * Puts such a part in again, for the member whose it is, looked at like anything read from the
 * phone. What is here already stands, so it may run twice.
 */
export function giveBackJournals(part: unknown): void {
  const p = raw(part);
  if (!p || !isText(p.owner) || !p.owner) return;
  if (useAccount.getState().user && !stillSignedIn(p.owner)) return;
  useJournals.getState().claim(p.owner);
  useJournals.setState((s) => {
    const back = unsentJournalsFrom(p, s.entries);
    const ids = new Set(s.waiting.map((w) => w.id));
    return {
      drafts: { ...back.drafts, ...s.drafts },
      waiting: [...back.waiting.filter((w) => !ids.has(w.id)), ...s.waiting],
      gone: [...new Set([...back.gone, ...s.gone])],
    };
  });
}
