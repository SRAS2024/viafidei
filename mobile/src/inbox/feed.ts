/**
 * Fills the notifications inbox (1.2; the bell on Explore lists it, stream A draws it) with the
 * reminders that fired, from four sources, each giving the same stable id for the same
 * reminder on the same day (`<request id>@<date>`), so nothing is listed twice:
 * - a notification received while the app is open;
 * - a notification tapped (listed as read: the person has seen it);
 * - at launch and on each return to the app: the notifications still in Notification Center;
 * - the reminder times passed since the app last looked (`checkedAt`), worked out from the
 *   schedule, for the ones the system showed while the app was closed and that were cleared.
 * Nothing is scheduled or sent here, and nothing that fired longer than a week ago is looked for.
 * 1.5: each look also clears from Notification Center what has been prayed since it came
 * (./session.ts clearPrayed), and Pray along prayed to its end is watched from here too
 * (./prayedAlong.ts). The bell lists only what is still to pray (./visible.ts).
 */
import * as Notifications from "expo-notifications";
import { AppState } from "react-native";

import { remindersInUse, useHours } from "@/hours/availability";
import {
  addDays,
  at,
  civil,
  comesRound,
  isDated,
  MY_CONTENT_PATH,
  pathFor,
  READINGS_HOUR,
  READINGS_PATH,
  requestId,
  type ReadingsPlan,
  type Reminder,
  type ReminderKind,
} from "@/reminders/model";
import { permissionGranted } from "@/reminders/scheduler";
import { notificationWords } from "@/reminders/words";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { useCompletions } from "./completions";
import { parseRequestId } from "./open";
import { startPrayedAlong } from "./prayedAlong";
import { clearPrayed } from "./session";
import { useInbox, type InboxEntry } from "./store";
import { deliveredAt } from "./visible";

/** A reminder time that passed: the notification the system showed for it. */
export type Fired = {
  requestId: string;
  reminderId?: string;
  kind: ReminderKind | "readings";
  /** The moment it fired (ms). */
  at: number;
  /** Its civil day in the phone's zone. */
  date: string;
  url: string;
};

/** How far back the app looks for reminders that fired while it was closed. */
export const LOOK_BACK_MS = 7 * 86_400_000;

const KINDS: readonly string[] = ["general", "rosary", "chaplet", "prayer", "hour", "readings"];

/** Pure and tested: an inbox entry's id, one per notification request and day. */
export function inboxId(requestId: string, date: string): string {
  return `${requestId}@${date}`;
}

/**
 * Pure and tested: the reminder times in (`from`, `to`] for these reminders and readings, as
 * the scheduler schedules them (model.ts planSchedule: the request ids are its ids), newest
 * first.
 */
export function firedBetween(
  reminders: readonly Reminder[],
  readings: ReadingsPlan,
  from: number,
  to: number,
  tz?: string,
): Fired[] {
  if (!(to > from)) return [];
  const out: Fired[] = [];
  // A day before the first too: a zone moved east may put a time of that day after `from`.
  const first = addDays(civil(new Date(from), tz), -1);
  // Newest day first: 40 of them at most, whatever the clock says.
  let date = civil(new Date(to), tz);
  for (let i = 0; date >= first && i < 40; i++, date = addDays(date, -1)) {
    for (const r of reminders) {
      if (!r.enabled || r.notify === false || !comesRound(r, date)) continue;
      const t = at(date, r.hour, r.minute, tz).getTime();
      if (t <= from || t > to) continue;
      out.push({
        requestId: requestId(r, isDated(r) ? date : undefined),
        reminderId: r.id,
        kind: r.kind,
        at: t,
        date,
        url: pathFor(r),
      });
    }
    if (readings.enabled && readings.notify !== false && !readings.unavailable) {
      const t = at(date, READINGS_HOUR, 0, tz).getTime();
      if (t > from && t <= to) {
        out.push({
          requestId: `readings:${date}`,
          kind: "readings",
          at: t,
          date,
          url: READINGS_PATH,
        });
      }
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Pure and tested: the entry for a reminder time that passed, in the notification's words. */
export function entryForFired(f: Fired, words: { title: string; body?: string }): InboxEntry {
  return {
    id: inboxId(f.requestId, f.date),
    ...(f.reminderId ? { reminderId: f.reminderId } : null),
    kind: f.kind,
    title: words.title,
    ...(words.body ? { body: words.body } : null),
    url: f.url,
    firedAt: new Date(f.at).toISOString(),
  };
}

/** What the inbox reads of a notification (expo-notifications' Notification). */
export type NotificationLike = {
  date: number;
  request: {
    identifier: string;
    content: { title?: string | null; body?: string | null; data?: unknown };
  };
};

/**
 * Pure and tested: the entry for a notification the system showed, or null when it is not one
 * of the app's reminders. `kindOf` names the kind of a reminder scheduled by 1.1 (whose data
 * carried only its page).
 */
export function entryFromNotification(
  n: NotificationLike,
  tz?: string,
  kindOf?: (reminderId: string) => ReminderKind | undefined,
): InboxEntry | null {
  const requestId = n.request?.identifier;
  if (typeof requestId !== "string") return null;
  const parsed = parseRequestId(requestId);
  if (!parsed) return null;
  const content = n.request.content ?? {};
  const data = (content.data && typeof content.data === "object" ? content.data : {}) as Record<
    string,
    unknown
  >;
  const when = deliveredAt(n);
  const reminderId = "reminderId" in parsed ? parsed.reminderId : undefined;
  const kind: InboxEntry["kind"] =
    "readings" in parsed
      ? "readings"
      : typeof data.kind === "string" && KINDS.includes(data.kind)
        ? (data.kind as InboxEntry["kind"])
        : ((reminderId ? kindOf?.(reminderId) : undefined) ?? "general");
  const url =
    typeof data.url === "string" && data.url.startsWith("/") && data.url !== "/"
      ? data.url
      : kind === "readings"
        ? READINGS_PATH
        : MY_CONTENT_PATH;
  const title = typeof content.title === "string" && content.title.trim() ? content.title : null;
  // The last notice that the system had of a reminder also asks to open the app: not here.
  const own = typeof data.body === "string" ? data.body : content.body;
  const body = typeof own === "string" && own.trim() ? own : undefined;
  return {
    id: inboxId(requestId, civil(new Date(when), tz)),
    ...(reminderId ? { reminderId } : null),
    kind,
    title: title ?? "Via Fidei",
    ...(body ? { body } : null),
    url,
    firedAt: new Date(when).toISOString(),
  };
}

/** One notice for several reminders (model.ts planSchedule): each of them, as it is now. */
function severalFired(n: NotificationLike, tz: string): Fired[] {
  const { several } = (n.request?.content?.data ?? {}) as { several?: unknown };
  if (typeof several !== "string") return [];
  const at = deliveredAt(n);
  const date = civil(new Date(at), tz);
  return several.split(" ").flatMap((id): Fired[] => {
    const parsed = parseRequestId(id);
    if (!parsed) return [];
    if ("readings" in parsed) {
      return [{ requestId: id, kind: "readings", at, date, url: READINGS_PATH }];
    }
    const { reminderId } = parsed;
    const r = useReminders.getState().items.find((x) => x.id === reminderId);
    return r ? [{ requestId: id, reminderId, kind: r.kind, at, date, url: pathFor(r) }] : [];
  });
}

const entriesFor = (fired: readonly Fired[]): InboxEntry[] =>
  fired.map((f) => entryForFired(f, notificationWords(f)));

/** Notifications the system showed (received while open, or tapped: `read`). Never throws. */
export function recordNotifications(
  list: readonly NotificationLike[],
  opts: { read?: boolean } = {},
): void {
  const { items } = useReminders.getState();
  const tz = deviceTimeZone();
  const entries = list.flatMap((n) => {
    try {
      const one = entryFromNotification(n, tz, (id) => items.find((r) => r.id === id)?.kind);
      return one ? [one] : entriesFor(severalFired(n, tz));
    } catch {
      return []; // Not listed; the notification itself still opens its prayer.
    }
  });
  useInbox.getState().add(...entries);
  if (opts.read) for (const e of entries) useInbox.getState().markRead(e.id);
}

/** The last answer about notifications: none fired while they were not allowed. */
let permitted = false;

function addFired(items: Reminder[], readings: ReadingsPlan, from: number, to: number): void {
  if (!permitted || !Number.isFinite(from) || !(to > from)) return;
  const inUse = remindersInUse(items, useHours.getState().available);
  const since = Math.max(from, to - LOOK_BACK_MS);
  useInbox
    .getState()
    .add(...entriesFor(firedBetween(inUse, readings, since, to, deviceTimeZone())));
}

type Persisted = {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
};

/** Resolves once the store has read what was saved (at most `capMs` later). */
function hydrated(store: Persisted, capMs = 4000): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    let unsub: (() => void) | null = null;
    const done = () => {
      clearTimeout(cap);
      unsub?.();
      resolve();
    };
    const cap = setTimeout(done, capMs);
    unsub = store.persist.onFinishHydration(done);
    if (store.persist.hasHydrated()) done();
  });
}

/** What Notification Center shows now (null: it could not be read). Listed in the bell. */
async function addPresented(): Promise<NotificationLike[] | null> {
  const list = (
    Notifications as { getPresentedNotificationsAsync?: () => Promise<NotificationLike[]> }
  ).getPresentedNotificationsAsync;
  if (typeof list !== "function") return null;
  try {
    const shown = await list();
    recordNotifications(shown);
    return shown;
  } catch {
    // Notification Center could not be read: the times passed still are.
    return null;
  }
}

let checking: Promise<void> | null = null;

/**
 * Looks now: what is in Notification Center, and the reminder times passed since the last look;
 * then what of Notification Center has been prayed since it came is cleared from it (1.5).
 */
export function checkInbox(now: () => number = Date.now): Promise<void> {
  if (checking) return checking;
  checking = (async () => {
    await Promise.all([
      hydrated(useInbox),
      hydrated(useReminders),
      hydrated(useHours),
      hydrated(useCompletions),
    ]);
    permitted = await permissionGranted();
    const shown = await addPresented();
    const to = now();
    const since = useInbox.getState().checkedAt;
    if (since) {
      const st = useReminders.getState();
      addFired(st.items, st.readings, Date.parse(since), to);
    }
    useInbox.getState().setCheckedAt(new Date(to).toISOString());
    if (shown?.length) await clearPrayed(shown, to);
  })()
    .catch(() => undefined)
    .finally(() => {
      checking = null;
    });
  return checking;
}

let started = false;

/**
 * Once per run (useNotificationTaps starts it): look now, on each return, and listen; and watch
 * for a prayer prayed along to its end (1.5).
 */
export function startInbox(): void {
  if (started) return;
  started = true;
  startPrayedAlong();
  void checkInbox();
  AppState.addEventListener("change", (s) => {
    if (s === "active" || s === "background") void checkInbox();
  });
  const listen = (
    Notifications as {
      addNotificationReceivedListener?: (fn: (n: NotificationLike) => void) => unknown;
    }
  ).addNotificationReceivedListener;
  if (typeof listen === "function") {
    try {
      listen((n) => recordNotifications([n]));
    } catch {
      // The return to the app still finds it in Notification Center.
    }
  }
  // A change to the prayers or their times: what fired under the schedule as it was is listed,
  // then the look starts again from now (a new time already past today never "fired").
  useReminders.subscribe((s, prev) => {
    if (!useReminders.persist.hasHydrated() || !useInbox.persist.hasHydrated()) return;
    if (
      s.items === prev.items &&
      s.readings.enabled === prev.readings.enabled &&
      s.readings.notify === prev.readings.notify
    )
      return;
    const to = Date.now();
    const since = useInbox.getState().checkedAt;
    if (since) addFired(prev.items, prev.readings, Date.parse(since), to);
    useInbox.getState().setCheckedAt(new Date(to).toISOString());
  });
}
