import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";

import { Button } from "@/components";
import { SESSION_ID } from "@/inbox/completions";
import { CARD_PARAM, OPENED_PARAM } from "@/inbox/open";
import { useT } from "@/i18n";
import { FavoriteCard } from "@/mycontent/cards";
import { PrayingCard } from "@/mycontent/PrayingCard";
import type { PrayingItem } from "@/mycontent/praying";
import { ReminderNotices } from "@/mycontent/ReminderNotices";
import { prayersAndDevotions, type PrayersEntry } from "@/mycontent/saved";
import { SavedPage, usePrayingList } from "@/mycontent/SavedParts";
import { reminderTitle } from "@/reminders/text";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useFavorites } from "@/store/favorites";

/**
 * Saved › Prayers & Devotions (1.3, T1): what the member prays and has saved to pray, one card
 * per item. First the prayers they pray (1.2's Praying: their reminders, the chosen Hours, the
 * day's readings), in the order of the day, each with its schedule, today's state, its reminder's
 * switch, Complete, Edit and Remove; then the prayers, devotions, novenas, guides and practices
 * they saved, newest first. Add a prayer at the foot (under the words when there is none).
 * 1.5 round 5 (lane bell): opened from the bell for a moment of prayer (`?card=<reminderId>`,
 * src/inbox/open.ts), the screen reader is put on that reminder's card as the page opens.
 */
export default function PrayersAndDevotions() {
  const t = useT();
  const nav = useNav();
  const today = useToday();
  const params = useLocalSearchParams<{ [CARD_PARAM]?: string; [OPENED_PARAM]?: string }>();
  const asked = params[CARD_PARAM];
  const opened = params[OPENED_PARAM];
  const card =
    typeof asked === "string" && SESSION_ID.test(asked)
      ? { id: asked, asked: typeof opened === "string" ? opened.slice(0, 20) : undefined }
      : undefined;
  const praying = usePrayingList();
  const favorites = useFavorites((s) => s.items);
  const entries = useMemo(() => prayersAndDevotions(praying, favorites), [praying, favorites]);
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
    <SavedPage
      title={t("saved.prayers")}
      lede={entries.length ? t("myContent.prayingLede") : undefined}
      testID="screen-saved-prayers"
      items={entries}
      idOf={idOf}
      card={(e) =>
        e.kind === "praying" ? (
          <PrayingCard item={e.item} title={titleOf(e.item)} today={today} favorite={e.favorite} />
        ) : (
          <FavoriteCard f={e.favorite} />
        )
      }
      empty={{ text: t("saved.empty.prayers"), testID: "prayers-empty", action: add }}
      above={<ReminderNotices anyOn={praying.some((p) => p.notify)} />}
      below={add}
      landOn={card}
    />
  );
}

const idOf = (e: PrayersEntry) => e.id;
