/**
 * Puts the plan (model.ts) into the system's notification schedule: all of the app's own
 * local notifications are replaced each time, so the schedule is always exactly the plan.
 * Runs at launch, when the app comes back or goes to the background, after any change,
 * and when the phone's time zone changes. Taps open the screen in `data.url`.
 */
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";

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
    importance: 3 as Notifications.AndroidImportance, // DEFAULT: sound, no heads-up
    sound: "default",
  });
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
      const plan = planSchedule(st.items, st.readings, new Date());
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
  const refresh = () => void refreshReadingsWeek().finally(() => void reschedule());
  refresh();
  AppState.addEventListener("change", (s) => {
    if (s === "active" || s === "background") refresh();
  });
  useReminders.subscribe((s, prev) => {
    if (s.items !== prev.items || s.readings.enabled !== prev.readings.enabled) {
      if (s.readings.enabled && !prev.readings.enabled) refresh();
      else void reschedule();
    } else if (s.readings.days !== prev.readings.days) void reschedule();
  });
  useSettings.subscribe((s, prev) => {
    if (s.church !== prev.church && useReminders.getState().readings.enabled) {
      void refreshReadingsWeek(true).finally(() => void reschedule());
    } else if (s.locale !== prev.locale) void reschedule();
  });
}
