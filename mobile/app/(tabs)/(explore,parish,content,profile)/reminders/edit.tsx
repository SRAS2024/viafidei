import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing, type ViewRef } from "@/a11y";
import {
  Button,
  ButtonRow,
  ChipGroup,
  FieldLabel,
  formatTime,
  FormPanel,
  Labelled,
  ListRow,
  Notice,
  Screen,
  SegmentedControl,
  Text,
  TimeStepper,
  Toggle,
  useAnchors,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useHours } from "@/hours/availability";
import { stopPrayingSession } from "@/inbox/session";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { contentLang } from "@/i18n/content";
import { DangerLink } from "@/mycontent/EntryCard";
import { kindWords, lineRepeatsTitle } from "@/mycontent/kinds";
import { anotherPrays } from "@/mycontent/PrayingCard";
import { favoriteKeyOf } from "@/mycontent/saved";
import { useShownTitles } from "@/mycontent/titles";
import { downloadItem } from "@/offline/downloads";
import {
  addDays,
  CHAPLET_GUIDE,
  HOURS,
  isDailyItemType,
  novenaEnd,
  prayedItemType,
  READINGS_HOUR,
  ROSARY_GUIDE,
  weekdayOf,
  withoutEnd,
  type HourKey,
  type Reminder,
  type ReminderKind,
  type Weekday,
} from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { askToRemind } from "@/reminders/ask";
import { refreshReadingsWeek } from "@/reminders/readings";
import { reminderTitle, weekdayName } from "@/reminders/text";
import { useNav } from "@/routes/nav";
import { useClosing } from "@/routes/whenShown";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
const WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** What can be added to Praying: a reminder's kinds, and the day's readings. */
type Choice = ReminderKind | "readings";

/** A reminder's prayer as the saved item it is (its page's type), to be named (1.5 round 5). */
function shownPrayer(p: NonNullable<Reminder["prayer"]>) {
  return { type: prayedItemType(p.type), slug: p.slug, title: p.title };
}

/** The next date (from today) that falls on `weekday`, as the every-two-weeks anchor. */
export function nextOn(weekday: Weekday, from = todayHere()): string {
  return addDays(from, (weekday - weekdayOf(from) + 7) % 7);
}

/** A list's drawn name over its rows (the group carries it too: see FieldLabel). */
function GroupLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: space.wide,
        paddingBottom: space.tight,
        borderBottomWidth: 1,
        borderBottomColor: colors.ruleStrong,
      }}
    >
      <FieldLabel hidden="group">{children}</FieldLabel>
    </View>
  );
}

/**
 * Why Save added nothing: no prayer is chosen. Save stands far under the list that waits for
 * one, so the page goes to these words, and the screen reader with it, at every press; drawn out
 * of sight above, they left whoever sees the page with a button that did nothing.
 */
function NotChosen({ asked }: { asked: number }) {
  const t = useT();
  const anchors = useAnchors();
  const ref = useRef<ViewRef | null>(null);
  useEffect(() => anchors.register("reminder-unchosen", ref), [anchors]);
  useEffect(() => void anchors.jumpTo("reminder-unchosen"), [anchors, asked]);
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityLabel={t("reminders.notChosen")}
      testID="reminder-unchosen"
      style={{ paddingHorizontal: space.gutter, paddingVertical: space.close }}
    >
      <Notice tone="error" text={t("reminders.notChosen")} />
    </View>
  );
}

/**
 * Add a prayer to My Content's Praying, or change one (1.2; the 1.1 reminder editor, in the
 * website's form look): what to pray (a prayer, the Rosary, the Divine Mercy Chaplet, an Hour of
 * the Liturgy of the Hours once the website serves them, the day's readings, or a moment of
 * prayer), how often (daily, weekly, every two weeks on a chosen day), when, and whether to be
 * reminded (off, the prayer stays in Praying without a notification). A prayer is also made a
 * favorite and downloaded for offline use, as in 1.1. A prayer's page can open this with
 * `?type=prayer&slug=…&title=…` already chosen (a novena's or a devotion's with its own type).
 */
export default function EditReminderScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useNav();
  const params = useLocalSearchParams<{
    id?: string;
    type?: string;
    slug?: string;
    title?: string;
  }>();
  const existing = useReminders((s) => s.items.find((r) => r.id === params.id));
  const stored = useReminders((s) => s.items);
  const readingsOn = useReminders((s) => s.readings.enabled);
  const save = useReminders((s) => s.save);
  const setReadings = useReminders((s) => s.setReadings);
  const hoursServed = useHours((s) => s.available);
  const ensureFavorite = useFavorites((s) => s.ensure);
  const favorites = useFavorites((s) => s.items);
  // The favorites that may be prayed each day: prayers, novenas, devotions, guides and spiritual
  // practices (the Rosary's and the Chaplet's guides are offered as the Rosary and the Chaplet).
  const favoritePrayers = useMemo(
    () =>
      favorites.filter(
        (f) =>
          isDailyItemType(f.type) &&
          !(f.type === "guide" && (f.slug === ROSARY_GUIDE || f.slug === CHAPLET_GUIDE)),
      ),
    [favorites],
  );
  const preset =
    isDailyItemType(params.type) && params.slug && SLUG.test(params.slug)
      ? {
          type: params.type,
          slug: params.slug,
          title: (params.title ?? params.slug).slice(0, 200),
        }
      : undefined;
  const [r, setR] = useState<Reminder>(
    () =>
      existing ?? {
        id: `rem-${Date.now().toString(36)}`,
        kind: preset ? "prayer" : "general",
        enabled: true,
        hour: 8,
        minute: 0,
        repeat: { kind: "daily" },
        prayer: preset,
      },
  );
  // 1.5 round 5 (lane bell): saved prayers named in the language the app is read in now.
  const existingPrayer = existing?.prayer;
  const named = useShownTitles(
    useMemo(
      () => [...favoritePrayers, ...(existingPrayer ? [shownPrayer(existingPrayer)] : [])],
      [favoritePrayers, existingPrayer],
    ),
  );
  /** A reminder's name, its prayer's as its page has it now. */
  const titleOf = (x: Reminder) =>
    x.kind === "prayer" && x.prayer ? named(shownPrayer(x.prayer)).title : reminderTitle(x, t);
  const [choice, setChoice] = useState<Choice>(
    () => existing?.kind ?? (preset ? "prayer" : "general"),
  );
  // A 1.1 reminder switched off (enabled: false) is in Praying with its notification off.
  const [notify, setNotify] = useState(() =>
    existing ? existing.enabled && existing.notify !== false : true,
  );
  /** How often Save was pressed with no prayer chosen: the list that waits for one says so. */
  const [unchosen, setUnchosen] = useState(0);
  /** Save or Remove has been pressed and is being answered: a second press closes nothing more. */
  const busy = useRef(false);
  const { close } = useClosing();
  const isHour = choice === "hour";
  const isReadings = choice === "readings";
  const weekday: Weekday = r.repeat.kind === "daily" ? weekdayOf(todayHere()) : r.repeat.weekday;

  // What may be added: the Hours once the website serves them (and not one already prayed),
  // the readings while they are not in Praying yet.
  const hoursFree = HOURS.filter((h) => !stored.some((x) => x.id === `hour-${h.key}` && x.enabled));

  const choose = (c: Choice) => {
    setChoice(c);
    setUnchosen(0);
    if (c === "readings") return;
    if (c === "hour") {
      // An Hour at its customary time, daily (the Hours are prayed every day): one of those that
      // are offered. One already prayed keeps its own time.
      const wanted: HourKey = r.hourKey ?? "morning";
      const h = hoursFree.find((x) => x.key === wanted) ?? hoursFree[0]!;
      setR({
        ...withoutEnd(r),
        kind: "hour",
        hourKey: h.key,
        hour: h.hour,
        minute: h.minute,
        repeat: { kind: "daily" },
      });
      return;
    }
    // Only a novena has nine days: anything else prayed here never ends.
    setR(c === "prayer" ? { ...r, kind: c } : { ...withoutEnd(r), kind: c });
  };

  const onSave = async () => {
    if (busy.current) return;
    if (choice === "prayer" && !r.prayer) {
      setUnchosen((times) => times + 1);
      haptics.error();
      return;
    }
    busy.current = true;
    if (notify && !(await askToRemind(t))) {
      busy.current = false;
      return;
    }
    if (isReadings) {
      setReadings({ enabled: true, notify: notify ? undefined : false });
      void refreshReadingsWeek(true).then((res) => {
        if (res === "unavailable") announce(t("reminders.readings.unavailable"));
      });
      close(() => router.back());
      announceAfterClosing(t("saved.said.added", { title: t("reminders.readings.title") }));
      return;
    }
    // A novena newly chosen here is prayed for its nine days, today the first (as Pray this
    // novena on its page); one already being prayed keeps its days.
    const novena = r.kind === "prayer" && r.prayer && prayedItemType(r.prayer.type) === "novena";
    const sameNovena =
      novena &&
      existing?.kind === "prayer" &&
      existing.prayer?.slug === r.prayer?.slug &&
      prayedItemType(existing.prayer?.type) === "novena";
    const ends: Reminder = !novena
      ? withoutEnd(r)
      : r.until === undefined && !sameNovena
        ? { ...r, until: novenaEnd(todayHere()) }
        : r;
    const kept: Reminder =
      isHour && r.hourKey
        ? {
            ...withoutEnd(r),
            id: `hour-${r.hourKey}`,
            kind: "hour",
            repeat: { kind: "daily" },
            enabled: true,
          }
        : { ...ends, enabled: true };
    const { notify: _was, ...rest } = kept;
    save(notify ? rest : { ...rest, notify: false });
    if (kept.kind === "prayer" && kept.prayer) {
      // What it prays, as its page has it: a prayer, a novena or a devotion.
      const type = prayedItemType(kept.prayer.type);
      ensureFavorite({
        id: kept.prayer.slug,
        type,
        slug: kept.prayer.slug,
        title: kept.prayer.title,
      });
      void downloadItem({
        type,
        slug: kept.prayer.slug,
        title: kept.prayer.title,
      }).catch(() => undefined);
    }
    close(() => router.back());
    // A reminder is spoken of only when there is one: with "Remind me" off, nobody should wait
    // for a notification that never comes.
    announceAfterClosing(
      existing
        ? t(notify ? "reminders.saved" : "account.saved")
        : notify && kept.kind === "prayer"
          ? t("reminders.savedPrayer")
          : t("saved.said.added", { title: reminderTitle(kept, t) }),
    );
  };

  // Round 8, lane quiet (Android A6): another reminder of the same prayer keeps it in Saved, so
  // Remove takes only this reminder, and says so.
  const keepsAnother = useReminders((s) => {
    const key = existing ? favoriteKeyOf(existing) : null;
    return existing !== undefined && key !== null && anotherPrays(s.items, existing.id, key);
  });

  const onRemove = () => {
    if (!existing || busy.current) return;
    busy.current = true;
    const title = titleOf(existing);
    // 1.5 round 7 (iOS final F6): another reminder of the same prayer stays, and so does it.
    const key = favoriteKeyOf(existing);
    const kept = key !== null && anotherPrays(useReminders.getState().items, existing.id, key);
    // Its notices go with it, prayed or not, and nothing it prayed comes back (1.5 round 4).
    stopPrayingSession(existing.id);
    router.back();
    announceAfterClosing(t(kept ? "saved.said.reminderRemoved" : "saved.said.removed", { title }));
  };

  const choices: { key: Choice; label: string }[] = [
    { key: "prayer", label: r.prayer ? r.prayer.title : t("reminders.kind.prayer") },
    { key: "rosary", label: t("reminders.kind.rosary") },
    { key: "chaplet", label: t("reminders.kind.chaplet") },
    ...(hoursServed && hoursFree.length
      ? [{ key: "hour" as const, label: t("myContent.kind.hour") }]
      : []),
    ...(readingsOn ? [] : [{ key: "readings" as const, label: t("myContent.kind.readings") }]),
    { key: "general", label: t("reminders.kind.general") },
  ];

  return (
    <Screen
      header="stack"
      title={existing ? titleOf(r) : t("myContent.add")}
      testID="screen-reminder-edit"
    >
      {/* Choices are full-width rows under their name (the website's .vf-label over a rule). */}
      {!existing ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("myContent.what")}>
          <GroupLabel>{t("myContent.what")}</GroupLabel>
          {choices.map((c) => (
            <ListRow
              key={c.key}
              testID={`kind-${c.key}`}
              role="radio"
              selected={choice === c.key}
              title={c.label}
              onPress={() => choose(c.key)}
            />
          ))}
        </View>
      ) : null}
      {choice === "prayer" && !existing && !preset ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("reminders.choosePrayer")}>
          <GroupLabel>{t("reminders.choosePrayer")}</GroupLabel>
          {unchosen > 0 && !r.prayer ? <NotChosen asked={unchosen} /> : null}
          {favoritePrayers.map((saved) => {
            const f = { ...saved, title: named(saved).title };
            // A novena or a devotion says what it is, unless its name already does.
            const kind = f.type === "prayer" ? null : kindWords(t, f);
            return (
              <ListRow
                key={`${f.type}:${f.slug}`}
                role="radio"
                selected={r.prayer?.slug === f.slug && prayedItemType(r.prayer.type) === f.type}
                title={f.title}
                lang={contentLang(t.locale, f)}
                detail={kind && !lineRepeatsTitle(f.title, kind) ? kind : undefined}
                onPress={() =>
                  // Another prayer starts without the nine days of a novena chosen before it.
                  setR({
                    ...(r.prayer?.slug === f.slug && prayedItemType(r.prayer.type) === f.type
                      ? r
                      : withoutEnd(r)),
                    prayer: { type: f.type, slug: f.slug, title: f.title, id: f.id },
                  })
                }
              />
            );
          })}
          <View
            style={{ paddingHorizontal: space.gutter, paddingTop: space.tight, gap: space.tight }}
          >
            <Text variant="meta" tone="faint">
              {t("myContent.prayerFromPage")}
            </Text>
            {/* Pray this daily is on a prayer's, a novena's and a devotion's page (F58). */}
            <ButtonRow testID="reminder-find">
              <Button
                variant="secondary"
                icon="search"
                label={t("myContent.findPrayer")}
                testID="reminder-find-prayer"
                onPress={() => router.push("/explore/prayers")}
              />
              <Button
                variant="secondary"
                icon="search"
                label={t("myContent.findNovena")}
                testID="reminder-find-novena"
                onPress={() => router.push("/explore/novenas")}
              />
              <Button
                variant="secondary"
                icon="search"
                label={t("myContent.findDevotion")}
                testID="reminder-find-devotion"
                onPress={() => router.push("/explore/devotions")}
              />
            </ButtonRow>
          </View>
        </View>
      ) : null}
      {isHour && !existing ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("myContent.chooseHour")}>
          <GroupLabel>{t("myContent.chooseHour")}</GroupLabel>
          {hoursFree.map((h) => (
            <ListRow
              key={h.key}
              testID={`hour-${h.key}`}
              role="radio"
              selected={r.hourKey === h.key}
              title={t(`hours.${h.key}` as MessageKey)}
              detail={formatTime(h.hour, h.minute, locale)}
              onPress={() =>
                setR({ ...r, kind: "hour", hourKey: h.key, hour: h.hour, minute: h.minute })
              }
            />
          ))}
        </View>
      ) : null}

      <View style={{ paddingTop: space.wide }}>
        <FormPanel testID="reminder-when">
          {isReadings ? (
            <Text variant="note" tone="soft">
              {t("reminders.readings.detail", { time: formatTime(READINGS_HOUR, 0, locale) })}
            </Text>
          ) : null}
          {!isHour && !isReadings ? (
            <Labelled label={t("reminders.howOften")}>
              <SegmentedControl<"daily" | "weekly" | "biweekly">
                testID="repeat"
                label={t("reminders.howOften")}
                value={r.repeat.kind}
                onChange={(k) =>
                  setR({
                    ...r,
                    repeat:
                      k === "daily"
                        ? { kind: "daily" }
                        : k === "weekly"
                          ? { kind: "weekly", weekday }
                          : { kind: "biweekly", weekday, anchor: nextOn(weekday) },
                  })
                }
                options={[
                  { key: "daily", label: t("reminders.daily") },
                  { key: "weekly", label: t("reminders.weekly") },
                  { key: "biweekly", label: t("reminders.biweekly") },
                ]}
              />
            </Labelled>
          ) : null}
          {!isHour && !isReadings && r.repeat.kind !== "daily" ? (
            // The day's drawn name names the chips, read on both platforms (1.5 round 4).
            <Labelled label={t("reminders.onDay")} readOnBoth>
              <ChipGroup<string>
                label={t("reminders.onDay")}
                labelShown
                value={String(weekday)}
                options={WEEKDAYS.map((w) => ({ key: String(w), label: weekdayName(w, locale) }))}
                onChange={(k) => {
                  const w = Number(k) as Weekday;
                  setR({
                    ...r,
                    repeat:
                      r.repeat.kind === "weekly"
                        ? { kind: "weekly", weekday: w }
                        : { kind: "biweekly", weekday: w, anchor: nextOn(w) },
                  });
                }}
              />
            </Labelled>
          ) : null}
          {!isReadings ? (
            <TimeStepper
              testID="time"
              label={t("reminders.time")}
              hour={r.hour}
              minute={r.minute}
              onChange={(hour, minute) => setR({ ...r, hour, minute })}
            />
          ) : null}
        </FormPanel>
      </View>
      <View style={{ paddingTop: space.close }}>
        <Toggle
          testID="reminder-notify"
          label={t("myContent.remindMe")}
          detail={t("saved.remindMeDetail")}
          value={notify}
          onChange={setNotify}
        />
      </View>
      <View style={{ padding: space.gutter, gap: space.close }}>
        <Button
          label={existing ? t("myContent.saveChanges") : t("saved.addToPrayers")}
          testID="reminder-save"
          onPress={() => void onSave()}
        />
        {existing ? (
          <View style={{ alignItems: "center" }}>
            <DangerLink
              label={t(keepsAnother ? "saved.action.removeReminder" : "saved.action.remove")}
              testID="reminder-delete"
              onPress={onRemove}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
