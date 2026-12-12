"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SentenceWithLink } from "@/components/ui/SentenceWithLink";
import { useLocalTimeZone } from "@/components/ui/useLocalToday";
import { fill } from "@/lib/i18n/fill";
import { dayInWords } from "@/lib/i18n/months";
import { colon } from "@/lib/i18n/typography";
import { LandingNotice, type Notice } from "../../LandingNotice";
import { ChangeAlert, sendChange, type ChangeProblem } from "../../member-change";
import { stillAt } from "../../still-at";
import { useDeleted, useLastRead } from "../../useLastRead";
import {
  eachOnce,
  entriesRead,
  entriesUrl,
  entryDay,
  type EntriesRead,
  type GoalJournalEntry,
} from "../GoalJournalPanel";
import type { GoalStep, GoalView } from "../goal-view";
import type { CompletedGoalLabels } from "../labels";

export type CompletedGoalView = Pick<GoalView, "id" | "title" | "description"> & {
  completedAt: string | null;
  checklist: Pick<GoalStep, "id" | "label" | "isCompleted">[];
  /** "Journal · 3 entries", which the page counts in the reader's language. */
  journalHeading: string;
  /** The newest of them. */
  journal: GoalJournalEntry[];
  /** Where the others begin, when they are more than one page holds; null when they are not. */
  journalGoesOnAt: number | null;
};

function CompletedGoal({
  goal,
  labels,
  onDeleted,
}: {
  goal: CompletedGoalView;
  labels: CompletedGoalLabels;
  /** `here` is whether the reader is still in the card that goes. */
  onDeleted: (here: boolean) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  /** The entries read here after those that came with the page. */
  const [later, setLater] = useState<EntriesRead | null>(null);
  const [reading, setReading] = useState(false);
  /** The entry that focus goes to. A new object is a new landing, even on the same one. */
  const [landOn, setLandOn] = useState<{ id: string } | null>(null);
  const landRef = useRef<HTMLHeadingElement>(null);
  const timeZone = useLocalTimeZone();
  const stepsDone = goal.checklist.filter((c) => c.isCompleted).length;
  const journal = eachOnce([...goal.journal, ...(later?.entries ?? [])]);
  const goesOnAt = later ? later.nextSkip : goal.journalGoesOnAt;

  useEffect(() => {
    if (landOn && stillAt(cardRef.current)) landRef.current?.focus();
  }, [landOn]);

  async function showMore(skip: number) {
    if (reading) return;
    setProblem(null);
    setReading(true);
    const { failure, data } = await sendChange<EntriesRead>(entriesUrl(goal.id, skip), "GET");
    setReading(false);
    if (failure) {
      // Nothing was to be saved, so no answer is no more than entries that did not come.
      setProblem({
        failure: failure === "no_answer" ? null : failure,
        message: labels.journalLoadFailed,
      });
      return;
    }
    const { entries, nextSkip } = entriesRead(data, skip);
    setLater({ nextSkip, entries: [...(later?.entries ?? []), ...entries] });
    // The reader goes on with the first that came, or is left at the last where none did.
    const land = entries[0] ?? journal.at(-1);
    setLandOn(land ? { id: land.id } : null);
  }

  async function deleteGoal() {
    setConfirming(false);
    if (busy) return;
    setProblem(null);
    setBusy(true);
    const { failure } = await sendChange(`/api/goals/${goal.id}`, "DELETE");
    setBusy(false);
    // Deleted already, in the app or another window, is what was asked for.
    if (failure && failure !== "gone") setProblem({ failure, message: labels.deleteFailed });
    else onDeleted(stillAt(cardRef.current));
  }

  return (
    <article ref={cardRef} className="vf-panel">
      <h2 className="vf-entry-title">{goal.title}</h2>
      {goal.completedAt ? (
        <p className="vf-entry-meta" suppressHydrationWarning>
          {fill(
            labels.completedOn,
            { date: dayInWords(new Date(goal.completedAt), labels.locale, { timeZone }) },
            labels.locale,
          )}
        </p>
      ) : null}
      {goal.description ? <p className="vf-panel-text">{goal.description}</p> : null}

      {goal.checklist.length > 0 ? (
        <>
          <p className="vf-eyebrow mt-4">
            {labels.checklist} · {stepsDone}/{goal.checklist.length}
          </p>
          {/* A record, not a form: each box says whether the step was done, to a screen
              reader as well as to the eye, and cannot be changed. */}
          <ul className="vf-checklist mt-1.5">
            {goal.checklist.map((step) => (
              <li key={step.id}>
                <label className="vf-check">
                  <input type="checkbox" checked={step.isCompleted} disabled readOnly />
                  <span className="min-w-0">{step.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {journal.length > 0 || goesOnAt !== null ? (
        <div className="vf-panel-inset">
          <p className="vf-eyebrow">{goal.journalHeading}</p>
          {journal.length > 0 ? (
            <ul className="vf-rows mt-1">
              {journal.map((entry) => (
                <li key={entry.id} className="py-3 last:pb-0">
                  <h3
                    className="vf-row-title"
                    {...(entry.id === landOn?.id ? { ref: landRef, tabIndex: -1 } : {})}
                  >
                    {entry.title}
                  </h3>
                  <p className="vf-entry-meta" suppressHydrationWarning>
                    {entryDay(entry, labels.locale, "long")}
                  </p>
                  <p className="vf-panel-text whitespace-pre-wrap">{entry.body}</p>
                </li>
              ))}
            </ul>
          ) : null}
          {goesOnAt !== null ? (
            <button
              type="button"
              className="vf-btn vf-btn-sm vf-btn-ghost mt-3"
              aria-disabled={reading}
              aria-busy={reading}
              aria-label={`${labels.showMore}${colon(labels.locale)}${goal.title}`}
              onClick={() => void showMore(goesOnAt)}
            >
              {labels.showMore}
            </button>
          ) : null}
        </div>
      ) : null}

      <ChangeAlert
        problem={problem}
        labels={labels.change}
        next="/profile/goals/completed"
        className="mt-3"
      />
      <div className="vf-panel-actions">
        <button
          type="button"
          className="vf-link-danger"
          aria-disabled={busy}
          aria-busy={busy}
          aria-label={`${labels.delete}${colon(labels.locale)}${goal.title}`}
          onClick={() => {
            if (!busy) setConfirming(true);
          }}
        >
          {labels.delete}
        </button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={labels.deleteTitle}
        body={labels.deleteBody}
        entityName={goal.title}
        cancelLabel={labels.cancel}
        confirmLabel={labels.delete}
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => void deleteGoal()}
      />
    </article>
  );
}

/** The goals a member has finished, each with its steps and its journal: kept until deleted. */
export function CompletedGoalList({
  read,
  labels,
}: {
  read: CompletedGoalView[] | null;
  labels: CompletedGoalLabels;
}) {
  const last = useLastRead(read);
  const { isDeleted, markDeleted } = useDeleted(last);
  const [notice, setNotice] = useState<Notice | null>(null);
  const router = useRouter();

  if (!last) {
    return (
      <p role="alert" className="vf-notice vf-notice-error">
        {labels.change.loadFailed}
      </p>
    );
  }
  const goals = last.filter((goal) => !isDeleted(goal.id));

  return (
    <>
      <LandingNotice notice={notice} />
      {goals.length === 0 ? (
        <p className="vf-section-lede text-center">
          <SentenceWithLink
            sentence={labels.empty}
            link={
              <Link href="/profile/goals" className="vf-link">
                {labels.goals}
              </Link>
            }
          />
        </p>
      ) : (
        <div className="vf-panel-list">
          {goals.map((goal) => (
            <CompletedGoal
              key={goal.id}
              goal={goal}
              labels={labels}
              onDeleted={(here) => {
                markDeleted(goal.id);
                setNotice({ text: fill(labels.deleted, { name: goal.title }), focus: here });
                // The goals page counts these.
                router.refresh();
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
