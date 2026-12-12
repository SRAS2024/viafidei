import { askFirst } from "@/components";
import type { Translate } from "@/i18n";
import type { Goal } from "./model";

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

/** Delete's question, with what stays: the entries written for the goal, a finished one's milestone. */
export function confirmDelete(
  t: Translate,
  goal: Pick<Goal, "title" | "status">,
  hasEntries: boolean,
  onYes: () => void,
): void {
  const body = [
    t("site:profile.goals.deleteBody", { name: goal.title }),
    hasEntries ? t("goals.deleteKeepsJournals") : null,
    goal.status === "completed" ? t("goals.deleteKeepsMilestone") : null,
  ];
  askFirst(t, {
    title: t("site:profile.goals.deleteTitle"),
    body: body.filter(Boolean).join("\n\n"),
    yes: t("site:common.delete"),
    onYes,
  });
}
