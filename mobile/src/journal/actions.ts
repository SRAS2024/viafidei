import { claimBy, claimFor, SIGNED_OUT, stillTheirs, type Ended } from "@/account/theirOwn";
import { newId } from "@/api/ids";
import { getJournalApi, journalFailure } from "@/api/journal";
import { sendGoal } from "@/goals/send";
import { findJournal, idNow, useJournals } from "@/store/journals";
import { isChoice, isSettled, type Why } from "@/waiting/model";
import { changeOf, savedIn, written, type Saved } from "@/waiting/send";
import {
  JOURNAL_WORDS,
  storableFields,
  type JournalEntry,
  type JournalFields,
  type JournalHere,
} from "./model";
import { goalBefore, sendJournal, sendWaitingJournals, tellGone } from "./send";
import type { JournalDraft } from "./unsent";

/** Why something asked for a journal was not done. */
export type JournalFailure = Why | "offline";
export type Outcome<T = undefined> = Ended<T, JournalFailure>;

const store = () => useJournals.getState();
const claim = () => claimFor(useJournals);
const stillMine = (me: string) => stillTheirs(useJournals, me);
const waitingOf = (id: string) => store().waiting.find((w) => w.id === id);

/**
 * Keeps unsaved writing on the phone (null: none), for the member who opened the page only. What
 * was written in an entry that has gone from the account meanwhile becomes a journal that waits
 * (src/journal/unsent.ts, withoutEntry): no page would open the entry for it any more.
 */
export function keepDraft(userId: string | null, key: string, draft: JournalDraft | null): void {
  if (!claimBy(useJournals, userId)) return;
  const now = idNow(store(), key);
  store().setDraft(now, draft);
  if (draft?.opened && !findJournal(store(), now)) store().lost(now);
}

/** The journals that wait as gone from the account. */
const missingJournals = () => store().waiting.flatMap((w) => (w.why === "missing" ? [w.id] : []));

/**
 * Asks the server for the list. A failure keeps what is on the phone: offline says so (the
 * page shows the copy it has), and a server with no journal routes yet says so calmly. What was
 * changed here after it was asked stays as it was changed.
 */
export async function refreshJournals(): Promise<Outcome> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const asked = store().changes;
  try {
    const entries = await getJournalApi().list();
    if (!stillMine(me)) return SIGNED_OUT;
    const missing = missingJournals();
    store().setList(entries, asked);
    store().setUnavailable(false);
    // 1.5: what waited as gone from the account, which lists it after all, goes now.
    if (missing.some((id) => !missingJournals().includes(id))) void sendWaitingJournals();
    return { ok: true, value: undefined };
  } catch (e) {
    if (!stillMine(me)) return SIGNED_OUT;
    const failure = journalFailure(e, true);
    if (failure === "unavailable") store().setUnavailable(true);
    return { ok: false, failure };
  }
}

/** One goal's entries, fresh from the server (1.4); the phone's copy stays when it fails. */
export async function refreshGoalJournals(goalId: string): Promise<Outcome> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const asked = store().changes;
  try {
    const entries = await getJournalApi().list(goalId);
    if (!stillMine(me)) return SIGNED_OUT;
    const missing = missingJournals();
    store().setGoalList(goalId, entries, asked);
    // 1.5: as from the whole list (refreshJournals).
    if (missing.some((id) => !missingJournals().includes(id))) void sendWaitingJournals();
    return { ok: true, value: undefined };
  } catch (e) {
    return stillMine(me) ? { ok: false, failure: journalFailure(e, true) } : SIGNED_OUT;
  }
}

/**
 * One entry, fresh from the server (the copy on the phone stays when it cannot be reached). One
 * that is only on this phone so far is not asked for. `opened`: the id its page was opened with.
 */
export async function loadJournal(opened: string): Promise<Outcome> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const id = idNow(store(), opened);
  const waiting = waitingOf(id);
  if (waiting && !waiting.base) return { ok: true, value: undefined };
  const asked = store().changes;
  try {
    const entry = await getJournalApi().get(id);
    if (!stillMine(me)) return SIGNED_OUT;
    store().upsert(entry, asked);
    return { ok: true, value: undefined };
  } catch (e) {
    if (!stillMine(me)) return SIGNED_OUT;
    const failure = journalFailure(e, false);
    // Gone from the account (deleted on the website): gone here too, but for what was written
    // here and did not arrive there.
    if (failure === "missing") store().lost(id);
    return { ok: false, failure };
  }
}

// --- Saving --------------------------------------------------------------------------------------

/** What a form saves. */
export type JournalSave = {
  fields: JournalFields;
  /** The words the form had when the writing began; what differs from them was changed here. */
  opened: JournalFields;
  /** The entry the page opened with; null for a new one. */
  entry: JournalEntry | null;
  /** What it is saved as: the entry's id, or the one that an earlier save of this form got. */
  id: string | null;
  /** The goal that a new one is written for. */
  goalId: string | null;
  /** The key its draft is kept under (src/store/journals.ts). */
  key: string;
};

/** What waits once this is saved; null when it says nothing that the account does not have. */
function toWait(save: JournalSave): Parameters<ReturnType<typeof store>["wait"]>[0] | null {
  const { entry, goalId } = save;
  const id = save.id && idNow(store(), save.id);
  const fields = storableFields(save.fields);
  const opened = storableFields(save.opened);
  const own = id ? waitingOf(id) : undefined;
  if (own) return { ...own, fields: written(own.fields, fields, opened) };
  const opening = entry?.id === id ? entry : null;
  const there = id ? (store().entries.find((e) => e.id === id) ?? opening) : null;
  if (!there) return { id: newId(), fields, base: null, goalId };
  const change = changeOf(JOURNAL_WORDS, there, fields, opened);
  return change && { id: there.id, ...change, goalId: there.goalId ?? null };
}

/**
 * Saves what a form has: first on this phone, where it stands in the list from then on, then in
 * the account, unless it has to wait (for the internet, or for its goal, which goes before it).
 * One that the account refuses keeps its words and why (src/waiting/model.ts), so the form, or
 * its page later, says so and goes on from there.
 *
 * One that waits as gone from the account ("missing") keeps that reason with the form's words,
 * and goes as Save as a new journal on its page does (sendAgain): asked for by its id first.
 * Polish lane data, round 4: the form's Save and Save as a new journal made it a new one, made
 * anew under its id; the account that has it after all answered with the entry as it stood, and
 * what was written here was lost (without the internet, by itself later, with no word).
 */
export async function saveJournal(save: JournalSave): Promise<Saved<JournalHere>> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const waiting = toWait(save);
  const gone = waiting !== null && waitingOf(waiting.id)?.why === "missing";
  if (gone) store().rewrite(waiting.id, waiting.fields);
  else if (waiting) store().wait(waiting);
  store().setDraft(idNow(store(), save.key), null);
  if (gone) return sendAgain(waiting.id);
  if (waiting) return sendSaved(waiting.id);
  return { ok: true, value: findJournal(store(), save.id!) ?? save.entry! };
}

/**
 * Both stay: the entry as it was changed elsewhere (or as the account has it, where this phone
 * cannot tell: "unsure"), and the form's words as a new journal. Where the two have come together
 * meanwhile, it is saved like any other.
 */
export async function saveAsNew(save: JournalSave): Promise<Saved<JournalHere>> {
  if (!claim()) return SIGNED_OUT;
  const waiting = toWait(save);
  if (!waiting || !isChoice(waitingOf(waiting.id)?.why ?? null)) return saveJournal(save);
  store().wait(waiting);
  store().setDraft(idNow(store(), save.key), null);
  return keepAsNew(waiting.id);
}

/** Writes a new entry for a goal without a form: what was written for the goal itself. */
export async function writeJournal(
  fields: JournalFields,
  goalId: string,
): Promise<Saved<JournalHere>> {
  if (!claim()) return SIGNED_OUT;
  const id = newId();
  store().wait({ id, fields: storableFields(fields), base: null, goalId });
  return sendSaved(id);
}

/** Sends one that has just been saved, after its goal, and tells how it stands then. */
async function sendSaved(id: string): Promise<Saved<JournalHere>> {
  const stands = (last: string) => savedIn(useJournals, () => findJournal(store(), last));
  const before = waitingOf(id);
  const goal = before && goalBefore(before);
  if (goal) {
    if (isSettled(goal.why)) return stands(id);
    const { refused } = await sendGoal(goal.id);
    if (refused?.why === "agreement") {
      store().setWhy(id, "agreement");
      return { ok: false, failure: "agreement", id };
    }
    if (refused) return refused.why === "signed_out" ? SIGNED_OUT : stands(id);
  }
  const { id: last, refused } = await sendJournal(id);
  if (!refused || refused.why === "offline") return stands(last);
  return refused.why === "signed_out" ? SIGNED_OUT : { ok: false, failure: refused.why, id: last };
}

/**
 * Sends one that waits now: Try again; one that has gone from the account goes as a new one
 * (Save as a new journal, on its page or its form: saveJournal). 1.5: that one is asked for by its
 * id first. The account that has it after all (1.4 took the host's answer while the website was
 * down for its own) makes it a change of it again (src/waiting/listed.ts), sent as any other:
 * made anew under its id, it would be answered with the entry as it stands, and what was written
 * here would be lost. One that 1.4 kept so is not
 * sent at all: the member says which words stand ("unsure", polish lane data round 3). Not
 * answered (offline), or refused for too many at once or a fault of the server, it stays as it
 * was, and the member is told why (polish lane data: 1.5 said that it needs the internet for
 * those too).
 */
export async function sendAgain(id: string): Promise<Saved<JournalHere>> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const own = waitingOf(id);
  if (own?.why === "missing") {
    try {
      const entry = await getJournalApi().get(id);
      if (!stillMine(me)) return SIGNED_OUT;
      store().upsert(entry);
    } catch (e) {
      if (!stillMine(me)) return SIGNED_OUT;
      const failure = journalFailure(e, false);
      if (failure === "agreement") return { ok: false, failure, id };
      if (failure === "offline") return { ok: false, failure, id };
      if (failure !== "missing") return { ok: false, failure, id, asItWas: true };
      store().wait(own);
    }
  }
  return sendSaved(id);
}

/**
 * Both stay: the entry as it was changed elsewhere, and what was written here as a new journal
 * (with what was typed and not saved, as that: its form has it when it is opened).
 */
export async function keepAsNew(id: string): Promise<Saved<JournalHere>> {
  const own = waitingOf(id);
  if (!claim() || !own) return SIGNED_OUT;
  const next = newId();
  const draft = store().drafts[id];
  store().wait({ id: next, fields: own.fields, base: null, goalId: own.goalId });
  if (draft) store().setDraft(next, draft);
  store().drop(id);
  return sendSaved(next);
}

/** The member lets go of what waits here: the entry is what the account has. */
export function discardMine(id: string): void {
  if (claim()) store().drop(id);
}

/**
 * Deletes a journal. One that only this phone has goes at once; one that the account has needs
 * the internet for it (the server answers the same when it is already gone).
 */
export async function deleteJournal(id: string): Promise<Outcome> {
  if (!claim()) return SIGNED_OUT;
  const own = waitingOf(id);
  if (own && !own.base) {
    store().drop(id);
    // A try whose answer was lost may have made it: the account is told.
    void sendWaitingJournals();
    return { ok: true, value: undefined };
  }
  const refused = await tellGone(id);
  if (!refused) return { ok: true, value: undefined };
  return refused.why === "signed_out" ? SIGNED_OUT : { ok: false, failure: refused.why };
}
