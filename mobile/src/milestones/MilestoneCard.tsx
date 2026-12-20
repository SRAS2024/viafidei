import { View } from "react-native";

import { useWhileSignedIn } from "@/account/useMember";
import type { MilestoneFailure } from "@/api/milestones";
import { askFirst, Button, FailureNotice } from "@/components";
import { useT } from "@/i18n";
import { CardFoot, DangerLink, EntryCard, type CardAction } from "@/mycontent/EntryCard";
import { useRemovableCard } from "@/mycontent/removal";
import { useOfflineNow } from "@/offline/network";
import { useNav } from "@/routes/nav";
import { useMilestones } from "@/store/milestones";
import { useNotKept } from "@/store/phone";
import { space } from "@/theme/tokens";
import type { Why } from "@/waiting/model";
import { toldReason } from "@/waiting/words";
import { milestoneName } from "./model";
import type { MilestoneHere } from "./unsent";
import type { Recording } from "./useMilestoneWrites";
import { removeFailure, whyNotThere } from "./words";

/**
 * A recorded milestone, as the app's other cards: its name, what the member wrote about it, and
 * Remove, which asks first in the website's words. For one that came from a finished goal the
 * question says that the goal stays completed. One that is not in the account yet says so, and why
 * stands under the card. A personal one can be changed (Edit) as long as it is not there, or has
 * words from that form which were not saved.
 */
export function MilestoneCard({
  milestone,
  why,
  sending,
  onAgain,
  removing,
  failure,
  onRemove,
}: {
  milestone: MilestoneHere;
  /** Why it is not in the account, where that is said here (a preset's is under its row). */
  why: Why | null;
  /** It is being sent again. */
  sending: boolean;
  onAgain: Recording["again"];
  removing: boolean;
  /** Why it was not removed. */
  failure: MilestoneFailure | undefined;
  /** Once it is removed, `removed` moves the cursor on and says so (src/mycontent/removal.tsx). */
  onRemove: (milestone: MilestoneHere, removed: (said: string) => void) => void;
}) {
  const t = useT();
  const nav = useNav();
  const { ref, removed } = useRemovableCard(milestone.slug);
  const unkept = useNotKept(useMilestones);
  // Its words follow the network, drawn (round 4, round 2: src/waiting/words.ts asNetworkIs).
  const offline = useOfflineNow();
  const { waits, tier, slug } = milestone;
  const unsaved = useWhileSignedIn(useMilestones((s) => slug in s.drafts));
  const name = milestoneName(milestone, t);
  const testID = `milestone-${milestone.id}`;
  const go = () => onRemove(milestone, removed);
  const ask = () => {
    const question = t("site:profile.milestones.deleteBody", { name });
    askFirst(t, {
      title: t("site:profile.milestones.deleteTitle"),
      body: milestone.goalId ? `${question}\n\n${t("milestones.goalStays")}` : question,
      yes: remove.label,
      onYes: go,
    });
  };
  const remove: CardAction = {
    name: "remove",
    label: t("site:profile.milestones.delete"),
    onPress: ask,
  };
  const edit: CardAction | null =
    (waits || unsaved) && tier === "personal"
      ? {
          name: "edit",
          label: t("site:common.edit"),
          onPress: () => nav.navigate(`/profile/milestones/new?slug=${encodeURIComponent(slug)}`),
        }
      : null;
  return (
    <View style={{ paddingHorizontal: space.gutter, gap: space.tight }}>
      <EntryCard
        testID={testID}
        focusRef={ref}
        title={name}
        lines={[milestone.description]}
        status={
          removing
            ? { text: t("milestones.removing") }
            : waits
              ? { text: t("waits.new") }
              : undefined
        }
        actions={removing ? undefined : edit ? [edit, remove] : [remove]}
        foot={
          removing ? undefined : (
            <CardFoot
              end={
                <DangerLink
                  label={remove.label}
                  spokenLabel={t("milestones.removeNamed", { name })}
                  testID={`${testID}-remove`}
                  onPress={ask}
                />
              }
            >
              {edit ? (
                <Button
                  variant="secondary"
                  label={edit.label}
                  spokenLabel={t("milestones.editNamed", { name })}
                  testID={`${testID}-edit`}
                  onPress={edit.onPress}
                />
              ) : null}
            </CardFoot>
          )
        }
      />
      {failure ? (
        <FailureNotice
          testID={testID}
          failure={failure}
          text={t(removeFailure(failure, offline))}
          busy={removing}
          again={go}
        />
      ) : why ? (
        <FailureNotice
          testID={testID}
          failure={why}
          text={t(whyNotThere(tier, toldReason(why, unkept), offline))}
          busy={sending}
          again={() => onAgain(milestone, ref)}
        />
      ) : null}
    </View>
  );
}
