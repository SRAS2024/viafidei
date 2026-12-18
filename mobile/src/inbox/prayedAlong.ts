/**
 * Pray along prayed to its end marks the prayer prayed, as Complete does (1.5 decision: a bell
 * entry disappears once its prayer is prayed that day, by Complete or by finishing Pray along).
 * Its notifications leave the bell and Notification Center, Saved says "Prayed today", and "Mark
 * as not prayed" takes it back.
 *
 * Which of the member's prayers it was (sessionPrayedAlong):
 * - the reminder whose page it was begun on, when that page was opened from it (`?session=`),
 *   or none when that one is marked prayed already;
 * - else the reminder of that prayer that comes round today nearest in time to now, not prayed
 *   today yet: prayed at 6:50 AM it is the 7:00 AM reminder's; at 5:55 PM, the 6:00 PM one's,
 *   not the morning's;
 * - a prayer of no reminder today: the one whose notification still waits in the bell.
 *
 * The player is only watched, through its own store (src/audio usePlayer): the engine is not
 * touched, and nothing here may slow, stop or change a prayer, so nothing waits, nothing is said
 * (the player says the prayer has ended) and nothing throws. The end is seen the moment it comes,
 * also behind the lock screen, as the streak sees it (src/streak/record.ts watchPrayAlong).
 */
import { usePlayer, type Snapshot } from "@/audio";
import { pathForTarget, targetFromKey, useNowPrayingStore } from "@/audio/nowPraying";
import { at, civil, comesRound, pathFor, type Reminder } from "@/reminders/model";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { isDone, SESSION_ID, useCompletions, type Completion } from "./completions";
import { markPrayedAlong } from "./session";
import { useInbox, type InboxEntry } from "./store";
import { sessionOf, stillToPray } from "./visible";

/** Pure and tested: a page as reminders name it: no query, no trailing slash, its slug read. */
export function plainPage(path: string): string {
  const bare = (path.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
  try {
    return decodeURIComponent(bare);
  } catch {
    return bare;
  }
}

/** A target's key without the language it is prayed in: the same prayer, whatever its language. */
function prayerOf(key: string): string {
  return key.split("|").slice(0, 4).join("|");
}

/**
 * Pure and tested: the session a prayer prayed along to its end marks prayed, or null (none of
 * the member's prayers is that one). `pages`: the pages the prayer is (its own, and the one it
 * was begun on); `startedIn`: the session whose page it was begun on, if it was.
 */
export function sessionPrayedAlong(p: {
  pages: readonly string[];
  reminders: readonly Reminder[];
  entries: readonly InboxEntry[];
  done: readonly Completion[];
  now: Date;
  tz?: string;
  startedIn?: string | null;
}): string | null {
  const pages = new Set(p.pages.map(plainPage));
  const today = civil(p.now, p.tz);
  const open = p.reminders.filter(
    (r) =>
      r.enabled &&
      SESSION_ID.test(r.id) &&
      pages.has(plainPage(pathFor(r))) &&
      !isDone(p.done, r.id, today),
  );
  if (!open.length) return null;
  // Begun on its own session's page: that session's, or nobody's when it is marked prayed
  // already (Complete pressed first): the evening's Rosary is not the morning's.
  const begunOn = p.startedIn ? p.reminders.find((r) => r.id === p.startedIn) : undefined;
  if (begunOn && pages.has(plainPage(pathFor(begunOn)))) {
    return open.includes(begunOn) ? begunOn.id : null;
  }
  const t = p.now.getTime();
  const todays = open
    .filter((r) => comesRound(r, today))
    .map((r) => {
      const moment = at(today, r.hour, r.minute, p.tz).getTime();
      return { id: r.id, far: Math.abs(moment - t), came: moment <= t };
    })
    // Nearest first; of two as near, the one that has come.
    .sort((a, b) => a.far - b.far || Number(b.came) - Number(a.came));
  if (todays[0]) return todays[0].id;
  const ids = new Set(open.map((r) => r.id));
  const waiting = stillToPray(p.entries, p.done).find((e) => ids.has(sessionOf(e) ?? ""));
  return waiting ? sessionOf(waiting) : null;
}

/** The session page in front (its Complete button is drawn while it is focused). */
let inFront: { session: string; token: object } | null = null;

/**
 * A prayer's page opened as the session `session` is in front until the returned function is
 * called (src/inbox/SessionComplete.tsx, while its page is focused): Pray along begun there is
 * that session's.
 */
export function noteSessionInFront(session: string): () => void {
  if (!SESSION_ID.test(session)) return () => undefined;
  const token = {};
  inFront = { session, token };
  return () => {
    if (inFront?.token === token) inFront = null;
  };
}

/** The pages of the prayer `key` names: its own, and the one it was begun on (a devotion's). */
function pagesOf(key: string): string[] {
  const target = targetFromKey(key);
  const own = target ? pathForTarget(target) : null;
  const origin = useNowPrayingStore.getState().origin;
  const begunOn = origin && prayerOf(origin.key) === prayerOf(key) ? origin.path : null;
  return [own, begunOn].filter((x): x is string => typeof x === "string" && x.length > 0);
}

/** The prayer `key` was prayed to its end now: its session, if any, is marked prayed. */
function prayedToTheEnd(key: string, startedIn: string | null): void {
  const now = new Date();
  const id = sessionPrayedAlong({
    pages: pagesOf(key),
    reminders: useReminders.getState().items,
    entries: useInbox.getState().entries,
    done: useCompletions.getState().items,
    now,
    tz: deviceTimeZone(),
    startedIn,
  });
  if (id) markPrayedAlong(id, now);
}

/**
 * The listener that watches the player for a prayer reaching its end. A prayer begins when the
 * player goes into "preparing" for it (taken up again after a pause while preparing, it is the
 * same prayer); "finished" comes only once every line has been prayed, and the player says it
 * again when the speed is changed afterwards, so only the change into it counts.
 */
export function watchPrayedAlong(): (s: Pick<Snapshot, "key" | "state">) => void {
  let state: Snapshot["state"] = "idle";
  let begun: { prayer: string; session: string | null } | null = null;
  return (s) => {
    try {
      const was = state;
      state = s.state;
      if (was === state || !s.key) return;
      if (state === "preparing") {
        const resumed = was === "paused" && begun?.prayer === prayerOf(s.key);
        if (!resumed) begun = { prayer: prayerOf(s.key), session: inFront?.session ?? null };
      } else if (state === "finished") {
        const startedIn = begun?.prayer === prayerOf(s.key) ? begun.session : null;
        begun = null;
        prayedToTheEnd(s.key, startedIn);
      }
    } catch {
      // Not marked; the prayer has ended as it would have.
    }
  };
}

let watching = false;

/** Once per run (src/inbox/feed.ts startInbox): the app's one player is watched from now on. */
export function startPrayedAlong(): void {
  if (watching) return;
  watching = true;
  try {
    const seen = watchPrayedAlong();
    usePlayer.subscribe((s) => seen(s));
  } catch {
    // Not watched: Complete still marks a prayer prayed.
  }
}
