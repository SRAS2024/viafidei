import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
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
} from "@/components";
import { useHours } from "@/hours/availability";
import { useCompletions } from "@/inbox/completions";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { DangerLink } from "@/mycontent/EntryCard";
import { kindWords, lineRepeatsTitle } from "@/mycontent/kinds";
import { downloadItem } from "@/offline/downloads";
import {
  CHAPLET_GUIDE,
  civil,
  HOURS,
  isDailyItemType,
  novenaEnd,
  prayedItemType,
  READINGS_HOUR,
  ROSARY_GUIDE,
  withoutEnd,
  type HourKey,
  type Reminder,
  type ReminderKind,
  type Weekday,
} from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { refreshReadingsWeek } from "@/reminders/readings";
import { askPermission } from "@/reminders/scheduler";
import { reminderTitle, weekdayName } from "@/reminders/text";
import { useNav } from "@/routes/nav";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
const WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** What can be added to Praying: a reminder's kinds, and the day's readings. */
type Choice = ReminderKind | "readings";

/** The next date (from today) that falls on `weekday`, as the every-two-weeks anchor. */
export function nextOn(weekday: Weekday, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  return civil(d);
}

/** A list's drawn name over its rows (the group itself carries the name for the screen reader). */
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
      <FieldLabel>{children}</FieldLabel>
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
  const stopPraying = useReminders((s) => s.stopPraying);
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
  const [choice, setChoice] = useState<Choice>(
    () => existing?.kind ?? (preset ? "prayer" : "general"),
  );
  // A 1.1 reminder switched off (enabled: false) is in Praying with its notification off.
  const [notify, setNotify] = useState(() =>
    existing ? existing.enabled && existing.notify !== false : true,
  );
  const [error, setError] = useState<string | null>(null);
  const isHour = choice === "hour";
  const isReadings = choice === "readings";
  const weekday: Weekday =
    r.repeat.kind === "daily" ? (new Date().getDay() as Weekday) : r.repeat.weekday;

  const choose = (c: Choice) => {
    setChoice(c);
    setError(null);
    if (c === "readings") return;
    if (c === "hour") {
      // An Hour at its customary time, daily (the Hours are prayed every day).
      const key: HourKey = r.hourKey ?? "morning";
      const h = HOURS.find((x) => x.key === key)!;
      setR({
        ...withoutEnd(r),
        kind: "hour",
        hourKey: key,
        hour: h.hour,
        minute: h.minute,
        repeat: { kind: "daily" },
      });
      return;
    }
    // Only a novena has nine days: anything else prayed here never ends.
    setR(c === "prayer" ? { ...r, kind: c } : { ...withoutEnd(r), kind: c });
  };

  const fail = (msg: string) => {
    setError(msg);
    announce(msg);
  };

  const onSave = async () => {
    if (choice === "prayer" && !r.prayer) return fail(t("reminders.choosePrayer"));
    if (notify && !(await askPermission())) return fail(t("reminders.denied"));
    if (isReadings) {
      setReadings({ enabled: true, notify: notify ? undefined : false });
      void refreshReadingsWeek(true).then((res) => {
        if (res === "unavailable") announce(t("reminders.readings.unavailable"));
      });
      router.back();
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
    router.back();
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

  const onRemove = () => {
    if (!existing) return;
    const title = reminderTitle(existing, t);
    stopPraying(existing.id);
    useCompletions.getState().forget(existing.id);
    router.back();
    announceAfterClosing(t("saved.said.removed", { title }));
  };

  // What may be added: the Hours once the website serves them (and not one already prayed),
  // the readings while they are not in Praying yet.
  const hoursFree = HOURS.filter((h) => !stored.some((x) => x.id === `hour-${h.key}` && x.enabled));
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
      title={existing ? reminderTitle(r, t) : t("myContent.add")}
      testID="screen-reminder-edit"
    >
      {error ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice tone="error" text={error} />
        </View>
      ) : null}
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
          {favoritePrayers.map((f) => {
            // A novena or a devotion says what it is, unless its name already does.
            const kind = f.type === "prayer" ? null : kindWords(t, f);
            return (
              <ListRow
                key={`${f.type}:${f.slug}`}
                role="radio"
                selected={r.prayer?.slug === f.slug && prayedItemType(r.prayer.type) === f.type}
                title={f.title}
                detail={kind && !lineRepeatsTitle(f.title, kind) ? kind : undefined}
                onPress={() =>
                  // Another prayer starts without the nine days of a novena chosen before it.
                  setR({
                    ...(r.prayer?.slug === f.slug && prayedItemType(r.prayer.type) === f.type
                      ? r
                      : withoutEnd(r)),
                    prayer: { type: f.type, slug: f.slug, title: f.title },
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
            <Labelled label={t("reminders.onDay")}>
              <ChipGroup<string>
                label={t("reminders.onDay")}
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
              label={t("saved.action.remove")}
              testID="reminder-delete"
              onPress={onRemove}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
