import { useMemo, useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Button, Screen } from "@/components";
import { useT } from "@/i18n";
import { FavoriteCard } from "@/mycontent/cards";
import { PrayingCard } from "@/mycontent/PrayingCard";
import type { PrayingItem } from "@/mycontent/praying";
import { ReminderNotices } from "@/mycontent/ReminderNotices";
import { RemovablePart } from "@/mycontent/removal";
import { prayersAndDevotions } from "@/mycontent/saved";
import { CenteredEmpty, usePrayingList } from "@/mycontent/SavedParts";
import { reminderTitle } from "@/reminders/text";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useFavorites } from "@/store/favorites";
import { space } from "@/theme/tokens";

/**
 * Saved › Prayers & Devotions (1.3, T1): what the member prays and has saved to pray, one card
 * per item. First the prayers they pray (1.2's Praying: their reminders, the chosen Hours, the
 * day's readings), in the order of the day, each with its schedule, today's state, its reminder's
 * switch, Complete, Edit and Remove; then the prayers, devotions, novenas, guides and practices
 * they saved, newest first. Add a prayer at the foot (under the words when there is none).
 */
export default function PrayersAndDevotions() {
  const t = useT();
  const nav = useNav();
  const today = useToday();
  const emptyRef = useRef<ViewRef>(null);
  const praying = usePrayingList();
  const favorites = useFavorites((s) => s.items);
  const entries = useMemo(() => prayersAndDevotions(praying, favorites), [praying, favorites]);
  const ids = useMemo(() => entries.map((e) => e.id), [entries]);
  const titleOf = (p: PrayingItem) =>
    p.reminder ? reminderTitle(p.reminder, t) : t("reminders.readings.title");
  const add = (
    <Button
      icon="plus"
      label={t("myContent.add")}
      hint={t("myContent.addHint")}
      testID="praying-add"
      onPress={() => nav.push("/reminders/edit")}
    />
  );

  return (
    <Screen
      header="stack"
      title={t("saved.prayers")}
      lede={entries.length ? t("myContent.prayingLede") : undefined}
      testID="screen-saved-prayers"
    >
      <View
        style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}
      >
        <ReminderNotices anyOn={praying.some((p) => p.notify)} />
        <RemovablePart ids={ids} heading={emptyRef}>
          {entries.length ? (
            <>
              {entries.map((e) =>
                e.kind === "praying" ? (
                  <PrayingCard
                    key={e.id}
                    item={e.item}
                    title={titleOf(e.item)}
                    today={today}
                    favorite={e.favorite}
                  />
                ) : (
                  <FavoriteCard key={e.id} f={e.favorite} />
                ),
              )}
              {add}
            </>
          ) : (
            <CenteredEmpty
              text={t("saved.empty.prayers")}
              action={add}
              focusRef={emptyRef}
              testID="prayers-empty"
            />
          )}
        </RemovablePart>
      </View>
      <View style={{ height: space.section }} />
    </Screen>
  );
}
