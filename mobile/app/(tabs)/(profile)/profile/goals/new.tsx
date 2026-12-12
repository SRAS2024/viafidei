import { Screen } from "@/components";
import { useT } from "@/i18n";

/** Goals › New goal (1.4, design D5): the page's heading and the Back arrow; the goals lane fills it. */
export default function NewGoalScreen() {
  const t = useT();
  return <Screen header="stack" title={t("site:profile.goals.new")} testID="screen-goal-new" />;
}
