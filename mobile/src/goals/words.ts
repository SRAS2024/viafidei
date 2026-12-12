import type { GoalFailure } from "@/api/goals";
import { pluralCategory, type MessageKey, type Translate } from "@/i18n";
import { formatDate } from "@/screens/time";
import { completedDay, isOverdue, stepsDone, type Goal } from "./model";

/** A goal's day as it is written everywhere ("December 24, 2026"). */
export function dayWords(t: Translate, date: string): string {
  return formatDate(date, t.locale, { month: "long", day: "numeric", year: "numeric" });
}

/** A sentence that counts, in the reader's own plural. */
export function counted(
  t: Translate,
  base: "goals.stepsDone" | "goals.countCurrent" | "goals.countCompleted",
  count: number,
  vars: Record<string, number> = {},
): string {
  return t(`${base}.${pluralCategory(t.locale, count)}`, { ...vars, count });
}

/** Pure and tested: the day a goal was completed, or the day it is due (or was: overdue). */
export function whenLine(t: Translate, goal: Goal, today?: string): string | null {
  if (goal.status === "completed") {
    const day = completedDay(goal);
    return day ? t("goals.completedOn", { date: dayWords(t, day) }) : null;
  }
  if (!goal.dueDate) return null;
  return t(isOverdue(goal, today) ? "goals.overdue" : "site:profile.goals.due", {
    date: dayWords(t, goal.dueDate),
  });
}

/** Pure and tested: "2 of 9 steps done"; null for a goal without steps. */
export function stepsLine(t: Translate, goal: Pick<Goal, "checklist">): string | null {
  const count = goal.checklist.length;
  return count ? counted(t, "goals.stepsDone", count, { done: stepsDone(goal) }) : null;
}

/** Pure and tested: why something asked on a goal's page was not done. */
export function actionFailure(failure: GoalFailure): MessageKey {
  switch (failure) {
    case "offline":
      return "account.offline";
    case "unavailable":
      return "goals.unavailable";
    case "missing":
      return "goals.gone";
    case "completed":
      return "goals.failed.completed";
    case "rate_limited":
      return "goals.failed.rateLimited";
    case "agreement":
      return "goals.failed.agreement";
    default:
      return "error.generic";
  }
}

/** Pure and tested: why a form is not saved yet; the website's own words where it has them. */
export function saveFailure(failure: GoalFailure): MessageKey {
  switch (failure) {
    case "offline":
      return "site:profile.journal.saveFailed";
    case "rate_limited":
      return "site:profile.journal.rateLimited";
    case "agreement":
      return "agreement.notSaved";
    case "unavailable":
    case "missing":
    case "completed":
      return actionFailure(failure);
    default:
      return "site:profile.journal.serverFailed";
  }
}
