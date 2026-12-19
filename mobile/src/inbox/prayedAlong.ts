/**
 * Pray along prayed to its end marks the prayer prayed, as Complete does (1.5 decision: a bell
 * entry disappears once its prayer is prayed that day, by Complete or by finishing Pray along).
 * Its notifications leave the bell and Notification Center, Saved says "Prayed today", and "Mark
 * as not prayed" takes it back.
 *
 * Which of the member's prayers it was (sessionPrayedAlong). 1.5 review (owner, INBOX-1): only the
 * latest of that prayer's reminders whose time today has already come and that is still to pray;
 * never one still to come today, which still comes and shows (the Angelus at 6, 12 and 18 prayed
 * along at 10:00 is the 6 o'clock one's; the Chaplet at 3 PM prayed along at 8:00 is nobody's):
 * - the reminder whose page it was begun on, when that page was opened from it (`?session=`),
 *   once its time today has come; none when it is marked prayed already, or still to come;
 * - else the latest reminder of that prayer whose time today has come, not prayed today yet:
 *   prayed at 12:30 it is the 7:00 AM reminder's, at 6:30 PM the 6:00 PM one's; at 6:50 AM,
 *   before both, nobody's;
 * - a prayer of no reminder that has come today: the one whose notification still waits in the
 *   bell, unless that reminder comes again later today.
 * Complete on a reminder's own page is the member's own choice for that one reminder: pressed
 * before its time, its notice that day is not shown (src/inbox/visible.ts).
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
  const t = p.now.getTime();
  const moment = (r: Reminder) => at(today, r.hour, r.minute, p.tz).getTime();
  /** It comes round today and its time has not come yet: marked now, it would not show. */
  const ahead = (r: Reminder) => comesRound(r, today) && moment(r) > t;
  // Begun on its own session's page: that session's once its time has come, or nobody's when it
  // is marked prayed already (Complete pressed first) or still to come: the evening's Rosary is
  // not the morning's, and an evening's reminder still comes.
  const begunOn = p.startedIn ? p.reminders.find((r) => r.id === p.startedIn) : undefined;
  if (begunOn && pages.has(plainPage(pathFor(begunOn)))) {
    return open.includes(begunOn) && !ahead(begunOn) ? begunOn.id : null;
  }
  // The latest whose time today has come.
  const came = open
    .filter((r) => comesRound(r, today) && moment(r) <= t)
    .sort((a, b) => moment(b) - moment(a));
  if (came[0]) return came[0].id;
  // None has come today: the one still waiting in the bell, if it does not come later today.
  const ids = new Set(open.filter((r) => !ahead(r)).map((r) => r.id));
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
