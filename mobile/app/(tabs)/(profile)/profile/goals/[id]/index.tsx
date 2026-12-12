import { Screen } from "@/components";
import { useT } from "@/i18n";

/** One goal (1.4, design D5): a heading and the Back arrow; the goals lane fills it. */
export default function GoalScreen() {
  const t = useT();
  return <Screen header="stack" title={t("site:profile.section.goals")} testID="screen-goal" />;
}
