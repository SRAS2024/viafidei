import { addDays, comesRound, hasEnded, type Reminder } from "./model";

/**
 * Pure and tested (1.2, My Content): where a prayer stands today.
 * - done: marked complete today;
 * - due: it comes round today (at `hour`:`minute`, whether that time is still ahead or past);
 * - later: not today; `date` is the next day it comes round (within four weeks);
 * - ended: a novena whose nine days are over; `date` was the last of them;
 * - none: it does not come round in the next four weeks.
 */
export type DayState =
  | { kind: "done" }
  | { kind: "due"; hour: number; minute: number }
  | { kind: "later"; date: string }
  | { kind: "ended"; date: string }
  | { kind: "none" };

export function dayState(
  r: Pick<Reminder, "hour" | "minute" | "repeat" | "until">,
  done: boolean,
  today: string,
): DayState {
  if (done) return { kind: "done" };
  if (r.until !== undefined && hasEnded({ until: r.until }, today))
    return { kind: "ended", date: r.until };
  if (comesRound(r, today)) return { kind: "due", hour: r.hour, minute: r.minute };
  for (let i = 1; i <= 28; i++) {
    const date = addDays(today, i);
    if (comesRound(r, date)) return { kind: "later", date };
  }
  return { kind: "none" };
}
