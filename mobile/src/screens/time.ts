import { addDays, dateOf, isDate, weekdayOf } from "@/i18n/civil";
import { formatCivil, type DateParts } from "@/i18n/format";

export { addDays };

/**
 * The phone's time zone (the API's default is New York; the reader's own day is what counts).
 * Read from the system each time (expo-localization), so a zone changed while the app runs
 * is seen at once; the JavaScript engine's own Intl zone is the fallback.
 */
export function deviceTimeZone(): string {
  try {
    // Required lazily so pure modules and tests never need the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const L = require("expo-localization") as typeof import("expo-localization");
    const tz = L.getCalendars?.()[0]?.timeZone;
    if (tz) return tz;
  } catch {
    // Not available: Intl below.
  }
  try {
    // eslint-disable-next-line no-restricted-syntax -- the zone's own name, nothing is put into words.
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

/** The calendar covers 1970-2099 (§4.6). */
export function inRange(date: string): boolean {
  return date >= "1970-01-01" && date <= "2099-12-31";
}

/**
 * Pure and tested: a day asked for in the Calendar's address (/calendar?date=2026-12-25), or
 * null when it is not a real civil date the calendar covers (then the Calendar opens on today).
 */
export function calendarDateParam(v: unknown): string | null {
  return isDate(v) && inRange(v) ? v : null;
}

/** A civil date in the reader's language, Latin and Tagalog too (1.4: src/i18n/format.ts). */
export function formatDate(
  date: string,
  locale: string,
  opts: DateParts = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  },
): string {
  try {
    return formatCivil(date, locale, opts);
  } catch {
    return date;
  }
}

/** The first day (Sunday 0 or Monday 1) of the week holding `date`. */
export function startOfWeek(date: string, weekStart: 0 | 1): string {
  return addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));
}

/** The seven dates of the week that starts on `start`. */
export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** A month as { y, m } (m 0–11) for a civil date. */
export function monthOf(date: string): { y: number; m: number } {
  return { y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)) - 1 };
}

/** The same day `n` months on, or that month's last day where it is shorter. */
export function addMonths(date: string, n: number): string {
  const { y, m } = monthOf(date);
  const same = addDays(dateOf(y, m + 1 + n, 1), Number(date.slice(8)) - 1);
  const last = dateOf(y, m + 2 + n, 0);
  return same < last ? same : last;
}

/** The day's number in its month, as a grid's cell and a strip's day show it. */
export function dayOfMonth(date: string): string {
  return String(Number(date.slice(8)));
}

/**
 * A month's grid: the days of the month in weeks starting on `weekStart`, with null for the
 * leading and trailing cells of other months.
 */
export function monthCells(y: number, m: number, weekStart: 0 | 1 = 0): (string | null)[] {
  const lead = (weekdayOf(dateOf(y, m + 1, 1)) - weekStart + 7) % 7;
  // The day before the next month's first is this month's last.
  const count = Number(dateOf(y, m + 2, 0).slice(8));
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(dateOf(y, m + 1, d));
  while (cells.length % 7) cells.push(null);
  return cells;
}
