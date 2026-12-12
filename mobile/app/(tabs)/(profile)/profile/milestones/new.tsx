import { Screen } from "@/components";
import { useT } from "@/i18n";
import { MilestoneForm } from "@/milestones/MilestoneForm";

/** Profile › Milestones › Add personal milestone: its title and description (1.4, design D5). */
export default function NewMilestonePage() {
  const t = useT();
  return (
    <Screen
      header="stack"
      title={t("site:profile.milestones.addCustom")}
      testID="screen-milestone-new"
    >
      <MilestoneForm />
    </Screen>
  );
}
