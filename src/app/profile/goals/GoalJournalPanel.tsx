"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocalTimeZone } from "@/components/ui/useLocalToday";
import { dayInWords } from "@/lib/i18n/months";
import {
  JournalDraftNotice,
  JournalSaveAlert,
  forgetJournalDraft,
  journalFieldProblems,
  keepJournalDraft,
  readJournalDraft,
  sendJournalEntry,
  useJournalLeaveGuard,
  type JournalFieldProblems,
  type JournalSaveFailure,
} from "../journal/journal-save";
import { useAttemptId } from "../member-change";
import { stillAt } from "../still-at";
import type { GoalJournalLabels } from "./labels";

export type GoalJournalEntry = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  /** The date given to it in an app; an entry written here has none. */
  entryDate?: string | null;
};

/** An entry's day: the date it was given, else the one it was written on, where the reader is. */
export function entryDay(
  entry: Pick<GoalJournalEntry, "createdAt" | "entryDate">,
  locale: string,
  timeZone: string,
  style: "long" | "medium",
): string {
  return entry.entryDate
    ? dayInWords(new Date(entry.entryDate), locale, { style, timeZone: "UTC" })
    : dayInWords(new Date(entry.createdAt), locale, { style, timeZone });
}

/** As many entries as one request is answered with. */
const ENTRIES_AT_ONCE = 200;

/** Every entry of the goal, newest first. */
async function readEntries(goalId: string): Promise<GoalJournalEntry[]> {
  // By id: one written between two requests moves the last of the first into the second.
  const entries = new Map<string, GoalJournalEntry>();
  for (let skip = 0; ; skip += ENTRIES_AT_ONCE) {
    const res = await fetch(
      `/api/journal?goalId=${encodeURIComponent(goalId)}&sort=newest&take=${ENTRIES_AT_ONCE}&skip=${skip}`,
    );
    if (!res.ok) throw new Error(`journal answered ${res.status}`);
    const more = ((await res.json()) as { entries: GoalJournalEntry[] }).entries;
    for (const entry of more) entries.set(entry.id, entry);
    if (more.length < ENTRIES_AT_ONCE) return [...entries.values()];
  }
}

type Props = {
  goalId: string;
  /** Initial entries supplied by the server when the goal first renders. */
  initialEntries?: GoalJournalEntry[];
  /** When true, the panel is open and lazily fetches the user's
   *  journal entries scoped to this goal. */
  open: boolean;
  labels: GoalJournalLabels;
};

/** Where a goal's panel keeps its unsaved words. The goal's own card reads it too. */
export function goalDraftKey(goalId: string): string {
  return `goal:${goalId}`;
}

/**
 * Inline journal panel rendered under each goal card. Lets a user
 * record reflections, progress, struggles, graces received, and
 * completion notes against the goal they're walking. Entries persist
 * with the goal: when the goal is later marked complete, they show
 * up under the user's Completed Goals view on their profile.
 */
export function GoalJournalPanel({ goalId, initialEntries, open, labels }: Props) {
  const [entries, setEntries] = useState<GoalJournalEntry[]>(initialEntries ?? []);
  const [loaded, setLoaded] = useState(!!initialEntries);
  // Counted up to read the entries again.
  const [reading, setReading] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<JournalSaveFailure | null>(null);
  const [problems, setProblems] = useState<JournalFieldProblems>({ title: null, body: null });
  const [restored, setRestored] = useState(false);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const attempt = useAttemptId();
  const router = useRouter();
  const timeZone = useLocalTimeZone();
  const uid = useId();
  const titleErrorId = `${uid}-title-error`;
  const bodyErrorId = `${uid}-body-error`;
  const draftKey = goalDraftKey(goalId);

  useJournalLeaveGuard(draftKey, labels.leaveWarning);

  useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const all = await readEntries(goalId);
        if (!cancelled) {
          setEntries(all);
          setLoaded(true);
        }
      } catch {
        // Opening the panel again asks again.
        if (!cancelled) setError(labels.loadFailed);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goalId, open, loaded, reading, labels.loadFailed]);

  // Words left unsaved when the reader went elsewhere are waiting when they come back. The
  // goal's card opens the panel for them.
  useEffect(() => {
    const draft = readJournalDraft(draftKey);
    if (!draft) return;
    setTitle(draft.title);
    setBody(draft.body);
    setRestored(true);
  }, [draftKey]);

  // What is checked is what gets sent, and that is trimmed. Once a field has been found too
  // long, its message goes as soon as its reason does.
  useEffect(() => {
    setProblems((current) =>
      current.title || current.body
        ? journalFieldProblems(title.trim(), body.trim(), labels)
        : current,
    );
  }, [title, body, labels]);

  async function submit() {
    const t = title.trim();
    const b = body.trim();
    if (!t || !b || pending) return;
    setError(null);
    setFailure(null);
    const found = journalFieldProblems(t, b, labels);
    setProblems(found);
    if (found.title || found.body) {
      (found.title ? titleRef : bodyRef).current?.focus();
      return;
    }
    setPending(true);
    const sent = await sendJournalEntry("/api/journal", "POST", {
      id: attempt.idFor(JSON.stringify([t, b])),
      title: t,
      body: b,
      goalId,
    });
    setPending(false);
    if (sent.failure) {
      setFailure(sent.failure);
      return;
    }
    attempt.done();
    // It is saved, whatever becomes of this answer.
    const data = (await sent.response.json().catch(() => null)) as {
      entry?: GoalJournalEntry;
    } | null;
    const entry = data?.entry;
    if (entry) setEntries((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)]);
    // Where that answer cannot be read, or the entries were still on their way, perhaps
    // without this one, they are fetched again.
    if (!entry || !loaded) {
      setLoaded(false);
      setReading((n) => n + 1);
    }
    // Back to the journal page finds it there too.
    router.refresh();
    // Words written since Save was pressed are not in it. They stay, unsaved.
    const now = readJournalDraft(draftKey);
    if (now && (now.title !== title || now.body !== body)) return;
    forgetJournalDraft(draftKey);
    setRestored(false);
    setTitle("");
    setBody("");
    if (stillAt(formRef.current)) titleRef.current?.focus();
  }

  if (!open) return null;

  return (
    <div className="vf-panel-inset">
      {/* The count is live so a saved entry is announced where it is made. */}
      <p className="vf-eyebrow" aria-live="polite">
        {labels.journal}
        {loaded || entries.length > 0 ? ` · ${entries.length}` : null}
      </p>
      <p className="vf-fineprint mt-1">{labels.intro}</p>

      <form
        ref={formRef}
        className="vf-form mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {restored ? <JournalDraftNotice text={labels.draftBack} /> : null}
        <div>
          <label className="vf-label" htmlFor={`${uid}-title`}>
            {labels.entryTitle}
          </label>
          {/* No maxLength here or below: a browser cuts pasted text at it without a word,
              so the limits are checked at Save, as on the journal page. */}
          <input
            ref={titleRef}
            id={`${uid}-title`}
            className="vf-input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              keepJournalDraft(draftKey, { title: e.target.value, body });
            }}
            aria-invalid={problems.title ? true : undefined}
            aria-describedby={problems.title ? titleErrorId : undefined}
          />
          {problems.title ? (
            <p id={titleErrorId} role="alert" className="vf-field-error">
              {problems.title}
            </p>
          ) : null}
        </div>
        <div>
          <label className="vf-label" htmlFor={`${uid}-body`}>
            {labels.entryBody}
          </label>
          <textarea
            ref={bodyRef}
            id={`${uid}-body`}
            className="vf-input vf-input-prose"
            rows={3}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              keepJournalDraft(draftKey, { title, body: e.target.value });
            }}
            aria-invalid={problems.body ? true : undefined}
            aria-describedby={problems.body ? bodyErrorId : undefined}
          />
          {problems.body ? (
            <p id={bodyErrorId} role="alert" className="vf-field-error">
              {problems.body}
            </p>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="vf-notice vf-notice-error">
            {error}
          </p>
        ) : null}
        <JournalSaveAlert failure={failure} labels={labels} logInNext="/profile/goals" />
        <div>
          <button
            type="submit"
            className="vf-btn vf-btn-sm vf-btn-primary"
            disabled={!title.trim() || !body.trim()}
            aria-disabled={pending}
            aria-busy={pending}
          >
            {labels.saveEntry}
          </button>
        </div>
      </form>

      {entries.length > 0 ? (
        <ul className="vf-rows mt-4 border-t border-[color:var(--rule)]">
          {entries.map((entry) => (
            <li key={entry.id} className="py-3">
              <h3 className="vf-row-title">{entry.title}</h3>
              <p className="vf-entry-meta">{entryDay(entry, labels.locale, timeZone, "medium")}</p>
              <p className="vf-panel-text whitespace-pre-wrap">{entry.body}</p>
            </li>
          ))}
        </ul>
      ) : loaded ? (
        <p className="vf-fineprint mt-3">{labels.noEntries}</p>
      ) : null}
    </div>
  );
}
