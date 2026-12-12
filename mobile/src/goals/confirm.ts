import { Alert } from "react-native";

import { haptics } from "@/feedback/haptics";
import type { Translate } from "@/i18n";
import type { Goal } from "./model";

/** Mark complete's question, and Already Completed's: what finishing a goal does, once for all. */
export function confirmComplete(t: Translate, title: string, yes: () => void): void {
  Alert.alert(
    t("goals.completeTitle", { title }),
    t("goals.completeBody"),
    [
      { text: t("site:common.cancel"), style: "cancel" },
      { text: t("site:profile.goals.complete"), onPress: yes },
    ],
    { cancelable: true },
  );
}

/** Delete's question, with what stays: the entries written for the goal, a finished one's milestone. */
export function confirmDelete(
  t: Translate,
  goal: Pick<Goal, "title" | "status">,
  hasEntries: boolean,
  yes: () => void,
): void {
  haptics.warning();
  const body = [
    t("site:profile.goals.deleteBody", { name: goal.title }),
    hasEntries ? t("goals.deleteKeepsJournals") : null,
    goal.status === "completed" ? t("goals.deleteKeepsMilestone") : null,
  ];
  Alert.alert(
    t("site:profile.goals.deleteTitle"),
    body.filter(Boolean).join("\n\n"),
    [
      { text: t("site:common.cancel"), style: "cancel" },
      { text: t("site:common.delete"), style: "destructive", onPress: yes },
    ],
    { cancelable: true },
  );
}
