import { getJournalApi, journalFailure, type JournalFailure } from "@/api/journal";
import { useAccount } from "@/store/account";
import { NEW_DRAFT, useJournals } from "@/store/journals";
import { storableJournalText, type JournalEntry, type JournalFields } from "./model";

/** The words of a journal call that did not work, as the screens say them. */
export type Outcome<T = undefined> =
  { ok: true; value: T } | { ok: false; failure: JournalFailure };

/** The signed-in member's id: the phone's journals are claimed for them first. */
function claim(): void {
  const user = useAccount.getState().user;
  if (user) useJournals.getState().claim(user.id);
}

/**
 * Asks the server for the list. A failure keeps what is on the phone: offline says so (the
 * page shows the copy it has), and a server with no journal routes yet says so calmly.
 */
export async function refreshJournals(): Promise<Outcome<JournalEntry[]>> {
  claim();
  try {
    const entries = await getJournalApi().list();
    const store = useJournals.getState();
    store.setList(entries);
    store.setUnavailable(false);
    return { ok: true, value: useJournals.getState().entries };
  } catch (e) {
    const failure = journalFailure(e, true);
    if (failure === "unavailable") useJournals.getState().setUnavailable(true);
    return { ok: false, failure };
  }
}

/** One entry, fresh from the server (the copy on the phone stays when it cannot be reached). */
export async function loadJournal(id: string): Promise<Outcome<JournalEntry>> {
  claim();
  try {
    const entry = await getJournalApi().get(id);
    useJournals.getState().upsert(entry);
    return { ok: true, value: entry };
  } catch (e) {
    const failure = journalFailure(e, false);
    // Gone from the server (deleted on the website): gone here too.
    if (failure === "missing") useJournals.getState().remove(id);
    return { ok: false, failure };
  }
}

/**
 * Saves a new entry (no `id`) or a change. The draft is kept until the server has it; a save
 * that fails leaves the draft marked as failed, so the page offers Try again.
 */
export async function saveJournal(
  id: string | null,
  fields: JournalFields,
): Promise<Outcome<JournalEntry>> {
  claim();
  const key = id ?? NEW_DRAFT;
  const clean: JournalFields = {
    title: storableJournalText(fields.title).trim(),
    body: storableJournalText(fields.body),
    date: fields.date,
  };
  const store = useJournals.getState();
  store.setDraft(key, { ...fields, failed: false });
  try {
    const api = getJournalApi();
    const entry = id ? await api.update(id, clean) : await api.create(clean);
    const after = useJournals.getState();
    after.upsert(entry);
    after.setDraft(key, null);
    after.setUnavailable(false);
    return { ok: true, value: entry };
  } catch (e) {
    const failure = journalFailure(e, id === null);
    const after = useJournals.getState();
    if (failure === "unavailable") after.setUnavailable(true);
    if (failure === "missing" && id) after.remove(id);
    // The writing stays, so nothing is lost (a deleted entry's draft goes with it, above).
    if (failure !== "missing") after.setDraft(key, { ...fields, failed: true });
    return { ok: false, failure };
  }
}

/** Deletes an entry (the server answers the same when it is already gone). */
export async function deleteJournal(id: string): Promise<Outcome> {
  claim();
  try {
    await getJournalApi().remove(id);
    useJournals.getState().remove(id);
    return { ok: true, value: undefined };
  } catch (e) {
    return { ok: false, failure: journalFailure(e, false) };
  }
}
