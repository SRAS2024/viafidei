/**
 * Puts the plan (model.ts) into the system's notification schedule: all of the app's own
 * local notifications are replaced each time, so the schedule is always exactly the plan.
 * Runs at launch, when the app comes back or goes to the background, after any change,
 * and when the phone's time zone changes: the zone the schedule was made in is kept and
 * compared at launch, on each return to the app, on the system's time-change event
 * (iOS: significant time change; both: calendar settings) and once a minute while the app
 * is open. A new zone fetches the week of readings again (its days are the new zone's)
 * and reschedules the dated reminders (8:00 a.m. readings, every two weeks), which are
 * fixed moments. Daily and weekly reminders follow the clock by themselves.
 *
 * Android: reminders are exact only when the person allows "Alarms & reminders"
 * (SCHEDULE_EXACT_ALARM, asked from the Reminders screen, never at launch); without it
 * the system may deliver them some minutes late (expo-notifications falls back to an
 * inexact alarm). Taps open the screen in `data.url`.
 */
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";

import { remindersInUse, useHours } from "@/hours/availability";
import { translate, type MessageKey } from "@/i18n";
import { DEFAULT_LOCALE, resolveLocale } from "@/i18n/locales";
import { deviceLocaleTags } from "@/i18n";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { planSchedule, type Request } from "./model";
import { refreshReadingsWeek } from "./readings";

export const CHANNEL = "reminders";

function words(req: Request): { title: string; body: string } {
  const locale = resolveLocale(useSettings.getState().locale, deviceLocaleTags()) ?? DEFAULT_LOCALE;
  const t = (k: MessageKey, v?: Record<string, string>) => translate(locale, k, v);
  const r = useReminders.getState().items.find((x) => x.id === req.reminderId);
  switch (req.kind) {
    case "readings": {
      const day = useReminders.getState().readings.days.find((d) => d.date === req.date);
      return {
        title: t("reminders.readings.title"),
        body: day?.celebration ?? t("reminders.readings.body"),
      };
    }
    case "rosary":
      return { title: t("reminders.kind.rosary"), body: t("reminders.body.rosary") };
    case "chaplet":
      return { title: t("reminders.kind.chaplet"), body: t("reminders.body.chaplet") };
    case "prayer":
      return { title: r?.prayer?.title ?? "Via Fidei", body: t("reminders.body.prayer") };
    case "hour":
      return {
        title: t(`hours.${r?.hourKey ?? "morning"}` as MessageKey),
        body: t("reminders.body.hour"),
      };
    default:
      return { title: "Via Fidei", body: t("reminders.body.general") };
  }
}

function trigger(req: Request): Notifications.NotificationTriggerInput {
  const channelId = Platform.OS === "android" ? CHANNEL : undefined;
  const tr = req.trigger;
  if (tr.type === "daily") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: tr.hour,
      minute: tr.minute,
      channelId,
    };
  }
  if (tr.type === "weekly") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: tr.weekday,
      hour: tr.hour,
      minute: tr.minute,
      channelId,
    };
  }
  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: new Date(tr.at),
    channelId,
  };
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  const locale = resolveLocale(useSettings.getState().locale, deviceLocaleTags()) ?? DEFAULT_LOCALE;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: translate(locale, "profile.reminders"),
    // expo's enum is not Android's numbers: AndroidImportance.DEFAULT is 5 (3 would be MIN, a silent,
    // collapsed notification). DEFAULT: sound and a status bar icon, no heads-up.
    // eslint-disable-next-line import/namespace -- exported at runtime through `export *` (build/index.js)
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
  });
}

/** Pure and tested: the schedule was made in another zone than the phone's now. */
export function zoneMoved(scheduledTz: string | null, now: string): boolean {
  return scheduledTz !== null && scheduledTz !== now;
}

/** Android 12+: may reminders be exact? (true elsewhere, and when it cannot be told). */
export async function exactAlarmsAllowed(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  try {
    const p = await Notifications.getExactAlarmPermissionsAsync();
    return p.granted;
  } catch {
    return true;
  }
}

/**
 * Opens Android's "Alarms & reminders" page for Via Fidei (the person decides there); on
 * return the schedule is made again so the alarms become exact. Resolves with the answer.
 */
export async function askExactAlarms(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  try {
    const p = await Notifications.requestExactAlarmPermissionsAsync();
    await reschedule();
    return p.granted;
  } catch {
    return false;
  }
}

export async function permissionGranted(): Promise<boolean> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted || (p.ios?.status as number | undefined) === 3; // PROVISIONAL;
  } catch {
    return false;
  }
}

/** Asks only when the person turns a reminder on (the screen explains first). */
export async function askPermission(): Promise<boolean> {
  if (await permissionGranted()) return true;
  try {
    await ensureChannel();
    const p = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return p.granted;
  } catch {
    return false;
  }
}

let running: Promise<void> | null = null;
let again = false;

export function reschedule(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const st = useReminders.getState();
      // The Hours' reminders only once the website serves their texts (a tap opens them).
      const items = remindersInUse(st.items, useHours.getState().available);
      // The zone by name, read now: the engine's own Date zone is the one the app started in.
      const plan = planSchedule(items, st.readings, new Date(), deviceTimeZone());
      try {
        await Notifications.cancelAllScheduledNotificationsAsync();
        if (plan.length && (await permissionGranted())) {
          await ensureChannel();
          for (const req of plan) {
            await Notifications.scheduleNotificationAsync({
              identifier: req.id,
              content: { ...words(req), data: { url: req.url }, sound: "default" },
              trigger: trigger(req),
            });
          }
        }
        useReminders.getState().setScheduledTz(deviceTimeZone());
      } catch {
        // Tried again on the next launch or return to the app.
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

let started = false;

/** Once per run: refresh the week of readings and the schedule now and at each app change. */
export function startReminders(): void {
  if (started) return;
  started = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  // A new zone fetches the readings again (their days are the new zone's), then reschedules.
  const refresh = () => {
    const moved = zoneMoved(useReminders.getState().scheduledTz, deviceTimeZone());
    void refreshReadingsWeek(moved).finally(() => void reschedule());
  };
  const ifMoved = () => {
    if (zoneMoved(useReminders.getState().scheduledTz, deviceTimeZone())) refresh();
  };
  refresh();
  let tick: ReturnType<typeof setInterval> | null = null;
  const watch = (on: boolean) => {
    if (tick) clearInterval(tick);
    tick = on ? setInterval(ifMoved, 60_000) : null;
  };
  watch(AppState.currentState === "active");
  AppState.addEventListener("change", (s) => {
    if (s === "active" || s === "background") refresh();
    watch(s === "active");
  });
  try {
    // expo-localization's own event (the one useCalendars follows; not exported by name):
    // iOS sends it on a significant time change (a new time zone among them).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require("expo") as typeof import("expo");
    requireOptionalNativeModule<{
      addListener: (e: string, f: () => void) => unknown;
    }>("ExpoLocalization")?.addListener("onCalendarSettingsChanged", ifMoved);
  } catch {
    // The return to the app and the minute check still see the change.
  }
  useReminders.subscribe((s, prev) => {
    if (s.items !== prev.items || s.readings.enabled !== prev.readings.enabled) {
      if (s.readings.enabled && !prev.readings.enabled) refresh();
      else void reschedule();
    } else if (s.readings.days !== prev.readings.days) void reschedule();
  });
  // The Hours appearing (or withdrawn again) changes what may be scheduled.
  useHours.subscribe((s, prev) => {
    if (s.available !== prev.available) void reschedule();
  });
  useSettings.subscribe((s, prev) => {
    if (s.church !== prev.church && useReminders.getState().readings.enabled) {
      void refreshReadingsWeek(true).finally(() => void reschedule());
    } else if (s.locale !== prev.locale) void reschedule();
  });
}
