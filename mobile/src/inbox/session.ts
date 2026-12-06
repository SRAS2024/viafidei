import * as Notifications from "expo-notifications";

import { todayHere } from "@/reminders/useToday";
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
 * entries in the bell's list read, its notifications cleared from Notification Center.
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
  return true;
}

/** Takes today's mark off again ("Mark as not prayed"). */
export function undoSession(id: string, now = new Date()): void {
  useCompletions.getState().uncomplete(id, todayHere(now));
}
