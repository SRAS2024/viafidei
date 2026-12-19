import { useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import { View } from "react-native";

import { Button, Screen } from "@/components";
import { useT } from "@/i18n";
import { refreshMilestones } from "@/milestones/actions";
import {
  SAVED_PAGES,
  savedCounts,
  savedJournalsCount,
  savedSacramentsCount,
} from "@/mycontent/saved";
import { SavedNavCard, usePrayingList } from "@/mycontent/SavedParts";
import { useNav } from "@/routes/nav";
import { receivedSacraments } from "@/sacraments/received";
import { useFavorites } from "@/store/favorites";
import { journalsHere, useJournals } from "@/store/journals";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { useSavedReadings } from "@/store/savedReadings";
import { space } from "@/theme/tokens";

/**
 * Saved (1.3, T1; "My Content" in 1.2): the tab's title drawn as the other tabs draw theirs,
 * then five cards, left-justified, in the owner's order, each opening its own page with a quiet
 * count: Prayers & Devotions, Saved Readings, Saints, Sacraments and Journals. Under them one
 * quiet row opens every saved thing of every kind (the favorites page, with its filters).
 * The tab keeps 1.2's path (/my-content): scheduled notifications and the inbox open it.
 */
export default function Saved() {
  const t = useT();
  const nav = useNav();
  const praying = usePrayingList();
  const favorites = useFavorites((s) => s.items);
  const readings = useSavedReadings((s) => s.items.length);
  // The sacraments received (1.5), as the account has them now.
  const here = useMilestones(milestonesHere);
  const fetched = useMilestones((s) => s.fetched);
  const sacraments = savedSacramentsCount(receivedSacraments(here).length, fetched);
  useFocusEffect(
    useCallback(() => {
      void refreshMilestones();
    }, []),
  );
  const counts = useMemo(
    () => savedCounts(praying, favorites, readings, sacraments),
    [praying, favorites, readings, sacraments],
  );
  // The journals kept on this phone (the Journals page brings their list each time it opens).
  const journals = useJournals((s) => savedJournalsCount({ ...s, entries: journalsHere(s) }));

  return (
    <Screen header="tab" title={t("tabs.saved")} testID="screen-my-content">
      <View
        testID="saved-cards"
        style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}
      >
        <SavedNavCard
          testID="saved-prayers"
          title={t("saved.prayers")}
          count={counts.prayers}
          hint={t("saved.prayersHint")}
          href={SAVED_PAGES.prayers}
        />
        <SavedNavCard
          testID="saved-readings"
          title={t("saved.readings")}
          count={counts.readings}
          hint={t("saved.readingsHint")}
          href={SAVED_PAGES.readings}
        />
        <SavedNavCard
          testID="saved-saints"
          title={t("saved.saints")}
          count={counts.saints}
          hint={t("saved.saintsHint")}
          href={SAVED_PAGES.saints}
        />
        <SavedNavCard
          testID="saved-sacraments"
          title={t("saved.sacraments")}
          count={counts.sacraments}
          hint={t("saved.sacramentsHint")}
          href={SAVED_PAGES.sacraments}
        />
        <SavedNavCard
          testID="saved-journals"
          title={t("saved.journals")}
          count={journals}
          hint={t("saved.journalsHint")}
          href={SAVED_PAGES.journals}
        />
      </View>
      <View
        style={{
          paddingHorizontal: space.gutter,
          paddingTop: space.related,
          alignItems: "flex-start",
        }}
      >
        <Button
          variant="quiet"
          iconAfter="chevronRight"
          label={t("saved.all", { count: favorites.length })}
          hint={t("saved.allHint")}
          testID="saved-all"
          onPress={() => nav.push("/favorites")}
        />
      </View>
      <View style={{ height: space.section }} />
    </Screen>
  );
}
