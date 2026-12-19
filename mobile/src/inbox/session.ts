import * as Notifications from "expo-notifications";

import { MY_CONTENT_PATH, pathFor, READINGS_PATH } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { recordCompleted, takeBackCompleted } from "@/streak/record";
import { isDone, READINGS_SESSION, SESSION_ID, useCompletions } from "./completions";
import { parseRequestId } from "./open";
import { noticePrayed, type NoticeLike } from "./visible";

/** Pure and tested: is this notification request (or inbox entry) the session `id`'s? */
export function belongsTo(requestId: string, id: string): boolean {
  const p = parseRequestId(requestId.split("@")[0] ?? requestId);
  if (!p) return false;
  return "readings" in p ? id === READINGS_SESSION : p.reminderId === id;
}

type Presented = NoticeLike & { request: { identifier: string } };

/**
 * Clears from Notification Center each notification whose prayers have all been prayed
 * (./visible.ts noticePrayed): a notice for several prayers stays while one of them is still to
 * pray. After Complete and Pray along, and at each launch and return to the app
 * (src/inbox/feed.ts checkInbox) for the ones that came while it was closed, a reminder that came
 * after its prayer was prayed among them. `shown`: Notification Center as just read (else it is
 * read here). Never throws: what cannot be cleared stays, and the prayer is marked all the same.
 */
export async function clearPrayed(
  shown?: readonly NoticeLike[],
  now: number = Date.now(),
): Promise<void> {
  const n = Notifications as {
    getPresentedNotificationsAsync?: () => Promise<Presented[]>;
    dismissNotificationAsync?: (identifier: string) => Promise<void>;
  };
  if (typeof n.dismissNotificationAsync !== "function") return;
  try {
    const list =
      shown ??
      (typeof n.getPresentedNotificationsAsync === "function"
        ? await n.getPresentedNotificationsAsync()
        : []);
    const done = useCompletions.getState().items;
    if (!done.length) return;
    const tz = deviceTimeZone();
    for (const one of list) {
      let id: string | null = null;
      try {
        const identifier = one.request?.identifier;
        if (typeof identifier === "string" && noticePrayed(one, done, tz, now)) id = identifier;
      } catch {
        id = null; // Not read: it stays.
      }
      if (!id) continue;
      try {
        await n.dismissNotificationAsync(id);
      } catch {
        // This one stays in Notification Center; the others are cleared all the same.
      }
    }
  } catch {
    // Notification Center could not be read: they stay; the bell hides them all the same.
  }
}

/**
 * Marks `id` prayed on `day` (today, unless said) and clears what Notification Center has of it.
 * False if it was.
 */
function markPrayed(id: string, now: Date, day = todayHere(now)): boolean {
  if (!SESSION_ID.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (isDone(useCompletions.getState().items, id, day)) return false;
  useCompletions.getState().complete(id, day, now);
  void clearPrayed(undefined, now.getTime());
  return true;
}

/**
 * Marks the session `id` (a reminder, or the readings) prayed today: kept in completions.ts, so
 * its entries leave the bell's list (./visible.ts: they are kept, unread or read as they were, for
 * "Mark as not prayed" to bring back) and its notifications leave Notification Center. Today
 * counts for the prayer streak (1.4, src/streak/record.ts).
 * Returns false when it already was (nothing changes).
 */
export function completeSession(id: string, now = new Date()): boolean {
  if (!markPrayed(id, now)) return false;
  recordCompleted(id, now);
  return true;
}

/**
 * Pray along reached the end of the session `id`'s prayer (./prayedAlong.ts, 1.5): it is prayed
 * today as Complete marks it, so its notifications go and Saved says so ("Mark as not prayed"
 * takes it back). The streak has counted the day already: reaching the end is one of its own
 * signs (src/streak/record.ts watchPrayAlong). Returns false when it already was.
 * `day`: the day of the notice it answered, when that is not today (last night's, prayed after
 * midnight while tonight's is still to come): that notice goes, and tonight's still comes.
 */
export function markPrayedAlong(id: string, now = new Date(), day?: string): boolean {
  return markPrayed(id, now, day);
}

/** The page a session's prayer is prayed on, or null (a moment of prayer has none). */
function pageOf(id: string): string | null {
  if (id === READINGS_SESSION) return READINGS_PATH;
  const reminder = useReminders.getState().items.find((r) => r.id === id);
  const path = reminder ? pathFor(reminder) : MY_CONTENT_PATH;
  return path === MY_CONTENT_PATH ? null : path;
}

/**
 * Takes today's mark off again ("Mark as not prayed"): its entries are in the bell again. For the
 * streak, the day goes with it only when no other prayer was prayed on it (1.4).
 */
export function undoSession(id: string, now = new Date()): void {
  useCompletions.getState().uncomplete(id, todayHere(now));
  takeBackCompleted(id, pageOf(id), now);
}
