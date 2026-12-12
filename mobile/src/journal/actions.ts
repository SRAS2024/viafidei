import { ApiError } from "@/api/errors";
import { newId } from "@/api/ids";
import {
  getJournalApi,
  journalFailure,
  type JournalApi,
  type JournalFailure,
  type NewJournal,
} from "@/api/journal";
import { useAccount } from "@/store/account";
import { newDraftKey, useJournals, type JournalDraft } from "@/store/journals";
import { storableJournalText, type JournalEntry, type JournalFields } from "./model";

/**
 * How a journal call ended. "signed_out": nobody is signed in, or the member who asked has gone
 * meanwhile: there is nobody to tell.
 */
export type Outcome<T = undefined> =
  { ok: true; value: T } | { ok: false; failure: JournalFailure | "signed_out" };

/** Nobody is signed in, or the member who asked has gone: nothing is asked or kept. */
const GONE = { ok: false, failure: "signed_out" } as const;

/** The signed-in member's id (the phone's journals are claimed for them first), or null. */
function claim(): string | null {
  const user = useAccount.getState().user;
  if (!user) return null;
  useJournals.getState().claim(user.id);
  return user.id;
}

/**
 * The member who asked is still the one here, and the journals are still theirs. An answer
 * that arrives after they signed out (or their account was deleted) is not written: the phone
 * forgot their words when they left, and nothing may bring them back for the next person.
 */
function stillMine(userId: string): boolean {
  return useAccount.getState().user?.id === userId && useJournals.getState().owner === userId;
}

/**
 * Keeps unsaved writing on the phone (null: none to keep) for the member who opened the page
 * only: an editor that closes because its account signed out writes nothing as it goes.
 */
export function keepDraft(userId: string | null, key: string, draft: JournalDraft | null): void {
  if (userId === null || useAccount.getState().user?.id !== userId) return;
  useJournals.getState().claim(userId);
  useJournals.getState().setDraft(key, draft);
}

/**
 * Asks the server for the list. A failure keeps what is on the phone: offline says so (the
 * page shows the copy it has), and a server with no journal routes yet says so calmly.
 */
export async function refreshJournals(): Promise<Outcome<JournalEntry[]>> {
  const me = claim();
  if (!me) return GONE;
  try {
    const entries = await getJournalApi().list();
    if (!stillMine(me)) return GONE;
    const store = useJournals.getState();
    store.setList(entries);
    store.setUnavailable(false);
    return { ok: true, value: useJournals.getState().entries };
  } catch (e) {
    if (!stillMine(me)) return GONE;
    const failure = journalFailure(e, true);
    if (failure === "unavailable") useJournals.getState().setUnavailable(true);
    return { ok: false, failure };
  }
}

/** One goal's entries, fresh from the server (1.4); the phone's copy stays when it fails. */
export async function refreshGoalJournals(goalId: string): Promise<Outcome> {
  const me = claim();
  if (!me) return GONE;
  try {
    const entries = await getJournalApi().list(goalId);
    if (!stillMine(me)) return GONE;
    useJournals.getState().setGoalList(goalId, entries);
    return { ok: true, value: undefined };
  } catch (e) {
    return stillMine(me) ? { ok: false, failure: journalFailure(e, true) } : GONE;
  }
}

/** One entry, fresh from the server (the copy on the phone stays when it cannot be reached). */
export async function loadJournal(id: string): Promise<Outcome<JournalEntry>> {
  const me = claim();
  if (!me) return GONE;
  try {
    const entry = await getJournalApi().get(id);
    if (!stillMine(me)) return GONE;
    useJournals.getState().upsert(entry);
    return { ok: true, value: entry };
  } catch (e) {
    if (!stillMine(me)) return GONE;
    const failure = journalFailure(e, false);
    // Gone from the server (deleted on the website): gone here too.
    if (failure === "missing") useJournals.getState().remove(id);
    return { ok: false, failure };
  }
}

/**
 * Writes a new entry. `again`: a save with this id was sent before and its answer was lost, so
 * what comes back may be the entry as it was first written: it is made to say what is written
 * now. An entry whose goal was deleted meanwhile is kept without it (the answer's `goalId` says
 * so, and the page tells the member).
 */
async function write(api: JournalApi, journal: NewJournal, again: boolean): Promise<JournalEntry> {
  const { id: _id, goalId, ...fields } = journal;
  const entry = await api.create(journal).catch((e: unknown) => {
    if (!(goalId && e instanceof ApiError && e.status === 404)) throw e;
    return api.create({ id: journal.id, ...fields });
  });
  const same =
    entry.title === fields.title && entry.body === fields.body && entry.date === fields.date;
  return again && !same ? api.update(entry.id, fields) : entry;
}

/**
 * Saves a new entry (no `id`; `goalId` for one written for a goal) or a change. The draft is
 * kept, under `key`, until the server has it; a save that fails leaves the draft marked as
 * failed, so the page offers Try again. A new entry's draft keeps the id made for it, so trying
 * again never writes the entry twice.
 */
export async function saveJournal(
  id: string | null,
  fields: JournalFields,
  goalId: string | null = null,
  key: string = id ?? newDraftKey(goalId),
): Promise<Outcome<JournalEntry>> {
  const me = claim();
  if (!me) return GONE;
  const clean: JournalFields = {
    title: storableJournalText(fields.title).trim(),
    body: storableJournalText(fields.body),
    date: fields.date,
  };
  const store = useJournals.getState();
  const before = id ? undefined : store.drafts[key]?.id;
  const made = id ? {} : { id: before ?? newId() };
  store.setDraft(key, { ...fields, failed: false, ...made });
  try {
    const api = getJournalApi();
    const entry = id
      ? await api.update(id, clean)
      : await write(
          api,
          { ...clean, id: made.id!, ...(goalId ? { goalId } : {}) },
          before !== undefined,
        );
    if (!stillMine(me)) return GONE;
    const after = useJournals.getState();
    after.upsert(entry);
    after.setDraft(key, null);
    after.setUnavailable(false);
    return { ok: true, value: entry };
  } catch (e) {
    if (!stillMine(me)) return GONE;
    const failure = journalFailure(e, id === null);
    const after = useJournals.getState();
    if (failure === "unavailable") after.setUnavailable(true);
    if (failure === "missing" && id) after.remove(id);
    // The writing stays, so nothing is lost (a deleted entry's draft goes with it, above). An id
    // that is another entry's (409) is made anew for the next try.
    const taken = e instanceof ApiError && e.status === 409;
    if (failure !== "missing") {
      after.setDraft(key, { ...fields, failed: true, ...(taken ? {} : made) });
    }
    return { ok: false, failure };
  }
}

/** Deletes an entry (the server answers the same when it is already gone). */
export async function deleteJournal(id: string): Promise<Outcome> {
  const me = claim();
  if (!me) return GONE;
  try {
    await getJournalApi().remove(id);
    if (!stillMine(me)) return GONE;
    useJournals.getState().remove(id);
    return { ok: true, value: undefined };
  } catch (e) {
    return stillMine(me) ? { ok: false, failure: journalFailure(e, false) } : GONE;
  }
}
