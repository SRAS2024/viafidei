/**
 * What a member wrote in their journals on this phone and the account does not have yet (1.4), and
 * the rules about it: what the phone kept of it, what becomes of it when the entry has gone from
 * the account, and how the pages show the journals with it. All of it is pure and tested;
 * src/store/journals.ts keeps it, send.ts sends it.
 */
import { isText } from "@/store/stored";
import { isoNow, without, withoutThing, withThing } from "@/waiting/kept";
import { lastKnown } from "@/waiting/listed";
import { isChoice, type Waiting } from "@/waiting/model";
import { raw, waitingFrom } from "@/waiting/stored";
import {
  JOURNAL_WORDS,
  sortJournals,
  type JournalEntry,
  type JournalFields,
  type JournalHere,
} from "./model";

/** A form's words that were not saved. */
export type JournalDraft = JournalFields & {
  /** The words the form had when the writing began; null for a new journal. */
  opened: JournalFields | null;
};

/** An entry that waits: a new one knows the goal it is written for. */
export type WaitingJournal = Waiting<JournalFields, JournalEntry> & { goalId: string | null };

export type UnsentJournals = {
  /** For a new journal under NEW_DRAFT (newDraftKey), else for the entry with that id. */
  drafts: Record<string, JournalDraft>;
  waiting: WaitingJournal[];
  /** Removed here, while the account may have them: it is told, and they are shown no more. */
  gone: string[];
};

// --- What the phone kept -------------------------------------------------------------------------

function fieldsFrom(v: unknown): JournalFields | null {
  const d = raw(v);
  if (!d || !isText(d.title) || !isText(d.body) || !isText(d.date)) return null;
  return { title: d.title, body: d.body, date: d.date };
}

function entryFrom(v: unknown): JournalEntry | null {
  const e = raw(v);
  const fields = fieldsFrom(v);
  if (!e || !fields || !isText(e.id)) return null;
  return {
    id: e.id,
    ...fields,
    createdAt: isText(e.createdAt) ? e.createdAt : "",
    updatedAt: isText(e.updatedAt) ? e.updatedAt : "",
    isFavorite: e.isFavorite === true,
    goalId: isText(e.goalId) ? e.goalId : null,
  };
}

export const entriesFrom = (v: unknown): JournalEntry[] =>
  Array.isArray(v) ? sortJournals(v.flatMap((x) => entryFrom(x) ?? [])) : [];

/**
 * The words that were not saved. Before 1.4 they did not say over which words they were written:
 * for an entry, those are the ones this phone has of it (`entries`).
 */
function draftsFrom(v: unknown, entries: JournalEntry[]): Record<string, JournalDraft> {
  const drafts: Record<string, JournalDraft> = {};
  for (const [key, x] of Object.entries(raw(v) ?? {})) {
    const fields = fieldsFrom(x);
    if (!fields) continue;
    const entry = entries.find((e) => e.id === key);
    const opened = fieldsFrom(raw(x)?.opened) ?? (entry ? JOURNAL_WORDS.of(entry) : null);
    drafts[key] = { ...fields, opened };
  }
  return drafts;
}

/** What was kept of it, as far as it is whole. */
export const unsentJournalsFrom = (
  p: Record<string, unknown>,
  entries: JournalEntry[],
): UnsentJournals => ({
  drafts: draftsFrom(p.drafts, entries),
  waiting: waitingFrom(p.waiting, fieldsFrom, entryFrom, (w) => ({
    goalId: isText(w.goalId) ? w.goalId : null,
  })),
  gone: Array.isArray(p.gone) ? p.gone.filter(isText) : [],
});

// --- What becomes of it --------------------------------------------------------------------------

type Journals = Pick<UnsentJournals, "drafts" | "waiting"> & { entries: JournalEntry[] };

/**
 * What is left of an entry that has gone from the account. What was written in it here and did
 * not arrive, saved or not, becomes a journal that waits for the member to say what is to become
 * of it. It keeps what it was written over, and the account's time of the newest version this
 * phone had (lastKnown): should the account list it again, that says whether it was changed there
 * meanwhile (src/waiting/listed.ts).
 */
export function withoutEntry<J extends Journals>(j: J, id: string): J {
  const entry = j.entries.find((e) => e.id === id);
  const entries = withoutThing(j.entries, id);
  const waiting = j.waiting.find((w) => w.id === id);
  // One that the account never had cannot have gone from it.
  if (waiting && !waiting.base) return j;
  if (waiting) {
    const alone = {
      ...waiting,
      base: null,
      sent: [],
      why: "missing" as const,
      ...lastKnown(waiting.base, entry),
    };
    return { ...j, entries, waiting: withThing(j.waiting, alone) };
  }
  const draft = j.drafts[id];
  if (!draft) return { ...j, entries };
  const title = draft.title.trim() || entry?.title || draft.opened?.title || "";
  const over = entry && JOURNAL_WORDS.on(entry, draft.opened ?? JOURNAL_WORDS.of(entry));
  const alone: WaitingJournal = {
    id,
    fields: { ...JOURNAL_WORDS.of(draft), title },
    base: null,
    at: isoNow(),
    sent: [],
    why: "missing",
    goalId: entry?.goalId ?? null,
    ...lastKnown(over, entry),
  };
  return { ...j, entries, drafts: without(j.drafts, id), waiting: [...j.waiting, alone] };
}

// --- The journals as the pages show them ---------------------------------------------------------

/** One that waits: over the account's own, or by itself where the account has not given one. */
function shown(w: WaitingJournal, entry: JournalEntry | undefined): JournalHere {
  const waits = { is: w.base ? "change" : "new", why: w.why } as const;
  const base = entry ?? w.base;
  // Changed elsewhere too, or not known not to be (polish lane data, round 3): the account's
  // words are read, until the member has said which stand.
  if (base) return { ...base, ...(isChoice(w.why) && entry ? null : w.fields), waits };
  const { id, fields, at, goalId } = w;
  return { id, ...fields, createdAt: at, updatedAt: at, isFavorite: false, goalId, waits };
}

/** The list with what waits here in its place. */
export function listWith(
  entries: JournalEntry[],
  waiting: WaitingJournal[],
  gone: string[],
): JournalHere[] {
  if (!waiting.length && !gone.length) return entries;
  const waits = new Map(waiting.map((w) => [w.id, w]));
  const there = entries.filter((e) => !gone.includes(e.id));
  const ids = new Set(there.map((e) => e.id));
  return sortJournals([
    ...there.map((e) => (waits.has(e.id) ? shown(waits.get(e.id)!, e) : e)),
    ...waiting.filter((w) => !ids.has(w.id)).map((w) => shown(w, undefined)),
  ]);
}
