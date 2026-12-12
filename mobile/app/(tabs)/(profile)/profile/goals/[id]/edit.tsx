import { Screen } from "@/components";
import { useT } from "@/i18n";

/** Change a goal (1.4, design D5): the page's heading and the Back arrow; the goals lane fills it. */
export default function EditGoalScreen() {
  const t = useT();
  return <Screen header="stack" title={t("site:profile.goals.edit")} testID="screen-goal-edit" />;
}
