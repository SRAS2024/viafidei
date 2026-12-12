import { askFirst } from "@/components";
import type { Translate } from "@/i18n";
import type { GoalHere } from "./model";

/** Mark complete's question, and Already Completed's: what finishing a goal does, once for all. */
export function confirmComplete(t: Translate, title: string, onYes: () => void): void {
  askFirst(t, {
    title: t("goals.completeTitle", { title }),
    body: t("goals.completeBody"),
    yes: t("site:profile.goals.complete"),
    onYes,
    plain: true,
  });
}

/**
 * Delete's question, with what stays: the entries written for the goal, and the milestone that a
 * finished one has in the account.
 */
export function confirmDelete(
  t: Translate,
  goal: Pick<GoalHere, "title" | "status" | "waits">,
  hasEntries: boolean,
  onYes: () => void,
): void {
  const milestone = goal.status === "completed" && goal.waits?.is !== "new";
  const body = [
    t("site:profile.goals.deleteBody", { name: goal.title }),
    hasEntries ? t("goals.deleteKeepsJournals") : null,
    milestone ? t("goals.deleteKeepsMilestone") : null,
  ];
  askFirst(t, {
    title: t("site:profile.goals.deleteTitle"),
    body: body.filter(Boolean).join("\n\n"),
    yes: t("site:common.delete"),
    onYes,
  });
}
