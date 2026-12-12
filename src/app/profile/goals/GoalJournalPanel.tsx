"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isLoggedOut, LoggedOut } from "@/components/profile/logged-out";
import { localIsoDate } from "@/components/ui/useLocalToday";
import { visibleText } from "@/lib/content-shared/plain-text";
import { dayInWords } from "@/lib/i18n/months";
import {
  JournalDraftNotice,
  JournalSaveAlert,
  forgetJournalDraft,
  keepJournalDraft,
  readJournalDraft,
  sendJournalEntry,
  useJournalFieldProblems,
  useJournalLeaveGuard,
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
  /** The day it is of, as its writer had it; null for an older entry written on the website. */
  entryDate?: string | null;
};

/**
 * An entry's day, as the journal's own page and the apps show it (journal-date.ts): the date
 * it has, else the day it was made in UTC. A calendar date, so no time zone may move it.
 */
export function entryDay(
  entry: Pick<GoalJournalEntry, "createdAt" | "entryDate">,
  locale: string,
  style: "long" | "medium",
): string {
  return dayInWords(new Date(entry.entryDate ?? entry.createdAt), locale, {
    style,
    timeZone: "UTC",
  });
}

/** As many entries as are asked for at once. Where they are long, fewer come. */
const ENTRIES_AT_ONCE = 200;

/** Where the goal's entries are, newest first, from the one at `skip` on: an EntriesRead. */
export const entriesUrl = (goalId: string, skip: number) =>
  `/api/journal?goalId=${encodeURIComponent(goalId)}&sort=newest&take=${ENTRIES_AT_ONCE}&skip=${skip}`;

/** Some of them, and where the rest begin; null when there is no more. */
export type EntriesRead = { entries: GoalJournalEntry[]; nextSkip: number | null };

/**
 * An answer to entriesUrl. The rest begin further on or nowhere: while a new version of the
 * site is put up the one before it still answers, and that one does not say.
 */
export const entriesRead = ({ entries, nextSkip }: EntriesRead, skip: number): EntriesRead => ({
  entries,
  nextSkip: (nextSkip ?? 0) > skip ? nextSkip : null,
});

/**
 * Entries read one part after another, each of them once: one written between two requests
 * moves the last of the first part into the second.
 */
export const eachOnce = (entries: GoalJournalEntry[]): GoalJournalEntry[] => [
  ...new Map(entries.map((entry) => [entry.id, entry])).values(),
];

/** Every entry of the goal, newest first, unless the reader is logged in here no more. */
async function readEntries(goalId: string): Promise<GoalJournalEntry[] | "logged_out"> {
  const entries: GoalJournalEntry[] = [];
  for (let skip: number | null = 0; skip !== null; ) {
    const res: Response = await fetch(entriesUrl(goalId, skip));
    if (isLoggedOut(res)) return "logged_out";
    if (!res.ok) throw new Error(`journal answered ${res.status}`);
    const more = entriesRead(await res.json(), skip);
    entries.push(...more.entries);
    skip = more.nextSkip;
  }
  return eachOnce(entries);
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
  /** Why the entries already written are not here. */
  const [unread, setUnread] = useState<"failed" | "logged_out" | null>(null);
  const [failure, setFailure] = useState<JournalSaveFailure | null>(null);
  const problems = useJournalFieldProblems(labels);
  const [restored, setRestored] = useState(false);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const attempt = useAttemptId();
  const router = useRouter();
  const uid = useId();
  const draftKey = goalDraftKey(goalId);

  useJournalLeaveGuard(draftKey, labels.leaveWarning);

  useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    setUnread(null);
    (async () => {
      try {
        const all = await readEntries(goalId);
        if (cancelled) return;
        if (all === "logged_out") return setUnread("logged_out");
        setEntries(all);
        setLoaded(true);
      } catch {
        // Opening the panel again asks again.
        if (!cancelled) setUnread("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goalId, open, loaded, reading]);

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
  const { recheck } = problems;
  useEffect(() => recheck(visibleText(title), visibleText(body)), [title, body, recheck]);

  async function submit() {
    const t = visibleText(title);
    const b = visibleText(body);
    if (!t || !b || pending) return;
    setUnread(null);
    setFailure(null);
    const tooLong = problems.check(t, b);
    if (tooLong) {
      (tooLong === "title" ? titleRef : bodyRef).current?.focus();
      return;
    }
    setPending(true);
    const sent = await sendJournalEntry({
      id: attempt.idFor(JSON.stringify([t, b])),
      title: t,
      body: b,
      date: localIsoDate(),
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
            {...problems.title.aria}
          />
          {problems.title.problem}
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
            {...problems.body.aria}
          />
          {problems.body.problem}
        </div>
        {unread ? (
          <p role="alert" className="vf-notice vf-notice-error">
            {unread === "logged_out" ? (
              <LoggedOut labels={labels.loggedOut} next="/profile/goals" />
            ) : (
              labels.loadFailed
            )}
          </p>
        ) : null}
        <JournalSaveAlert failure={failure} labels={labels} logInNext="/profile/goals" />
        <div>
          <button
            type="submit"
            className="vf-btn vf-btn-sm vf-btn-primary"
            disabled={!visibleText(title) || !visibleText(body)}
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
              <p className="vf-entry-meta">{entryDay(entry, labels.locale, "medium")}</p>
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
