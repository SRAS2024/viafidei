import { addDays, occursOn, type Reminder } from "./model";

/**
 * Pure and tested (1.2, My Content): where a prayer stands today.
 * - done: marked complete today;
 * - due: it comes round today (at `hour`:`minute`, whether that time is still ahead or past);
 * - later: not today; `date` is the next day it comes round (within four weeks);
 * - none: it never comes round in the next four weeks (cannot happen with a valid repeat).
 */
export type DayState =
  | { kind: "done" }
  | { kind: "due"; hour: number; minute: number }
  | { kind: "later"; date: string }
  | { kind: "none" };

export function dayState(
  r: Pick<Reminder, "hour" | "minute" | "repeat">,
  done: boolean,
  today: string,
): DayState {
  if (done) return { kind: "done" };
  if (occursOn(r.repeat, today)) return { kind: "due", hour: r.hour, minute: r.minute };
  for (let i = 1; i <= 28; i++) {
    const date = addDays(today, i);
    if (occursOn(r.repeat, date)) return { kind: "later", date };
  }
  return { kind: "none" };
}
