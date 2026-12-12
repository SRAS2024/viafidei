import { Screen } from "@/components";
import { useT } from "@/i18n";

/** Milestones › Add personal milestone (1.4, design D5): its heading and the Back arrow; the milestones lane fills it. */
export default function NewMilestoneScreen() {
  const t = useT();
  return (
    <Screen
      header="stack"
      title={t("site:profile.milestones.addCustom")}
      testID="screen-milestone-new"
    />
  );
}
