/**
 * Puts the plan (model.ts) into the system's notification schedule: what differs from it is
 * taken out or given anew, so the schedule is always exactly the plan.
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
 * inexact alarm). Taps open the screen in `data.url`; since 1.2 the data also names the
 * reminder (`reminderId`, `kind`), so the tap opens that prayer in My Content as a session.
 */
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";

import { remindersInUse, useHours } from "@/hours/availability";
import { deviceLocaleTags, translate } from "@/i18n";
import { DEFAULT_LOCALE, resolveLocale } from "@/i18n/locales";
import { notificationBehavior } from "@/inbox/visible";
import { deviceTimeZone } from "@/screens/time";
import { answered, fromPhone } from "@/store/phone";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { changesTo } from "./changes";
import { PENDING_MAX, planSchedule, type Request } from "./model";
import { refreshReadingsWeek } from "./readings";
import { notificationWords } from "./words";

export const CHANNEL = "reminders";

/**
 * Pure and tested: what a notification carries for its tap (1.2): the page, and the reminder it
 * is for, so the tap opens that prayer in My Content with Back and Complete
 * (src/inbox/open.ts); the readings' day too.
 */
export function notificationData(
  req: Pick<Request, "url" | "kind" | "reminderId" | "date" | "several">,
): Record<string, string> {
  return {
    url: req.url,
    kind: req.kind,
    ...(req.reminderId ? { reminderId: req.reminderId } : null),
    ...(req.date ? { date: req.date } : null),
    // What one notice for several is for: their ids (a reminder's holds no space).
    ...(req.several ? { several: req.several.map((x) => x.id).join(" ") } : null),
  };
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
    // They become exact (once sees that the answer has changed).
    await reschedule();
    return p.granted;
  } catch {
    return false;
  }
}

async function readPermission(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted || (p.ios?.status as number | undefined) === 3; // PROVISIONAL;
}

export const permissionGranted = (): Promise<boolean> => readPermission().catch(() => false);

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

/** A request as the system is given it; `made` says what it was made from. */
function inputOf(req: Request) {
  const { last, title, body } = notificationWords(req);
  const data = notificationData(req);
  return {
    identifier: req.id,
    content: {
      title,
      body: last ? `${body}\n${last}` : body,
      // The bell lists it without the sentence that asks to open the app: it is open then.
      data: {
        ...data,
        ...(last ? { body } : null),
        made: JSON.stringify([title, body, last, data, req.trigger]),
      },
      sound: "default" as const,
    },
    trigger: trigger(req),
  };
}

/** Whether reminders were exact when all of them were last given anew (null: not in this run). */
let exactBefore: boolean | null = null;

/** A notice by its id and what it is for, as the data it carries says (notificationData). */
function noticeOf(id: string, data?: Record<string, unknown>) {
  const several = data?.several;
  return { id, parts: typeof several === "string" ? several.split(" ") : [id] };
}

/**
 * Makes the system's schedule the plan, and answers whether all of it was taken. Only what
 * differs is touched, and in an order that leaves no reminder missing meanwhile (changes.ts):
 * iOS may stop the app in the middle of it. `all` gives everything again (the same request takes
 * the place of the one before), where the system may have lost what it was given.
 */
async function give(plan: Request[], all: boolean, max: number): Promise<boolean> {
  const wanted = new Map(plan.map((req) => [req.id, inputOf(req)]));
  const there = new Map<string, Record<string, unknown> | undefined>();
  const refused = new Set<string>();
  const go = async (id: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch {
      refused.add(id); // The others are given all the same.
    }
  };
  try {
    for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
      there.set(n.identifier, n.content?.data);
    }
  } catch {
    // What is there cannot be read (Android, written by another version): it all goes.
    await go("", () => Notifications.cancelAllScheduledNotificationsAsync());
  }
  const changes = changesTo(
    [...wanted].map(([id, w]) => noticeOf(id, w.content.data)),
    [...there].map(([id, data]) => noticeOf(id, data)),
    (id) => all || there.get(id)?.made !== wanted.get(id)!.content.data.made,
    max,
  );
  for (const change of changes) {
    if ("give" in change) {
      const { give: id } = change;
      await go(id, () => Notifications.scheduleNotificationAsync(wanted.get(id)!));
    } else if (!change.after.some((id) => refused.has(id))) {
      const { takeOut: id } = change;
      await go(id, () => Notifications.cancelScheduledNotificationAsync(id));
    }
  }
  return refused.size === 0;
}

let running: Promise<void> | null = null;
let again = false;

async function once(): Promise<void> {
  // Reminders the phone could not give back yet are not "none": what is scheduled stays, and
  // this runs again when they come (startReminders listens for them).
  if (!answered(useReminders) || !answered(useHours)) return;
  const st = useReminders.getState();
  // The zone by name, read now: the engine's own Date zone is the one the app started in.
  const tz = deviceTimeZone();
  const android = Platform.OS === "android";
  // The Hours' reminders only once the website serves their texts (a tap opens them).
  const items = remindersInUse(st.items, useHours.getState().available);
  const max = android ? PENDING_MAX.android : PENDING_MAX.ios;
  // One place stays free: what takes the place of another is there before the other goes.
  const plan = planSchedule(items, st.readings, new Date(), tz, max - 1);
  try {
    if (!plan.length || !(await readPermission())) {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } else {
      await ensureChannel();
      const exact = await exactAlarmsAllowed();
      // Android keeps alarms, not reminders: they are gone after the app was stopped by force,
      // stay at the old zone's moment, and become exact only when they are given again.
      const all = android && (exact !== exactBefore || zoneMoved(st.scheduledTz, tz));
      if (!(await give(plan, all, max))) return;
      exactBefore = exact;
    }
    if (st.scheduledTz !== tz) useReminders.getState().setScheduledTz(tz);
  } catch {
    // Tried again on the next launch or return to the app.
  }
}

export function reschedule(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await once();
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
  // A reminder that comes while the app is open is shown, unless its prayer has been prayed
  // today already (1.5); whatever fails there, it is shown.
  Notifications.setNotificationHandler({ handleNotification: notificationBehavior });
  // A new zone fetches the readings again (their days are the new zone's); a fetch that failed
  // is asked for again at the next return. The schedule waits for none of it: it is made again
  // when the week comes (the subscription below).
  let zone = useReminders.getState().scheduledTz;
  let weekZone = zone;
  const refresh = () => {
    const now = deviceTimeZone();
    zone = now;
    void reschedule();
    void refreshReadingsWeek(zoneMoved(weekZone, now)).then(
      (week) => {
        if (week !== "failed") weekZone = now;
      },
      () => undefined,
    );
  };
  const ifMoved = () => {
    if (zoneMoved(zone, deviceTimeZone())) refresh();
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
    } else if (
      s.readings.days !== prev.readings.days ||
      s.readings.notify !== prev.readings.notify ||
      s.readings.unavailable !== prev.readings.unavailable
    ) {
      void reschedule();
    }
  });
  // The Hours appearing (or withdrawn again) changes what may be scheduled.
  useHours.subscribe((s, prev) => {
    if (s.available !== prev.available || fromPhone()) void reschedule();
  });
  useSettings.subscribe((s, prev) => {
    if (s.church !== prev.church && useReminders.getState().readings.enabled) {
      const { church } = useReminders.getState().readings;
      // The days kept are another Church's: none of them is named or counted for this one.
      if (church !== null && church !== s.church) {
        useReminders.getState().setReadings({ days: [], church: null, unavailable: false });
      }
      void refreshReadingsWeek(true).catch(() => undefined);
    } else if (s.locale !== prev.locale) void reschedule();
  });
}
