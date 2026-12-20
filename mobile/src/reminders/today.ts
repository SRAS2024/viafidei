import { addDays, at, civil, comesRound, hasEnded, type Reminder } from "./model";

/**
 * Pure and tested (1.2, My Content): where a prayer stands today.
 * - done: marked complete today;
 * - due: it comes round today (at `hour`:`minute`, whether that time is still ahead or past);
 * - tomorrow (1.5 round 7): added today after its time had passed, it first comes tomorrow;
 * - later: not today; `date` is the next day it comes round (within four weeks);
 * - ended: a novena whose nine days are over; `date` was the last of them;
 * - none: it does not come round in the next four weeks.
 */
export type DayState =
  | { kind: "done" }
  | { kind: "due"; hour: number; minute: number }
  | { kind: "tomorrow"; hour: number; minute: number }
  | { kind: "later"; date: string }
  | { kind: "ended"; date: string }
  | { kind: "none" };

/** A reminder the person added: "rem-" and the moment it was made, in base 36 (ms). */
const MADE = /^rem-([0-9a-z]{8})$/;
/** 2024-01-01: no reminder was made before (an id that only looks like one says nothing). */
const MADE_SINCE = 1_704_067_200_000;

/**
 * Pure and tested (1.5 round 7, iOS final F6): the moment a reminder the person added was made,
 * as its id says (the reminder editor and Pray this daily name it so); null for one whose id says
 * nothing of it (the Hours, a moment of the readings).
 */
export function madeAt(id: string): number | null {
  const m = MADE.exec(id);
  if (!m) return null;
  const ms = parseInt(m[1]!, 36);
  return Number.isFinite(ms) && ms >= MADE_SINCE ? ms : null;
}

/**
 * Pure and tested (1.5 round 7, iOS final F6): whether the reminder was added today after its
 * time today had passed. Its first notification is then tomorrow's (comingTimes never schedules
 * a time already past), so the card names that, not "Due today".
 */
export function madeAfterItsTime(
  r: Pick<Reminder, "id" | "hour" | "minute">,
  today: string,
  tz?: string,
): boolean {
  const made = madeAt(r.id);
  if (made === null || civil(new Date(made), tz) !== today) return false;
  return made > at(today, r.hour, r.minute, tz).getTime();
}

export function dayState(
  r: Pick<Reminder, "hour" | "minute" | "repeat" | "until">,
  done: boolean,
  today: string,
  /** Added today after its time (madeAfterItsTime): today does not count as one of its days. */
  madeLate = false,
): DayState {
  if (done) return { kind: "done" };
  if (r.until !== undefined && hasEnded({ until: r.until }, today))
    return { kind: "ended", date: r.until };
  const todays = comesRound(r, today);
  if (todays && !madeLate) return { kind: "due", hour: r.hour, minute: r.minute };
  for (let i = 1; i <= 28; i++) {
    const date = addDays(today, i);
    if (!comesRound(r, date)) continue;
    // Today was one of its days, but its time had gone by when it was added.
    if (todays && i === 1) return { kind: "tomorrow", hour: r.hour, minute: r.minute };
    return { kind: "later", date };
  }
  return { kind: "none" };
}
