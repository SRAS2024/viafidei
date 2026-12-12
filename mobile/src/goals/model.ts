/**
 * Goals (1.4, design D5): what the app shares with the website's goals. A goal has a title, a
 * description, a due date and a checklist of steps; it is in progress, archived, or completed
 * (then it is a record: it can be read and deleted, not changed).
 */
import { storableJournalText, validJournalDate } from "@/journal/model";
import { todayHere } from "@/reminders/useToday";

/** The website's limits (the server refuses more). */
export const GOAL_TITLE_MAX = 200;
export const GOAL_DESCRIPTION_MAX = 4000;
export const GOAL_STEP_MAX = 200;

export type GoalStep = { id: string; label: string; isCompleted: boolean };

/** One goal as the server keeps it (docs/api-v1.md §7.11). */
export type Goal = {
  id: string;
  title: string;
  description: string | null;
  status: "active" | "archived" | "completed";
  /** A calendar day, "YYYY-MM-DD": the same day in every time zone. */
  dueDate: string | null;
  completedAt: string | null;
  checklist: GoalStep[];
  createdAt: string;
  updatedAt: string;
};

/** The two lists of the Goals page: in progress (with the archived ones), and completed. */
export type GoalList = "current" | "completed";

/** What the member writes: an empty description means there is none. */
export type GoalFields = { title: string; description: string; dueDate: string | null };

/** A new goal's form as it opens. */
export const NO_FIELDS: GoalFields = { title: "", description: "", dueDate: null };

/** A step ticked or unticked here that the server does not have yet. */
export type GoalTick = { goalId: string; stepId: string; isCompleted: boolean };

const str = (v: unknown): v is string => typeof v === "string";

/**
 * Pure and tested: a goal from an answer or from the phone's storage, or null when it is not
 * one. A step or a date that cannot be read is left out; the goal stays.
 */
export function goalFrom(x: unknown): Goal | null {
  if (!x || typeof x !== "object") return null;
  const g = x as Record<string, unknown>;
  if (!str(g.id) || !g.id || !str(g.title)) return null;
  const steps = Array.isArray(g.checklist) ? (g.checklist as unknown[]) : [];
  return {
    id: g.id,
    title: g.title,
    description: str(g.description) && g.description ? g.description : null,
    status: g.status === "completed" || g.status === "archived" ? g.status : "active",
    dueDate: validJournalDate(g.dueDate) ? g.dueDate : null,
    completedAt: str(g.completedAt) ? g.completedAt : null,
    checklist: steps.flatMap((s): GoalStep[] => {
      const step = (s ?? {}) as Record<string, unknown>;
      if (!str(step.id) || !str(step.label)) return [];
      return [{ id: step.id, label: step.label, isCompleted: step.isCompleted === true }];
    }),
    createdAt: str(g.createdAt) ? g.createdAt : "",
    updatedAt: str(g.updatedAt) ? g.updatedAt : "",
  };
}

/**
 * Pure and tested: a goal in progress is overdue once its whole due day has passed where the
 * member is (a goal due today is not).
 */
export function isOverdue(
  goal: Pick<Goal, "status" | "dueDate">,
  today: string = todayHere(),
): boolean {
  return goal.status === "active" && goal.dueDate !== null && goal.dueDate < today;
}

/** Pure and tested: the day a goal was completed, where the member is; null when not known. */
export function completedDay(goal: Pick<Goal, "completedAt">): string | null {
  const at = goal.completedAt ? new Date(goal.completedAt) : null;
  return at && !Number.isNaN(at.getTime()) ? todayHere(at) : null;
}

export function stepsDone(goal: Pick<Goal, "checklist">): number {
  return goal.checklist.filter((s) => s.isCompleted).length;
}

/** Pure and tested: the goal with the ticks made here that the server does not have yet. */
export function withTicks(goal: Goal, ticks: readonly GoalTick[]): Goal {
  const mine = ticks.filter((k) => k.goalId === goal.id);
  if (!mine.length) return goal;
  return {
    ...goal,
    checklist: goal.checklist.map((s) => {
      const tick = mine.find((k) => k.stepId === s.id);
      return tick ? { ...s, isCompleted: tick.isCompleted } : s;
    }),
  };
}

/** Pure and tested: text as the server keeps it (the journal's cleaning, without outer spaces). */
export function storableGoalText(value: string): string {
  return storableJournalText(value).trim();
}

/** What is written, as the server keeps it. */
export function storableFields(
  fields: GoalFields,
): Pick<Goal, "title" | "description" | "dueDate"> {
  return {
    title: storableGoalText(fields.title),
    description: storableGoalText(fields.description) || null,
    dueDate: fields.dueDate,
  };
}

/** The goal's own words, as the form starts with them. */
export function fieldsOf(goal: Goal): GoalFields {
  return { title: goal.title, description: goal.description ?? "", dueDate: goal.dueDate };
}

/**
 * Pure and tested: what `fields` change in `goal` (what a save sends: nothing else, so a change
 * made elsewhere to the rest stays), or null when they say what the goal already says.
 */
export function changedFields(
  goal: Pick<Goal, "title" | "description" | "dueDate">,
  fields: GoalFields,
): Partial<Pick<Goal, "title" | "description" | "dueDate">> | null {
  const now = storableFields(fields);
  const changed = {
    ...(now.title !== goal.title ? { title: now.title } : {}),
    ...(now.description !== goal.description ? { description: now.description } : {}),
    ...(now.dueDate !== goal.dueDate ? { dueDate: now.dueDate } : {}),
  };
  return Object.keys(changed).length ? changed : null;
}

/**
 * Pure and tested: what a form keeps while it is not saved: only what differs from the words it
 * opened with, as it is typed, so the rest follows the goal.
 */
export function draftFields(opened: GoalFields, fields: GoalFields): Partial<GoalFields> {
  return {
    ...(fields.title !== opened.title ? { title: fields.title } : {}),
    ...(fields.description !== opened.description ? { description: fields.description } : {}),
    ...(fields.dueDate !== opened.dueDate ? { dueDate: fields.dueDate } : {}),
  };
}

/** What stops a save: a title is required, and both texts have their limits. */
export type GoalProblems = { title: "required" | "tooLong" | null; description: "tooLong" | null };

/** Pure and tested. */
export function goalProblems(fields: Pick<GoalFields, "title" | "description">): GoalProblems {
  const title = storableGoalText(fields.title);
  return {
    title: !title ? "required" : title.length > GOAL_TITLE_MAX ? "tooLong" : null,
    description:
      storableGoalText(fields.description).length > GOAL_DESCRIPTION_MAX ? "tooLong" : null,
  };
}
