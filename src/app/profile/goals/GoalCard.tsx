"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useFieldAsLeft } from "@/components/ui/useFieldAsLeft";
import { visibleText } from "@/lib/content-shared/plain-text";
import { fill } from "@/lib/i18n/fill";
import { dayInWords } from "@/lib/i18n/months";
import { colon } from "@/lib/i18n/typography";
import { readJournalDraft } from "../journal/journal-save";
import {
  ChangeAlert,
  sendChange,
  useAttemptId,
  type ChangeFailure,
  type ChangeProblem,
} from "../member-change";
import { stillAt } from "../still-at";
import { allFit, useLimit } from "../useLimit";
import { changedElsewhere, EditGoalForm } from "./GoalForms";
import { GoalJournalPanel, goalDraftKey } from "./GoalJournalPanel";
import { isOverdue, type GoalStep, type GoalView } from "./goal-view";
import type { GoalLabels } from "./labels";
import { GOAL_STEP_MAX } from "./limits";

/**
 * How a goal leaves the list its card is in. "already_done" is a goal found to have been
 * finished somewhere else, in the app or another window.
 */
export type GoalLeaves = "completed" | "already_done" | "archived" | "restored" | "deleted";

/** The same, in words. */
export function whatLeft(
  how: GoalLeaves,
  goal: Pick<GoalView, "title">,
  labels: GoalLabels,
): string {
  const words: Record<GoalLeaves, string> = {
    completed: labels.finished,
    already_done: labels.alreadyDone,
    archived: labels.putAway,
    restored: labels.restored,
    deleted: labels.deleted,
  };
  return fill(words[how], { name: goal.title });
}

function StepBox({
  ticked,
  busy,
  onTick,
}: {
  ticked: boolean;
  busy: boolean;
  onTick: (ticked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useFieldAsLeft(ref, (box) => {
    if (box.checked !== ticked) onTick(box.checked);
  });
  return (
    <input
      ref={ref}
      type="checkbox"
      autoComplete="off"
      checked={ticked}
      aria-busy={busy}
      onChange={(e) => onTick(e.target.checked)}
    />
  );
}

export function GoalCard({
  goal,
  today,
  labels,
  onChange,
  onLeave,
}: {
  goal: GoalView;
  /** The reader's own date, "YYYY-MM-DD"; null while it is not known. */
  today: string | null;
  labels: GoalLabels;
  /**
   * Changes the goal as it is in the list by then, not as this card last drew it: two
   * changes on their way at once must not undo each other. Never its status, which would
   * take the card from under the reader to another list: that is for `onLeave`.
   */
  onChange: (change: (current: GoalView) => GoalView) => void;
  /** `here` is whether the reader is still in the card that goes. */
  onLeave: (how: GoalLeaves, here: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [newStep, setNewStep] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  // What is on its way to the server: a new step, or a change that can take the goal away.
  const [sending, setSending] = useState<"step" | "goal" | null>(null);
  const busy = sending !== null;
  const [busySteps, setBusySteps] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  // What is seen to change in the card, where focus does not tell it; this says it.
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const addStepRef = useRef<HTMLFormElement>(null);
  const stepLimit = useLimit<HTMLInputElement>(newStep, GOAL_STEP_MAX, labels.change);
  const newStepRef = stepLimit.ref;
  useFieldAsLeft(newStepRef, (field) => setNewStep(field.value));
  const refocusEdit = useRef(false);
  const stepAttempt = useAttemptId();
  const uid = useId();
  const headingId = `${uid}-heading`;
  const stepId = `${uid}-step`;
  const journalId = `${uid}-journal`;
  const url = `/api/goals/${goal.id}`;
  /** A button's name to a screen reader: what it does, and to what. */
  const named = (action: string, what: string) => `${action}${colon(labels.locale)}${what}`;

  // A journal left unsaved in this goal's panel opens again with its words.
  useEffect(() => {
    if (readJournalDraft(goalDraftKey(goal.id))) setJournalOpen(true);
  }, [goal.id]);

  // Editing swaps the card's text for its fields and back; focus goes with it.
  useEffect(() => {
    if (editing || !refocusEdit.current) return;
    refocusEdit.current = false;
    editButtonRef.current?.focus();
  }, [editing]);

  function closeEditor(here: boolean) {
    refocusEdit.current = here;
    setEditing(false);
  }

  /** What was said of the change before this one has been said. */
  function startAfresh() {
    setProblem(null);
    setNote("");
  }

  /** One change to the goal at a time: a second press while the first is on its way is one press. */
  async function oneAtATime(what: "step" | "goal", change: () => Promise<void>) {
    if (busy) return;
    startAfresh();
    setSending(what);
    await change();
    setSending(null);
  }

  /**
   * Whether an entry begun in this goal's journal is still unsaved. The card is the only
   * place it can be saved from, so the goal must not leave with it.
   */
  const entryUnsaved = () => Boolean(readJournalDraft(goalDraftKey(goal.id)));

  /**
   * The goal leaves this list, and the card with it. Only put away or brought back does it
   * keep a card, which opens with the entry that was begun in this one.
   */
  function leave(how: GoalLeaves) {
    const keepsCard = how === "archived" || how === "restored";
    if (!keepsCard && entryUnsaved()) {
      setProblem({ failure: null, message: whatLeft(how, goal, labels) });
    } else {
      onLeave(how, stillAt(cardRef.current));
    }
  }

  /** Stops, and says why, before something that would take an unsaved entry away. */
  function keepsEntry(): boolean {
    if (!entryUnsaved()) return false;
    setJournalOpen(true);
    setProblem({ failure: null, message: labels.unsavedEntry });
    return true;
  }

  /** What a refused change says. A goal that is not here to be changed leaves the list. */
  function refused(failure: ChangeFailure, message: string) {
    if (failure === "gone") leave("deleted");
    else if (failure === "conflict") leave("already_done");
    else setProblem({ failure, message });
  }

  function move(action: "complete" | "archive" | "restore", how: GoalLeaves) {
    void oneAtATime("goal", async () => {
      const { failure } = await sendChange(`${url}/${action}`, "POST");
      if (failure) refused(failure, labels.updateFailed);
      else leave(how);
    });
  }

  function deleteGoal() {
    setConfirmDelete(false);
    void oneAtATime("goal", async () => {
      const { failure } = await sendChange(url, "DELETE");
      // Deleted already, in the app or another window, is what was asked for.
      if (failure && failure !== "gone") refused(failure, labels.deleteFailed);
      else leave("deleted");
    });
  }

  function setStepBusy(id: string, isBusy: boolean) {
    setBusySteps((current) => {
      const next = new Set(current);
      if (isBusy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** A step that is not there: the goal has gone with it, or it has other steps by now. */
  async function readAgain() {
    const now = await sendChange<{ goal: GoalView }>(url, "GET");
    if (now.failure) return refused(now.failure, labels.stepSaveFailed);
    if (now.data.goal.status === "COMPLETED") return leave("already_done");
    onChange((current) => ({ ...now.data.goal, status: current.status }));
    setProblem({ failure: "gone", message: labels.stepGone });
  }

  async function tickStep(step: GoalStep, isCompleted: boolean) {
    if (busySteps.has(step.id)) return;
    // The box changes at once, as a checkbox should, and goes back if the save fails;
    // waiting for the server left it looking unresponsive.
    const show = (ticked: boolean) =>
      onChange((current) => ({
        ...current,
        checklist: current.checklist.map((s) =>
          s.id === step.id ? { ...s, isCompleted: ticked } : s,
        ),
      }));
    startAfresh();
    setStepBusy(step.id, true);
    show(isCompleted);
    const { failure } = await sendChange(`${url}/checklist/${step.id}`, "PATCH", { isCompleted });
    setStepBusy(step.id, false);
    if (!failure) return;
    show(!isCompleted);
    if (failure === "gone") await readAgain();
    else refused(failure, labels.stepSaveFailed);
  }

  function addStep() {
    const label = visibleText(newStep);
    if (!label || busy) return;
    if (!allFit(stepLimit)) return startAfresh();
    void oneAtATime("step", async () => {
      const sent = await sendChange<{ item: GoalStep }>(`${url}/checklist`, "POST", {
        id: stepAttempt.idFor(label),
        label,
      });
      if (sent.failure) {
        // The card stays even where the goal is gone or finished: it holds what was typed.
        setProblem({
          failure: sent.failure,
          message: changedElsewhere(sent.failure, goal, labels) ?? labels.stepAddFailed,
          typed: true,
        });
        return;
      }
      stepAttempt.done();
      const { item } = sent.data;
      onChange((current) => ({
        ...current,
        checklist: [...current.checklist.filter((s) => s.id !== item.id), item],
      }));
      // The next step may already be half typed.
      setNewStep((typed) => (visibleText(typed) === label ? "" : typed));
      setNote(fill(labels.stepAdded, { label: item.label }));
      if (stillAt(addStepRef.current)) newStepRef.current?.focus();
    });
  }

  async function removeStep(step: GoalStep, button: HTMLButtonElement) {
    if (busySteps.has(step.id)) return;
    startAfresh();
    setStepBusy(step.id, true);
    const { failure } = await sendChange(`${url}/checklist/${step.id}`, "DELETE");
    setStepBusy(step.id, false);
    if (failure && failure !== "gone") {
      refused(failure, labels.stepRemoveFailed);
      return;
    }
    // Its button goes with the step. The field below is the nearest control that always
    // remains, and a goal put away, which has none, has its heading.
    if (stillAt(button)) (newStepRef.current ?? headingRef.current)?.focus();
    onChange((current) => ({
      ...current,
      checklist: current.checklist.filter((s) => s.id !== step.id),
    }));
    setNote(fill(labels.stepRemoved, { label: step.label }));
  }

  const putAway = goal.status === "ARCHIVED";
  const overdue = isOverdue(goal, today);
  const stepsDone = goal.checklist.filter((c) => c.isCompleted).length;

  return (
    <article
      ref={cardRef}
      className="vf-panel"
      aria-labelledby={editing ? undefined : headingId}
      aria-label={editing ? goal.title : undefined}
    >
      {editing ? (
        <EditGoalForm
          goal={goal}
          labels={labels}
          onSaved={(saved, { done, here }) => {
            onChange((current) => ({
              ...saved,
              status: current.status,
              checklist: current.checklist,
            }));
            if (done) closeEditor(here);
            if (!here) setNote(fill(labels.saved, { name: saved.title }));
          }}
          onClose={() => closeEditor(true)}
        />
      ) : (
        <>
          <h2 ref={headingRef} id={headingId} tabIndex={-1} className="vf-entry-title">
            {goal.title}
          </h2>
          {/* A date's punctuation can differ between server and browser; both are right. */}
          <p className="vf-entry-meta" suppressHydrationWarning>
            <span className={overdue ? "vf-overdue" : undefined}>
              {putAway ? labels.archived : overdue ? labels.overdue : labels.active}
            </span>
            {goal.dueDate
              ? ` · ${fill(labels.due, {
                  date: dayInWords(new Date(goal.dueDate), labels.locale, {
                    style: "medium",
                    timeZone: "UTC",
                  }),
                })}`
              : ""}
          </p>
          {goal.description ? <p className="vf-panel-text">{goal.description}</p> : null}
        </>
      )}

      {goal.checklist.length > 0 ? (
        <>
          <p className="vf-eyebrow mt-4">
            {labels.checklist} · {stepsDone}/{goal.checklist.length}
          </p>
          <ul className="vf-checklist mt-1.5">
            {goal.checklist.map((step) => (
              <li key={step.id}>
                <label className="vf-check">
                  <StepBox
                    ticked={step.isCompleted}
                    busy={busySteps.has(step.id)}
                    onTick={(isCompleted) => void tickStep(step, isCompleted)}
                  />
                  <span className="min-w-0">{step.label}</span>
                </label>
                <button
                  type="button"
                  onClick={(e) => void removeStep(step, e.currentTarget)}
                  className="vf-icon-btn"
                  aria-disabled={busySteps.has(step.id)}
                  aria-label={named(labels.remove, step.label)}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {!putAway ? (
        <form
          ref={addStepRef}
          className="vf-add-row"
          onSubmit={(e) => {
            e.preventDefault();
            addStep();
          }}
        >
          <label htmlFor={stepId} className="sr-only">
            {labels.addStep}
          </label>
          <input
            ref={newStepRef}
            id={stepId}
            className="vf-input"
            placeholder={labels.addStep}
            value={newStep}
            onChange={(e) => setNewStep(e.target.value)}
            {...stepLimit.aria}
          />
          <button
            type="submit"
            className="vf-btn vf-btn-sm vf-btn-ghost"
            disabled={!visibleText(newStep)}
            aria-disabled={busy}
            aria-label={labels.addStep}
          >
            <span aria-hidden="true">+</span>
          </button>
        </form>
      ) : null}
      {putAway ? null : stepLimit.problem}
      {/* On the page before there is anything to say, so its text is announced. */}
      <p role="status" className="sr-only">
        {note}
      </p>

      <ChangeAlert
        problem={problem}
        labels={labels.change}
        next="/profile/goals"
        className="mt-3"
      />

      {!editing ? (
        <div className="vf-panel-actions">
          {putAway ? (
            <button
              type="button"
              className="vf-btn vf-btn-sm vf-btn-ghost"
              aria-disabled={busy}
              aria-label={named(labels.restore, goal.title)}
              onClick={() => move("restore", "restored")}
            >
              {labels.restore}
            </button>
          ) : (
            <>
              <button
                ref={editButtonRef}
                type="button"
                className="vf-btn vf-btn-sm vf-btn-ghost"
                // What is typed in a card that goes would go with it.
                aria-disabled={sending === "goal"}
                aria-label={named(labels.edit, goal.title)}
                onClick={() => {
                  if (sending === "goal") return;
                  startAfresh();
                  setEditing(true);
                }}
              >
                {labels.edit}
              </button>
              <button
                type="button"
                className="vf-btn vf-btn-sm vf-btn-ghost"
                aria-disabled={busy}
                aria-label={named(labels.complete, goal.title)}
                onClick={() => {
                  if (!keepsEntry()) move("complete", "completed");
                }}
              >
                {labels.complete}
              </button>
              <button
                type="button"
                className="vf-btn vf-btn-sm vf-btn-ghost"
                aria-disabled={busy}
                aria-label={named(labels.archive, goal.title)}
                onClick={() => move("archive", "archived")}
              >
                {labels.archive}
              </button>
            </>
          )}
          <button
            type="button"
            className="vf-btn vf-btn-sm vf-btn-ghost"
            onClick={() => setJournalOpen((v) => !v)}
            aria-expanded={journalOpen}
            aria-controls={journalId}
            aria-label={named(journalOpen ? labels.hideJournal : labels.openJournal, goal.title)}
          >
            {journalOpen ? labels.hideJournal : labels.openJournal}
          </button>
          <button
            type="button"
            className="vf-link-danger"
            aria-disabled={busy}
            aria-label={named(labels.delete, goal.title)}
            onClick={() => {
              if (!keepsEntry()) setConfirmDelete(true);
            }}
          >
            {labels.delete}
          </button>
        </div>
      ) : null}

      <div id={journalId}>
        <GoalJournalPanel goalId={goal.id} open={journalOpen} labels={labels.journal} />
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={labels.deleteTitle}
        body={labels.deleteBody}
        entityName={goal.title}
        cancelLabel={labels.cancel}
        confirmLabel={labels.delete}
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={deleteGoal}
      />
    </article>
  );
}
