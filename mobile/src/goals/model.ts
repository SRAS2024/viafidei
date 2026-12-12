/**
 * Goals (1.4, design D5): what the app shares with the website's goals. A goal has a title, a
 * description, a due date and a checklist of steps; it is in progress, archived, or completed
 * (then it is a record: it can be read and deleted, not changed).
 */
import { storableJournalText, validJournalDate } from "@/journal/model";
import { todayHere } from "@/reminders/useToday";
import { isText } from "@/store/stored";
import { needsMember, type Waits } from "@/waiting/model";

/** The website's limits (the server refuses more). */
export const GOAL_TITLE_MAX = 200;
export const GOAL_DESCRIPTION_MAX = 4000;
export const GOAL_STEP_MAX = 200;

/** `waits`: the step is on this phone only, so far. */
export type GoalStep = { id: string; label: string; isCompleted: boolean; waits?: Waits };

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

/** A goal as this phone shows it: as the account has it, with what waits here put over it. */
export type GoalHere = Goal & { waits?: Waits };

/**
 * Pure and tested: how a goal stands with all that was written of it here, its words first, then
 * its new steps; undefined when the account has it all.
 */
export function waitsOf({ waits, checklist }: GoalHere): Waits | undefined {
  if (waits) return waits;
  const steps = checklist.flatMap((s) => s.waits ?? []);
  if (!steps.length) return undefined;
  const first = steps.find((s) => needsMember(s.why)) ?? steps.find((s) => s.why) ?? steps[0]!;
  return { is: "change", why: first.why };
}

/** Pure and tested: a finished goal is a record, once the account has it. */
export const canChange = (goal: GoalHere): boolean =>
  goal.status !== "completed" || goal.waits?.is === "new";

/** What is written of a goal, as the server keeps it. */
export type GoalWords = Pick<Goal, "title" | "description" | "dueDate">;

/** A goal's words, and a goal with other words (src/waiting/send.ts). */
export const GOAL_WORDS = {
  of: ({ title, description, dueDate }: GoalWords): GoalWords => ({ title, description, dueDate }),
  on: (goal: Goal, words: GoalWords): Goal => ({ ...goal, ...GOAL_WORDS.of(words) }),
};

/** The two lists of the Goals page: in progress (with the archived ones), and completed. */
export type GoalList = "current" | "completed";

/** What the member writes: an empty description means there is none. */
export type GoalFields = { title: string; description: string; dueDate: string | null };

/** A new goal's form as it opens. */
export const NO_FIELDS: GoalFields = { title: "", description: "", dueDate: null };

/** A step ticked or unticked here that the server does not have yet. */
export type GoalTick = { goalId: string; stepId: string; isCompleted: boolean };

/**
 * Pure and tested: a goal from an answer or from the phone's storage, or null when it is not
 * one. A step or a date that cannot be read is left out; the goal stays.
 */
export function goalFrom(x: unknown): Goal | null {
  if (!x || typeof x !== "object") return null;
  const g = x as Record<string, unknown>;
  if (!isText(g.id) || !g.id || !isText(g.title)) return null;
  const steps = Array.isArray(g.checklist) ? (g.checklist as unknown[]) : [];
  return {
    id: g.id,
    title: g.title,
    description: isText(g.description) && g.description ? g.description : null,
    status: g.status === "completed" || g.status === "archived" ? g.status : "active",
    dueDate: validJournalDate(g.dueDate) ? g.dueDate : null,
    completedAt: isText(g.completedAt) ? g.completedAt : null,
    checklist: steps.flatMap((s): GoalStep[] => {
      const step = (s ?? {}) as Record<string, unknown>;
      if (!isText(step.id) || !isText(step.label)) return [];
      return [{ id: step.id, label: step.label, isCompleted: step.isCompleted === true }];
    }),
    createdAt: isText(g.createdAt) ? g.createdAt : "",
    updatedAt: isText(g.updatedAt) ? g.updatedAt : "",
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
export function storableFields(fields: GoalFields): GoalWords {
  return {
    title: storableGoalText(fields.title),
    description: storableGoalText(fields.description) || null,
    dueDate: fields.dueDate,
  };
}

/** The goal's own words, as the form starts with them. */
export function fieldsOf(goal: GoalWords): GoalFields {
  return { title: goal.title, description: goal.description ?? "", dueDate: goal.dueDate };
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
