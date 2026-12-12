/**
 * The days a member prayed, in the app API (docs/api-v1.md §7.10): the change an app sends,
 * and which of the dates it adds are kept. The dates travel in the body, never in the
 * address, which the host keeps with each request.
 */
import { z } from "zod";

import { civilDate, parseCivilDate } from "@/lib/content-shared/liturgical-calendar";
import type { PrayerDaysChange } from "@/lib/data/prayer-days";

import { todayIn } from "./today";

/** The most dates in each list of one change; two full lists fit the 16 KB a body may hold. */
export const PRAYER_DAYS_PER_LIST = 400;

/** A day older than this is not added. */
export const PRAYER_DAY_MAX_AGE_DAYS = 400;

/** The first time zone on earth to reach a new date (UTC+14). */
const FIRST_ZONE_TO_TURN = "Pacific/Kiritimati";

const DAY_MS = 24 * 60 * 60 * 1000;

const EXPECTED = "Expected a real date, YYYY-MM-DD, between 1970-01-01 and 2099-12-31.";

const DAYS = z
  .array(
    z.string({ message: EXPECTED }).refine((raw) => parseCivilDate(raw) !== null, EXPECTED),
    { message: "Expected a list of dates." },
  )
  .max(PRAYER_DAYS_PER_LIST, `At most ${PRAYER_DAYS_PER_LIST} dates.`)
  .optional()
  .default([]);

/** `{ clear?, remove?, add? }`, done in that order. */
export const PRAYER_DAYS_CHANGE = z.object({
  clear: z.boolean({ message: "Expected true or false." }).optional().default(false),
  remove: DAYS,
  add: DAYS,
});

/** The dates a member can have prayed on: from 400 days ago to today wherever it is latest. */
function addable(now: Date): (day: string) => boolean {
  const latest = todayIn(FIRST_ZONE_TO_TURN, now);
  const oldest = new Date(civilDate(latest).getTime() - PRAYER_DAY_MAX_AGE_DAYS * DAY_MS)
    .toISOString()
    .slice(0, 10);
  return (day) => day >= oldest && day <= latest;
}

/**
 * The change as it is stored: each date once. A date to add that has not come anywhere yet
 * (a phone with a wrong clock), or is more than 400 days old, is left out without an error,
 * so it never stops the rest from being saved.
 */
export function prayerDaysChange(
  sent: z.infer<typeof PRAYER_DAYS_CHANGE>,
  now: Date = new Date(),
): PrayerDaysChange {
  const dates = (days: readonly string[]) => [...new Set(days)].map(civilDate);
  return {
    clear: sent.clear,
    remove: dates(sent.remove),
    add: dates(sent.add.filter(addable(now))),
  };
}
