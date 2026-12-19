/**
 * What the bell and Notification Center still show (1.5, the owner's "once something has been
 * prayed and completed … that notification disappear"). A reminder's notification is for its
 * prayer; once that prayer is prayed (Complete pressed, or Pray along prayed to its end: both are
 * kept as the Prayed mark of ./completions.ts) the notification has done its work.
 *
 * Nothing is deleted. The bell's list (./store.ts) keeps every entry and this decides which are
 * still to pray, so "Mark as not prayed" brings an entry back exactly as it was (unread or read),
 * and the bell's red dot with it.
 *
 * One rule for the bell, Notification Center and a reminder that arrives while the app is open:
 * a notification is prayed once its prayer is marked prayed on the day it came, or after it came
 * (yesterday's reminder, prayed this morning). A notice for several prayers is prayed once all of
 * them are. Anything that is not one of the app's reminders is never hidden.
 */
import type { NotificationBehavior } from "expo-notifications";
import { useMemo } from "react";

import { civil } from "@/reminders/model";
import { deviceTimeZone } from "@/screens/time";
import { READINGS_SESSION, SESSION_ID, useCompletions, type Completion } from "./completions";
import { parseRequestId } from "./open";
import { useInbox, type InboxEntry } from "./store";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Pure and tested: the session a notification request is for (a reminder, or the readings). */
export function sessionOfRequest(requestId: string): string | null {
  const p = parseRequestId(requestId);
  return !p ? null : "readings" in p ? READINGS_SESSION : p.reminderId;
}

/** An entry's id is `<request id>@<civil day>` (src/inbox/feed.ts inboxId). */
function splitId(id: string): { request: string; day: string | null } {
  const at = id.lastIndexOf("@");
  if (at < 0) return { request: id, day: null };
  const day = id.slice(at + 1);
  return { request: id.slice(0, at), day: DAY.test(day) ? day : null };
}

/** Pure and tested: the session an entry of the bell is for; null for any other notice. */
export function sessionOf(e: Pick<InboxEntry, "id" | "reminderId">): string | null {
  if (typeof e.reminderId === "string" && SESSION_ID.test(e.reminderId)) return e.reminderId;
  return sessionOfRequest(splitId(e.id).request);
}

/** Pure and tested: the civil day an entry of the bell came on (its id's, else its time's). */
export function entryDay(e: Pick<InboxEntry, "id" | "firedAt">, tz?: string): string {
  return splitId(e.id).day ?? civil(new Date(e.firedAt), tz);
}

/** The Prayed marks by session, so a long list is read once, not once per entry. */
type Marks = ReadonlyMap<string, readonly Completion[]>;

function bySession(done: readonly Completion[]): Marks {
  const out = new Map<string, Completion[]>();
  for (const c of done) {
    const list = out.get(c.id);
    if (list) list.push(c);
    else out.set(c.id, [c]);
  }
  return out;
}

/** Was `session` marked prayed on `day`, or at or after the moment `since` (ms)? */
function prayedIn(marks: Marks, session: string, day: string | null, since: number): boolean {
  return (marks.get(session) ?? []).some(
    (c) =>
      (day !== null && c.date === day) || (Number.isFinite(since) && Date.parse(c.at) >= since),
  );
}

/** Pure and tested: has this entry's prayer been prayed (on the day it came, or since)? */
export function prayedFor(e: InboxEntry, done: readonly Completion[]): boolean {
  const session = sessionOf(e);
  if (!session) return false;
  return prayedIn(bySession(done), session, splitId(e.id).day, Date.parse(e.firedAt));
}

/** Pure and tested: the entries still to pray, in their order (the list itself when all are). */
export function stillToPray(
  entries: readonly InboxEntry[],
  done: readonly Completion[],
): readonly InboxEntry[] {
  if (!done.length || !entries.length) return entries;
  const marks = bySession(done);
  const left = entries.filter((e) => {
    const session = sessionOf(e);
    return !session || !prayedIn(marks, session, splitId(e.id).day, Date.parse(e.firedAt));
  });
  return left.length === entries.length ? entries : left;
}

/**
 * The bell's entries still to pray. Worked out once per change of either list: a selector that
 * returned a new array each time would draw the bell again for ever.
 */
export function useBellEntries(): readonly InboxEntry[] {
  const entries = useInbox((s) => s.entries);
  const done = useCompletions((s) => s.items);
  return useMemo(() => stillToPray(entries, done), [entries, done]);
}

/** How many of them the bell has not shown yet: its red dot is any, its value says how many. */
export function useUnreadToPray(): number {
  const entries = useBellEntries();
  return useMemo(() => entries.reduce((n, e) => (e.readAt ? n : n + 1), 0), [entries]);
}

/** What is read of a notification the system shows or delivers (expo-notifications' own). */
export type NoticeLike = {
  date?: unknown;
  request?: { identifier?: unknown; content?: { data?: unknown } | null } | null;
};

/** When a notification was delivered (ms; a system that reports seconds is read as seconds). */
export function deliveredAt(n: { date?: unknown }, now = Date.now()): number {
  const { date } = n;
  if (!(typeof date === "number" && Number.isFinite(date) && date > 0)) return now;
  return date < 1e11 ? date * 1000 : date;
}

/**
 * Pure and tested: the requests a notification is for: its own id, or, for one notice for several
 * prayers (src/reminders/model.ts together), theirs, as its data names them.
 */
export function noticeParts(n: NoticeLike): string[] {
  const data = n.request?.content?.data;
  const several =
    data && typeof data === "object" ? (data as { several?: unknown }).several : undefined;
  if (typeof several === "string" && several.trim()) return several.split(" ").filter(Boolean);
  const id = n.request?.identifier;
  return typeof id === "string" && id ? [id] : [];
}

/**
 * Pure and tested: has every prayer a notification is for been prayed, on the day it came or
 * since? False for one that is not one of the app's reminders: it is left as it is.
 */
export function noticePrayed(
  n: NoticeLike,
  done: readonly Completion[],
  tz?: string,
  now = Date.now(),
): boolean {
  const sessions = noticeParts(n).map(sessionOfRequest);
  if (!sessions.length || sessions.some((s) => s === null)) return false;
  const when = deliveredAt(n, now);
  const day = civil(new Date(when), tz);
  const marks = bySession(done);
  return sessions.every((s) => prayedIn(marks, s!, day, when));
}

const SHOW: NotificationBehavior = {
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: false,
};
const HIDE: NotificationBehavior = {
  shouldShowBanner: false,
  shouldShowList: false,
  shouldPlaySound: false,
  shouldSetBadge: false,
};

/**
 * A notification that arrives while the app is open (src/reminders/scheduler.ts gives this to the
 * system): shown, with its sound, unless every prayer it is for has been prayed today already. It
 * never throws and never waits: if anything at all fails, the reminder is shown, as before.
 * (With the app closed the system shows it without asking; the next launch or return clears it,
 * src/inbox/session.ts clearPrayed.)
 */
export function notificationBehavior(n: unknown): Promise<NotificationBehavior> {
  let prayed = false;
  try {
    prayed = noticePrayed(n as NoticeLike, useCompletions.getState().items, deviceTimeZone());
  } catch {
    prayed = false;
  }
  return Promise.resolve(prayed ? { ...HIDE } : { ...SHOW });
}
