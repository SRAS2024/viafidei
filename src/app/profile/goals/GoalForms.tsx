"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { visibleText } from "@/lib/content-shared/plain-text";
import { fill } from "@/lib/i18n/fill";
import {
  ChangeAlert,
  sendChange,
  useAttemptId,
  type ChangeFailure,
  type ChangeProblem,
} from "../member-change";
import { stillAt, type FormAnswered } from "../still-at";
import { allFit, useLimit } from "../useLimit";
import type { GoalView } from "./goal-view";
import type { GoalLabels } from "./labels";
import { GOAL_DESCRIPTION_MAX, GOAL_TITLE_MAX } from "./limits";

/**
 * What a change to a goal says when the goal itself was deleted or finished somewhere else,
 * in the app or another window. Null when the refusal has another reason.
 */
export function changedElsewhere(
  failure: ChangeFailure,
  goal: Pick<GoalView, "title">,
  labels: GoalLabels,
): string | null {
  if (failure === "gone") return fill(labels.deleted, { name: goal.title });
  if (failure === "conflict") return fill(labels.alreadyDone, { name: goal.title });
  return null;
}

/** What the fields hold; `due` as a date field gives it, "YYYY-MM-DD" or empty. */
type Fields = { title: string; description: string; due: string };

const EMPTY: Fields = { title: "", description: "", due: "" };

/** The same, as the API takes it. A due date is a calendar day, kept as midnight UTC. */
const asSent = ({ title, description, due }: Fields) => ({
  title: visibleText(title),
  description: visibleText(description) || null,
  dueDate: due ? `${due}T00:00:00.000Z` : null,
});

const sameGoal = (a: Fields, b: Fields) => JSON.stringify(asSent(a)) === JSON.stringify(asSent(b));

function DueDateField({
  value,
  onChange,
  labels,
}: {
  value: string;
  onChange: (due: string) => void;
  labels: GoalLabels;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  // Part of a date reads as no date, but a form holding one cannot be sent.
  const [unfinished, setUnfinished] = useState(false);

  return (
    <div>
      <label className="vf-label" htmlFor={id}>
        {labels.dueDate}
      </label>
      <input
        ref={ref}
        id={id}
        type="date"
        className="vf-input"
        // The dates the API takes. Unbounded, a date field accepts a six-digit year.
        min="1970-01-01"
        max="2099-12-31"
        value={value}
        onChange={(e) => {
          setUnfinished(e.target.validity.badInput);
          onChange(e.target.value);
        }}
      />
      {value || unfinished ? (
        <button
          type="button"
          className="vf-btn vf-btn-sm vf-btn-ghost mt-2"
          onClick={() => {
            if (ref.current) ref.current.value = "";
            setUnfinished(false);
            onChange("");
            // The button goes with the date. The field, now empty, is where it was.
            ref.current?.focus();
          }}
        >
          {labels.removeDueDate}
        </button>
      ) : null}
    </div>
  );
}

function useGoalLimits({ title, description }: Fields, { change }: GoalLabels) {
  return {
    title: useLimit<HTMLInputElement>(title, GOAL_TITLE_MAX, change),
    description: useLimit<HTMLTextAreaElement>(description, GOAL_DESCRIPTION_MAX, change),
  };
}

/** A goal's title, description and due date, which starting one and editing one both ask for. */
function GoalFields({
  fields,
  onChange,
  labels,
  limits,
}: {
  fields: Fields;
  onChange: (fields: Fields) => void;
  labels: GoalLabels;
  limits: ReturnType<typeof useGoalLimits>;
}) {
  const uid = useId();
  return (
    <>
      <div>
        <label className="vf-label" htmlFor={`${uid}-title`}>
          {labels.title}
        </label>
        <input
          ref={limits.title.ref}
          id={`${uid}-title`}
          className="vf-input"
          required
          value={fields.title}
          onChange={(e) => onChange({ ...fields, title: e.target.value })}
          {...limits.title.aria}
        />
        {limits.title.problem}
      </div>
      <div>
        <label className="vf-label" htmlFor={`${uid}-description`}>
          {labels.description}
        </label>
        <textarea
          ref={limits.description.ref}
          id={`${uid}-description`}
          rows={3}
          className="vf-input"
          value={fields.description}
          onChange={(e) => onChange({ ...fields, description: e.target.value })}
          {...limits.description.aria}
        />
        {limits.description.problem}
      </div>
      <DueDateField
        value={fields.due}
        onChange={(due) => onChange({ ...fields, due })}
        labels={labels}
      />
    </>
  );
}

/** Opening a form is asking to fill it in, so focus starts in its first field. */
function useFocusOnOpen(open: boolean, ref: RefObject<HTMLInputElement>) {
  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open, ref]);
}

/** What is typed here outlives the form's closing, until it is created or cancelled. */
export function CreateGoalForm({
  open,
  labels,
  onCreated,
  onCancel,
}: {
  open: boolean;
  labels: GoalLabels;
  onCreated: (goal: GoalView, form: FormAnswered) => void;
  onCancel: () => void;
}) {
  const [fields, setFields] = useState(EMPTY);
  const latest = useRef(fields);
  latest.current = fields;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const limits = useGoalLimits(fields, labels);
  useFocusOnOpen(open, limits.title.ref);
  const attempt = useAttemptId();

  async function create(completed: boolean) {
    // The browser says, in its own words, which field needs attention.
    if (busy || !formRef.current?.reportValidity()) return;
    setProblem(null);
    if (!allFit(limits.title, limits.description)) return;
    setBusy(true);
    const goal = asSent(fields);
    const id = attempt.idFor(JSON.stringify(goal));
    const sent = await sendChange<{ goal: GoalView }>("/api/goals", "POST", {
      id,
      ...goal,
      completed,
    });
    setBusy(false);
    // Answered for good, or (a conflict) the id is someone else's: the next try has its own.
    if (!sent.failure || sent.failure === "conflict") attempt.done();
    if (sent.failure) {
      setProblem({ failure: sent.failure, message: labels.createFailed, typed: true });
      return;
    }
    // What has been typed since is for another goal, and stays.
    const done = sameGoal(latest.current, fields);
    if (done) setFields(EMPTY);
    onCreated(sent.data.goal, { done, here: done && stillAt(formRef.current) });
  }

  if (!open) return null;

  return (
    <form
      ref={formRef}
      className="vf-panel vf-form mb-4"
      onSubmit={(e) => {
        e.preventDefault();
        void create(false);
      }}
    >
      <GoalFields fields={fields} onChange={setFields} labels={labels} limits={limits} />
      <ChangeAlert problem={problem} labels={labels.change} next="/profile/goals" />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="vf-btn vf-btn-primary"
          disabled={!visibleText(fields.title)}
          aria-disabled={busy}
          aria-busy={busy}
        >
          {labels.startGoal}
        </button>
        {/* For a goal the member finished before joining: it is created finished, with its
            milestone. */}
        <button
          type="button"
          className="vf-btn vf-btn-ghost"
          onClick={() => void create(true)}
          disabled={!visibleText(fields.title)}
          aria-disabled={busy}
        >
          {labels.alreadyCompleted}
        </button>
        <button
          type="button"
          className="vf-btn vf-btn-ghost"
          onClick={() => {
            setFields(EMPTY);
            setProblem(null);
            onCancel();
          }}
        >
          {labels.cancel}
        </button>
      </div>
    </form>
  );
}

/** Only what the member changed, so that nothing set elsewhere in the meantime is undone. */
function changesTo(before: Fields, fields: Fields): Partial<ReturnType<typeof asSent>> {
  const was = asSent(before);
  const now = asSent(fields);
  return {
    ...(now.title !== was.title ? { title: now.title } : {}),
    ...(now.description !== was.description ? { description: now.description } : {}),
    ...(now.dueDate !== was.dueDate ? { dueDate: now.dueDate } : {}),
  };
}

export function EditGoalForm({
  goal,
  labels,
  onSaved,
  onClose,
}: {
  goal: GoalView;
  labels: GoalLabels;
  onSaved: (goal: GoalView, form: FormAnswered) => void;
  onClose: () => void;
}) {
  /** The goal as the server has it. */
  const [before, setBefore] = useState<Fields>(() => ({
    title: goal.title,
    description: goal.description ?? "",
    due: goal.dueDate?.slice(0, 10) ?? "",
  }));
  const [fields, setFields] = useState(before);
  const latest = useRef(fields);
  latest.current = fields;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const limits = useGoalLimits(fields, labels);
  useFocusOnOpen(true, limits.title.ref);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setProblem(null);
    if (!allFit(limits.title, limits.description)) return;
    const changes = changesTo(before, fields);
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    const sent = await sendChange<{ goal: GoalView }>(`/api/goals/${goal.id}`, "PATCH", changes);
    setBusy(false);
    if (!sent.failure) {
      setBefore(fields);
      // The form stays with what has been typed in it since. One closed meanwhile has gone
      // already, and another may be open in its place.
      const form = formRef.current;
      const done = form !== null && sameGoal(latest.current, fields);
      onSaved(sent.data.goal, { done, here: done && stillAt(form) });
      return;
    }
    // Whatever the reason, the form stays, with what was typed.
    setProblem({
      failure: sent.failure,
      message: changedElsewhere(sent.failure, goal, labels) ?? labels.saveFailed,
      typed: true,
    });
  }

  return (
    <form ref={formRef} className="vf-form" onSubmit={(e) => void save(e)}>
      <GoalFields fields={fields} onChange={setFields} labels={labels} limits={limits} />
      <ChangeAlert problem={problem} labels={labels.change} next="/profile/goals" />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="vf-btn vf-btn-primary"
          disabled={!visibleText(fields.title)}
          aria-disabled={busy}
          aria-busy={busy}
        >
          {labels.save}
        </button>
        <button type="button" className="vf-btn vf-btn-ghost" onClick={onClose}>
          {labels.cancel}
        </button>
      </div>
    </form>
  );
}
