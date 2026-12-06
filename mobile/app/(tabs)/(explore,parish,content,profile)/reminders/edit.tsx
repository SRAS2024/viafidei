import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import {
  Button,
  FieldLabel,
  Labelled,
  ListRow,
  Notice,
  Screen,
  SegmentedControl,
  Text,
  TimeStepper,
} from "@/components";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { civil, type Reminder, type ReminderKind, type Weekday } from "@/reminders/model";
import { askPermission } from "@/reminders/scheduler";
import { downloadItem } from "@/offline/downloads";
import { useNav } from "@/routes/nav";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { reminderTitle, weekdayName } from "@/reminders/text";

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;

/** The next date (from today) that falls on `weekday`, as the every-two-weeks anchor. */
export function nextOn(weekday: Weekday, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  return civil(d);
}

/**
 * Add or change a reminder: what to pray (general, the Rosary, the Divine Mercy Chaplet, a
 * prayer), how often (daily, weekly, every two weeks on a chosen day) and when. A prayer
 * reminder favorites the prayer and downloads everything it needs for offline use.
 */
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
  const save = useReminders((s) => s.save);
  const remove = useReminders((s) => s.remove);
  const ensureFavorite = useFavorites((s) => s.ensure);
  const favorites = useFavorites((s) => s.items);
  const favoritePrayers = useMemo(() => favorites.filter((f) => f.type === "prayer"), [favorites]);
  const preset =
    params.type === "prayer" && params.slug && SLUG.test(params.slug)
      ? { type: "prayer", slug: params.slug, title: (params.title ?? params.slug).slice(0, 200) }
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
  const [error, setError] = useState<string | null>(null);
  const isHour = r.kind === "hour";
  const weekday: Weekday =
    r.repeat.kind === "daily" ? (new Date().getDay() as Weekday) : r.repeat.weekday;

  const onSave = async () => {
    if (r.kind === "prayer" && !r.prayer) {
      const msg = t("reminders.choosePrayer");
      setError(msg);
      announce(msg);
      return;
    }
    if (!(await askPermission())) {
      const msg = t("reminders.denied");
      setError(msg);
      announce(msg);
      return;
    }
    save({ ...r, enabled: true });
    if (r.kind === "prayer" && r.prayer) {
      ensureFavorite({
        id: r.prayer.slug,
        type: "prayer",
        slug: r.prayer.slug,
        title: r.prayer.title,
      });
      void downloadItem({ type: "prayer", slug: r.prayer.slug, title: r.prayer.title }).catch(
        () => undefined,
      );
    }
    router.back();
    announceAfterClosing(r.kind === "prayer" ? t("reminders.savedPrayer") : t("reminders.saved"));
  };

  const kinds: ReminderKind[] = ["general", "rosary", "chaplet", "prayer"];
  return (
    <Screen
      header="stack"
      title={existing ? reminderTitle(r, t) : t("reminders.add")}
      testID="screen-reminder-edit"
    >
      {error ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice tone="error" text={error} />
        </View>
      ) : null}
      {/* Choices are full-width rows under their name (as Profile's lists); the controls sit
          in the page's gutters. */}
      {!isHour && !existing ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("reminders.what")}>
          <GroupLabel>{t("reminders.what")}</GroupLabel>
          {kinds.map((k) => (
            <ListRow
              key={k}
              testID={`kind-${k}`}
              role="radio"
              selected={r.kind === k}
              title={
                k === "prayer" && r.prayer ? r.prayer.title : t(`reminders.kind.${k}` as MessageKey)
              }
              onPress={() => setR({ ...r, kind: k })}
            />
          ))}
        </View>
      ) : null}
      {r.kind === "prayer" && !existing && !preset ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("reminders.choosePrayer")}>
          <GroupLabel>{t("reminders.choosePrayer")}</GroupLabel>
          {favoritePrayers.map((f) => (
            <ListRow
              key={f.slug}
              role="radio"
              selected={r.prayer?.slug === f.slug}
              title={f.title}
              onPress={() =>
                setR({ ...r, prayer: { type: "prayer", slug: f.slug, title: f.title } })
              }
            />
          ))}
          <View style={{ paddingHorizontal: space.gutter, paddingTop: space.tight }}>
            <Text variant="meta" tone="faint">
              {t("reminders.prayerFromPage")}
            </Text>
          </View>
        </View>
      ) : null}
      {!isHour ? (
        <>
          <View style={{ paddingHorizontal: space.gutter, paddingTop: space.wide }}>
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
          </View>
          {r.repeat.kind !== "daily" ? (
            <View accessibilityRole="radiogroup" accessibilityLabel={t("reminders.onDay")}>
              <GroupLabel>{t("reminders.onDay")}</GroupLabel>
              {([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((w) => (
                <ListRow
                  key={w}
                  testID={`weekday-${w}`}
                  role="radio"
                  selected={weekday === w}
                  title={weekdayName(w, locale)}
                  onPress={() =>
                    setR({
                      ...r,
                      repeat:
                        r.repeat.kind === "weekly"
                          ? { kind: "weekly", weekday: w }
                          : { kind: "biweekly", weekday: w, anchor: nextOn(w) },
                    })
                  }
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space.wide, gap: space.wide }}>
        <TimeStepper
          testID="time"
          label={t("reminders.time")}
          hour={r.hour}
          minute={r.minute}
          onChange={(hour, minute) => setR({ ...r, hour, minute })}
        />
        <View style={{ gap: space.close }}>
          <Button
            label={t("reminders.save")}
            testID="reminder-save"
            onPress={() => void onSave()}
          />
          {existing && !isHour ? (
            <Button
              variant="secondary"
              label={t("reminders.delete")}
              testID="reminder-delete"
              onPress={() => {
                remove(r.id);
                router.back();
                announceAfterClosing(t("reminders.deleted"));
              }}
            />
          ) : null}
        </View>
      </View>
    </Screen>
  );
}
