import { addDays, at, civil, daysFrom } from "@/reminders/model";

/**
 * The prayer streak's rule (1.4, design D6), pure and tested: no React, no storage, no clock of
 * its own. It works on civil dates (YYYY-MM-DD) only, so a day of 23 or 25 hours cannot break it.
 *
 * - `today`: the date now in the phone's zone.
 * - `there`: the date now in the zone of this phone's last recorded prayer (today where there is
 *   none). It carries a traveller over the date line.
 * - The streak is the run of days prayed that ends at the latest one (L). It is alive while L is
 *   at most one day before `today` or before `there`: until 11:59 PM of the day after L, in
 *   whichever of the two zones that comes later.
 */

/** Profile shows the streak from this many days in a row. */
export const STREAK_SHOWN_FROM = 2;
/** The most dates the account takes in one list of a change (docs/api-v1.md §7.10). */
export const DAYS_PER_CALL = 400;
/** The account keeps the days of a streak this long after the last one it heard of (§7.10). */
export const ACCOUNT_KEEPS_DAYS = 60;
/** The longest the date goes unlooked at while the streak is on the screen. */
export const LOOK_MS = 60_000;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A day the account can keep: a real date of the years the calendar covers. One date that is
 * not would have a whole change refused, so nothing else is ever kept or sent.
 */
export function isPrayerDay(v: unknown): v is string {
  return (
    typeof v === "string" &&
    DATE.test(v) &&
    v >= "1970-01-01" &&
    v <= "2099-12-31" &&
    addDays(v, 0) === v
  );
}

/** The days among `raw` that can be kept, each once, newest first. */
export function cleanDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(isPrayerDay))].sort().reverse();
}

/** The days of the streak now running, newest first; none once it has ended. */
export function runOf(days: readonly string[], today: string, there: string = today): string[] {
  const prayed = new Set(days);
  // Later than tomorrow, and than the day it is where this phone last prayed: only a clock that
  // was wrong makes such a day, and it does not count.
  const tomorrow = addDays(today, 1);
  const limit = there > tomorrow ? there : tomorrow;
  let last: string | null = null;
  for (const d of prayed) if (d <= limit && (last === null || d > last)) last = d;
  if (last === null || (daysFrom(last, today) > 1 && daysFrom(last, there) > 1)) return [];
  const run: string[] = [];
  for (let d = last; prayed.has(d); d = addDays(d, -1)) run.push(d);
  return run;
}

/** How many days in a row have been prayed, up to the latest; 0 once the streak has ended. */
export function streakOf(days: readonly string[], today: string, there: string = today): number {
  return runOf(days, today, there).length;
}

/**
 * The days of the streak running here (`run`) that the account has let go. It last heard of the
 * streak so long ago (two months of daily prayer on a phone that was offline, or while the
 * Agreement waited) that its clean-up took them for an ended streak's; they are sent again.
 * Anything else the account lacks (`kept` is what it has) was taken back or erased on another
 * phone, and is not brought back.
 */
export function letGoByAccount(
  run: readonly string[],
  waits: (day: string) => boolean,
  kept: readonly string[],
  today: string,
): string[] {
  const heard = run.filter((d) => !waits(d));
  if (!heard.length || daysFrom(heard[0]!, today) < ACCOUNT_KEEPS_DAYS) return [];
  const has = new Set(kept);
  return heard.filter((d) => !has.has(d));
}

/**
 * The days a prayer prayed now adds: today, and
 * - the day before, when the prayer began then (`startedOn`: a Rosary begun at 11:50 PM is not
 *   lost);
 * - the days flying west over the date line skipped, while the streak is alive where this phone
 *   last prayed: it is still `there` at home, so no day was missed. Never more than two, as two
 *   zones are never more than 26 hours apart.
 */
export function datesToRecord(
  days: readonly string[],
  today: string,
  there: string = today,
  startedOn: string | null = null,
): string[] {
  const out = [today];
  const before = addDays(today, -1);
  if (startedOn === before) out.push(before);
  if (there < today && (days.includes(there) || days.includes(addDays(there, -1)))) {
    for (let d = before; d >= there; d = addDays(d, -1)) {
      if (!days.includes(d) && !out.includes(d)) out.push(d);
    }
  }
  return out;
}

/**
 * The next midnight in `tz` (ms). Where the clock changes at midnight itself (Santiago, Havana,
 * Cairo, Beirut) the wall time 00:00 can be missing, and the answer an hour early: a moment that
 * has already passed is a minute from now instead, and the date is looked at again then.
 */
export function nextMidnight(now: number, tz: string): number {
  const midnight = at(addDays(civil(new Date(now), tz), 1), 0, 0, tz).getTime();
  return midnight > now ? midnight : now + LOOK_MS;
}

/**
 * How long until the date is looked at again (ms): until the nearest midnight of `zones`, at
 * most a minute (so a zone or a clock changed meanwhile is seen too), and never at once.
 */
export function untilNextLook(now: number, zones: readonly string[]): number {
  const left = Math.min(LOOK_MS, ...zones.map((tz) => nextMidnight(now, tz) - now));
  return Math.max(left, 250);
}
