import { Screen } from "@/components";
import { useT } from "@/i18n";

/** Profile › Milestones (1.4, design D5): its heading and the Back arrow; the milestones lane fills it. */
export default function MilestonesScreen() {
  const t = useT();
  return (
    <Screen header="stack" title={t("site:profile.tab.milestones")} testID="screen-milestones" />
  );
}
