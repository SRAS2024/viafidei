/** A goal and its steps as the goals page hands them to the browser, and the API answers. */
export type GoalStep = { id: string; label: string; sortOrder: number; isCompleted: boolean };

export type GoalView = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  /** Midnight UTC of a calendar day: the day it names is its first ten characters. */
  dueDate: string | null;
  checklist: GoalStep[];
};

/** What the goals page reads: the goals that can be changed on it, and how many are finished. */
export type ReadGoals = { goals: GoalView[]; completedCount: number };

/**
 * Whether the whole of a goal's due day has passed where the reader is, by `today`, their
 * own date ("YYYY-MM-DD"; null while it is not known). A goal put away is never overdue.
 */
export function isOverdue(
  goal: Pick<GoalView, "status" | "dueDate">,
  today: string | null,
): boolean {
  return (
    today !== null &&
    goal.status !== "ARCHIVED" &&
    goal.dueDate !== null &&
    goal.dueDate.slice(0, 10) < today
  );
}
