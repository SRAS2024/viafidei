import { counted, type MessageKey, type Translate } from "@/i18n";
import type { JournalFields } from "@/journal/model";
import { offlineNow } from "@/offline/network";
import { formatDate } from "@/screens/time";
import type { NotThere } from "@/waiting/useWaits";
import { asNetworkIs, commonReason } from "@/waiting/words";
import type { GoalProblem } from "./actions";
import {
  completedDay,
  isOverdue,
  stepsDone,
  waitsOf,
  type Goal,
  type GoalHere,
  type GoalWords,
} from "./model";

/** A goal's day as it is written everywhere ("December 24, 2026"). */
export function dayWords(t: Translate, date: string): string {
  return formatDate(date, t.locale, { month: "long", day: "numeric", year: "numeric" });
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

/**
 * Pure and tested: why something asked on a goal's page was not done. `offline`: the phone is
 * offline now (asNetworkIs).
 */
export function actionFailure(failure: GoalProblem, offline = offlineNow()): MessageKey {
  switch (failure) {
    case "offline":
      return asNetworkIs("waits.needsInternet", offline);
    case "unavailable":
      return "goals.unavailable";
    case "missing":
      return "goals.gone";
    case "completed":
      return "goals.failed.completed";
    case "changed":
      return "waits.changed.goal";
    case "unsure":
      return "waits.unsure.goal";
    case "rate_limited":
      return "error.tooManyChanges";
    case "agreement":
      return "goals.failed.agreement";
    default:
      return "error.generic";
  }
}

/** Pure and tested: why what was written of a goal is not in the account (`offline` as above). */
export function saveFailure(why: NotThere, offline = offlineNow()): MessageKey {
  switch (why) {
    case "unavailable":
      return "goals.unavailable";
    case "missing":
      return "waits.missing.goal";
    case "completed":
      return "waits.completed";
    case "changed":
      return "waits.changed.goal";
    case "unsure":
      return "waits.unsure.goal";
    case "invalid":
      return "waits.invalid";
    default:
      return commonReason(why, offline);
  }
}

/** Pure and tested: why a step that was added is not in the account. */
export function stepFailure(why: NotThere, offline = offlineNow()): MessageKey {
  return why === "invalid" ? "site:profile.goals.stepAddFailed" : saveFailure(why, offline);
}

/** What is said once what was written of a goal is saved: in the account, or here so far. */
export const savedWords = (t: Translate, goal: GoalHere, offline = offlineNow()): string =>
  t(waitsOf(goal) ? asNetworkIs("waits.saved", offline) : "goals.saved");

/**
 * Pure and tested: what was written for a goal that was finished meanwhile, as an entry of its
 * journal for the day `date`: the words that are not the goal's own, and its steps, one to a line.
 */
export function asJournal(
  t: Translate,
  goal: GoalWords,
  { title, description, dueDate }: GoalWords,
  steps: readonly string[],
  date: string,
): JournalFields {
  const due = dueDate !== goal.dueDate && dueDate;
  const parts = [
    description !== goal.description && description,
    due && t("site:profile.goals.due", { date: dayWords(t, due) }),
    steps.map((label) => `- ${label}`).join("\n"),
  ];
  return { title, body: parts.filter(Boolean).join("\n\n"), date };
}
