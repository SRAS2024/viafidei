import { Alert, View } from "react-native";

import type { MilestoneFailure } from "@/api/milestones";
import { Notice } from "@/components/Notice";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { CardFoot, DangerLink, EntryCard } from "@/mycontent/EntryCard";
import { useRemovableCard } from "@/mycontent/removal";
import { space } from "@/theme/tokens";
import { milestoneName, type Milestone } from "./model";
import { failureKey } from "./words";

/**
 * A recorded milestone, as the app's other cards: its name, what the member wrote about it, and
 * Remove, which asks first in the website's words. For one that came from a finished goal the
 * question says that the goal stays completed.
 */
export function MilestoneCard({
  milestone,
  removing,
  failure,
  onRemove,
}: {
  milestone: Milestone;
  removing: boolean;
  failure: MilestoneFailure | undefined;
  /** Once it is removed, `removed` moves the cursor on and says so (src/mycontent/removal.tsx). */
  onRemove: (milestone: Milestone, removed: (said: string) => void) => void;
}) {
  const t = useT();
  const { ref, removed } = useRemovableCard(milestone.id);
  const name = milestoneName(milestone, t);
  const remove = t("site:profile.milestones.delete");
  const testID = `milestone-${milestone.id}`;
  const ask = () => {
    haptics.warning();
    const question = t("site:profile.milestones.deleteBody", { name });
    Alert.alert(
      t("site:profile.milestones.deleteTitle"),
      milestone.goalId ? `${question}\n\n${t("milestones.goalStays")}` : question,
      [
        { text: t("site:common.cancel"), style: "cancel" },
        { text: remove, style: "destructive", onPress: () => onRemove(milestone, removed) },
      ],
      { cancelable: true },
    );
  };
  return (
    <View style={{ paddingHorizontal: space.gutter, gap: space.tight }}>
      <EntryCard
        testID={testID}
        focusRef={ref}
        title={name}
        lines={[milestone.description]}
        status={removing ? { text: t("milestones.removing") } : undefined}
        actions={removing ? undefined : [{ name: "remove", label: remove, onPress: ask }]}
        foot={
          removing ? undefined : (
            <CardFoot
              end={
                <DangerLink
                  label={remove}
                  spokenLabel={t("milestones.removeNamed", { name })}
                  testID={`${testID}-remove`}
                  onPress={ask}
                />
              }
            />
          )
        }
      />
      {failure ? (
        <Notice testID={`${testID}-failure`} tone="error" text={t(failureKey("remove", failure))} />
      ) : null}
    </View>
  );
}
