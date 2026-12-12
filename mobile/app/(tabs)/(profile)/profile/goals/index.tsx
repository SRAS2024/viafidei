import { Screen } from "@/components";
import { useT } from "@/i18n";

/** Profile › Goals (1.4, design D5): the page's heading and the Back arrow; the goals lane fills it. */
export default function GoalsScreen() {
  const t = useT();
  return <Screen header="stack" title={t("site:profile.section.goals")} testID="screen-goals" />;
}
