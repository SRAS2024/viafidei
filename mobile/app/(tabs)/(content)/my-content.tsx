import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { AnchorHeading, Button, EmptyState, JumpChips, Screen, Text } from "@/components";
import { probeHours, remindersInUse, useHours } from "@/hours/availability";
import { useLocale, useT } from "@/i18n";
import { cardKey, DownloadCard, FavoriteCard, sizeLabel } from "@/mycontent/cards";
import { PrayingCard } from "@/mycontent/PrayingCard";
import { prayingList, type PrayingItem } from "@/mycontent/praying";
import { ReminderNotices } from "@/mycontent/ReminderNotices";
import { RemovablePart } from "@/mycontent/removal";
import { nameDownloadsInReadersLanguage, useDownloads } from "@/offline/downloads";
import { reminderTitle } from "@/reminders/text";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { space } from "@/theme/tokens";

/** How many of each list My Content shows (the newest); the whole list is one tap away. */
export const SAVED_SHOWN = 5;
export const DOWNLOADS_SHOWN = 3;

/**
 * A part of the page as the website opens a major section (.vf-section-head): the title centred
 * in the serif (a heading "On this page" jumps to), a sentence under it, then its cards. When
 * a card (one of `cards`, in order) is removed, the screen reader goes to the next card, or the
 * heading when none is left (removal.tsx).
 */
function Part({
  id,
  title,
  lede,
  cards,
  children,
}: {
  id: string;
  title: string;
  lede?: string;
  cards: readonly string[];
  children: ReactNode;
}) {
  const heading = useRef<ViewRef>(null);
  return (
    <View
      testID={`my-content-${id}`}
      style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}
    >
      <View style={{ alignItems: "center", gap: space.tight, paddingBottom: space.hair }}>
        <AnchorHeading id={id} title={title} headingRef={heading} />
        {lede ? (
          <Text variant="note" tone="soft" style={{ textAlign: "center" }}>
            {lede}
          </Text>
        ) : null}
      </View>
      <RemovablePart ids={cards} heading={heading}>
        {children}
      </RemovablePart>
    </View>
  );
}

/**
 * My Content (1.2, C1): the person's own things, in the website's look (its favorites page:
 * section openings, collection cards, boxes and the red Remove).
 * 1. Praying: the prayers they pray (their reminders, the chosen Hours, the day's readings), in
 *    the order of the day, each with today's state, its reminder switch, Complete, Edit and
 *    Remove; a card opens its prayer as a session (Back + Complete at the top). Add a prayer.
 * 2. Saved: the newest favorites, then All your favorites (the whole list, with its filters).
 * 3. Downloaded: what is kept for offline, its size, Update and Remove, then All downloads.
 * Each card is one stop for the screen reader, with its buttons as actions.
 */
export default function MyContent() {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const today = useToday();
  const hoursServed = useHours((s) => s.available);
  const stored = useReminders((s) => s.items);
  const readings = useReminders((s) => s.readings);
  const favorites = useFavorites((s) => s.items);
  const downloads = useDownloads((s) => s.items);

  // The Hours appear among the choices once the website serves their texts.
  useEffect(() => {
    void probeHours();
  }, []);
  // Each download by its title in the reader's language (as on Downloads).
  const downloadCount = downloads.length;
  useEffect(() => {
    if (downloadCount) void nameDownloadsInReadersLanguage();
  }, [locale, downloadCount]);

  const praying = useMemo(
    () => prayingList(remindersInUse(stored, hoursServed), readings),
    [stored, hoursServed, readings],
  );
  const prayingIds = useMemo(() => praying.map((p) => p.id), [praying]);
  const savedShown = useMemo(() => favorites.slice(0, SAVED_SHOWN), [favorites]);
  const downloadsShown = useMemo(() => downloads.slice(0, DOWNLOADS_SHOWN), [downloads]);
  const savedIds = useMemo(() => savedShown.map(cardKey), [savedShown]);
  const downloadIds = useMemo(() => downloadsShown.map(cardKey), [downloadsShown]);
  const titleOf = (p: PrayingItem) =>
    p.reminder ? reminderTitle(p.reminder, t) : t("reminders.readings.title");
  const total = downloads.reduce((n, d) => n + d.bytes, 0);

  return (
    <Screen
      header="tab"
      title={t("tabs.myContent")}
      lede={t("myContent.lede")}
      testID="screen-my-content"
    >
      <View style={{ paddingHorizontal: space.gutter }}>
        <JumpChips
          testID="my-content-jump"
          links={[
            { id: "praying", title: t("myContent.praying") },
            { id: "saved", title: t("myContent.saved") },
            { id: "downloaded", title: t("myContent.downloaded") },
          ]}
        />
      </View>

      <Part
        id="praying"
        title={t("myContent.praying")}
        lede={t("myContent.prayingLede")}
        cards={prayingIds}
      >
        <ReminderNotices anyOn={praying.some((p) => p.notify)} />
        {praying.length ? (
          praying.map((p) => <PrayingCard key={p.id} item={p} title={titleOf(p)} today={today} />)
        ) : (
          <EmptyState text={t("myContent.prayingEmpty")} testID="praying-empty" />
        )}
        <Button
          icon="plus"
          label={t("myContent.add")}
          hint={t("myContent.addHint")}
          testID="praying-add"
          onPress={() => nav.push("/reminders/edit")}
        />
      </Part>

      <Part id="saved" title={t("myContent.saved")} cards={savedIds}>
        {favorites.length ? (
          <>
            {savedShown.map((f) => (
              <FavoriteCard key={cardKey(f)} f={f} />
            ))}
            <Button
              variant="secondary"
              iconAfter="chevronRight"
              label={t("myContent.allSaved", { count: favorites.length })}
              testID="saved-all"
              onPress={() => nav.push("/favorites")}
            />
          </>
        ) : (
          <EmptyState text={t("favorites.empty")} testID="saved-empty" />
        )}
      </Part>

      <Part id="downloaded" title={t("myContent.downloaded")} cards={downloadIds}>
        {downloads.length ? (
          <>
            <Text
              variant="meta"
              tone="faint"
              style={{ textAlign: "center" }}
              testID="downloaded-total"
            >
              {t("downloads.total", { count: downloads.length, size: sizeLabel(total, locale) })}
            </Text>
            {downloadsShown.map((d) => (
              <DownloadCard key={cardKey(d)} d={d} />
            ))}
            <Button
              variant="secondary"
              iconAfter="chevronRight"
              label={t("myContent.allDownloads", { count: downloads.length })}
              testID="downloaded-all"
              onPress={() => nav.push("/downloads")}
            />
          </>
        ) : (
          <EmptyState text={t("downloads.empty")} testID="downloaded-empty" />
        )}
      </Part>
      <View style={{ height: space.section }} />
    </Screen>
  );
}
