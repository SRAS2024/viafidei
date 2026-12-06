import { useEffect, useMemo, useState } from "react";
import { AppState, Linking, View } from "react-native";

import { announce } from "@/a11y";
import {
  Button,
  formatTime,
  GroupedList,
  GroupedRow,
  Notice,
  Screen,
  Text,
  Toggle,
} from "@/components";
import { probeHours, remindersInUse, useHours } from "@/hours/availability";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { READINGS_HOUR } from "@/reminders/model";
import { reminderTitle, useScheduleText } from "@/reminders/text";
import { refreshReadingsWeek } from "@/reminders/readings";
import {
  askExactAlarms,
  askPermission,
  exactAlarmsAllowed,
  permissionGranted,
} from "@/reminders/scheduler";
import { useNav } from "@/routes/nav";
import { useReminders } from "@/store/reminders";
import { space } from "@/theme/tokens";

/**
 * Profile › Reminders: the daily readings, prayer reminders, and the Liturgy of the Hours once
 * the website serves its texts (src/hours/availability.ts; until then the section is not shown).
 */
export default function RemindersScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useNav();
  const hoursServed = useHours((s) => s.available);
  const stored = useReminders((s) => s.items);
  const items = useMemo(() => remindersInUse(stored, hoursServed), [stored, hoursServed]);
  const readings = useReminders((s) => s.readings);
  const setReadings = useReminders((s) => s.setReadings);
  const save = useReminders((s) => s.save);
  const when = useScheduleText();
  const [denied, setDenied] = useState(false);
  // Android: without "Alarms & reminders" the system may deliver reminders minutes late.
  const [inexact, setInexact] = useState(false);
  const anyOn = items.some((r) => r.enabled) || readings.enabled;

  useEffect(() => {
    void probeHours();
  }, []);

  useEffect(() => {
    if (!anyOn) return;
    const check = () => {
      void permissionGranted().then((ok) => setDenied(!ok));
      void exactAlarmsAllowed().then((ok) => setInexact(!ok));
    };
    check();
    // Back from the system's settings: see what the person chose there.
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") check();
    });
    return () => sub.remove();
  }, [anyOn, items, readings.enabled]);

  const turnOn = async (): Promise<boolean> => {
    const ok = await askPermission();
    setDenied(!ok);
    if (!ok) announce(t("reminders.denied"));
    return ok;
  };

  const prayers = items.filter((r) => r.kind !== "hour");
  const hours = items.filter((r) => r.kind === "hour");
  return (
    <Screen
      header="stack"
      title={t("profile.reminders")}
      lede={t("reminders.lede")}
      testID="screen-reminders"
    >
      {denied ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice
            tone="error"
            text={t("reminders.denied")}
            action={
              <Button
                variant="secondary"
                label={t("parish.openSettings")}
                onPress={() => void Linking.openSettings()}
              />
            }
          />
        </View>
      ) : null}

      {anyOn && !denied && inexact ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice
            text={t("reminders.exact.note")}
            testID="reminders-inexact"
            action={
              <Button
                variant="secondary"
                label={t("reminders.exact.allow")}
                testID="reminders-allow-exact"
                onPress={async () => {
                  const ok = await askExactAlarms();
                  setInexact(!ok);
                  if (ok) announce(t("reminders.exact.on"));
                }}
              />
            }
          />
        </View>
      ) : null}

      <GroupedList title={t("reminders.readings.section")} testID="reminders-readings">
        <Toggle
          testID="readings-toggle"
          inGroup
          label={t("reminders.readings.toggle")}
          // The same clock as every other time here (the language's own).
          detail={t("reminders.readings.detail", { time: formatTime(READINGS_HOUR, 0, locale) })}
          value={readings.enabled}
          onChange={async (on) => {
            if (on && !(await turnOn())) return;
            setReadings({ enabled: on, ...(on ? {} : { days: [], unavailable: false }) });
            if (on) {
              announce(t("reminders.readings.on"));
              void refreshReadingsWeek(true).then((r) => {
                if (r === "unavailable") announce(t("reminders.readings.unavailable"));
              });
            } else announce(t("reminders.readings.off"));
          }}
        />
      </GroupedList>
      {readings.enabled && readings.unavailable && !readings.days.length ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.tight }}>
          <Notice text={t("reminders.readings.unavailable")} testID="readings-unavailable" />
        </View>
      ) : readings.enabled && readings.days.length ? (
        <View style={{ paddingHorizontal: space.gutter + 14, paddingTop: space.tight }}>
          <Text variant="meta" tone="faint" testID="readings-saved">
            {t("reminders.readings.saved", { count: readings.days.length })}
          </Text>
        </View>
      ) : null}

      {prayers.length ? (
        <GroupedList title={t("reminders.prayers.section")} testID="reminders-prayers">
          {prayers.map((r) => (
            <GroupedRow
              key={r.id}
              testID={`reminder-${r.id}`}
              title={reminderTitle(r, t)}
              detail={r.enabled ? when(r) : t("reminders.off")}
              onPress={() => router.push(`/reminders/edit?id=${encodeURIComponent(r.id)}`)}
            />
          ))}
        </GroupedList>
      ) : (
        <GroupedList title={t("reminders.prayers.section")} testID="reminders-prayers">
          <View style={{ padding: space.gutter }}>
            <Text variant="note" tone="soft">
              {t("reminders.prayers.empty")}
            </Text>
          </View>
        </GroupedList>
      )}
      <View style={{ padding: space.gutter }}>
        <Button
          label={t("reminders.add")}
          testID="reminder-add"
          onPress={() => router.push("/reminders/edit")}
        />
      </View>

      {hours.length ? (
        <GroupedList
          title={t("site:label.guide.liturgyOfTheHours")}
          note={t("reminders.hours.note")}
          testID="reminders-hours"
        >
          {hours.flatMap((r) => [
            <Toggle
              key={r.id}
              testID={`hour-toggle-${r.hourKey}`}
              inGroup
              label={t(`hours.${r.hourKey}` as MessageKey)}
              detail={when(r)}
              value={r.enabled}
              onChange={async (on) => {
                if (on && !(await turnOn())) return;
                save({ ...r, enabled: on });
                announce(on ? t("reminders.saved") : t("reminders.off"));
              }}
            />,
            r.enabled ? (
              <GroupedRow
                key={`${r.id}-time`}
                title={t("reminders.changeTime", {
                  name: t(`hours.${r.hourKey}` as MessageKey),
                })}
                value={when(r)}
                role="button"
                onPress={() => router.push(`/reminders/edit?id=${encodeURIComponent(r.id)}`)}
              />
            ) : null,
          ])}
        </GroupedList>
      ) : null}
    </Screen>
  );
}
