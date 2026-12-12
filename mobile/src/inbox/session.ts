import * as Notifications from "expo-notifications";

import { MY_CONTENT_PATH, pathFor, READINGS_PATH } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useReminders } from "@/store/reminders";
import { recordCompleted, takeBackCompleted } from "@/streak/record";
import { isDone, READINGS_SESSION, SESSION_ID, useCompletions } from "./completions";
import { parseRequestId } from "./open";
import { useInbox } from "./store";

/** Pure and tested: is this notification request (or inbox entry) the session `id`'s? */
export function belongsTo(requestId: string, id: string): boolean {
  const p = parseRequestId(requestId.split("@")[0] ?? requestId);
  if (!p) return false;
  return "readings" in p ? id === READINGS_SESSION : p.reminderId === id;
}

/** The prayer's notifications still in Notification Center go: it has been prayed. */
async function dismissDelivered(id: string): Promise<void> {
  const n = Notifications as {
    getPresentedNotificationsAsync?: () => Promise<{ request: { identifier: string } }[]>;
    dismissNotificationAsync?: (identifier: string) => Promise<void>;
  };
  if (typeof n.getPresentedNotificationsAsync !== "function") return;
  if (typeof n.dismissNotificationAsync !== "function") return;
  try {
    for (const shown of await n.getPresentedNotificationsAsync()) {
      if (belongsTo(shown.request.identifier, id)) {
        await n.dismissNotificationAsync(shown.request.identifier);
      }
    }
  } catch {
    // They stay in Notification Center; the prayer is marked all the same.
  }
}

/**
 * Marks the session `id` (a reminder, or the readings) prayed today: kept in completions.ts, its
 * entries in the bell's list read, its notifications cleared from Notification Center. Today
 * counts for the prayer streak (1.4, src/streak/record.ts).
 * Returns false when it already was (nothing changes).
 */
export function completeSession(id: string, now = new Date()): boolean {
  if (!SESSION_ID.test(id)) return false;
  const day = todayHere(now);
  if (isDone(useCompletions.getState().items, id, day)) return false;
  useCompletions.getState().complete(id, day, now);
  const inbox = useInbox.getState();
  for (const e of inbox.entries) {
    if (!e.readAt && belongsTo(e.id, id)) inbox.markRead(e.id);
  }
  void dismissDelivered(id);
  recordCompleted(id, now);
  return true;
}

/** The page a session's prayer is prayed on, or null (a moment of prayer has none). */
function pageOf(id: string): string | null {
  if (id === READINGS_SESSION) return READINGS_PATH;
  const reminder = useReminders.getState().items.find((r) => r.id === id);
  const path = reminder ? pathFor(reminder) : MY_CONTENT_PATH;
  return path === MY_CONTENT_PATH ? null : path;
}

/**
 * Takes today's mark off again ("Mark as not prayed"). For the streak, the day goes with it only
 * when no other prayer was prayed on it (1.4).
 */
export function undoSession(id: string, now = new Date()): void {
  useCompletions.getState().uncomplete(id, todayHere(now));
  takeBackCompleted(id, pageOf(id), now);
}
