/**
 * Civil dates (YYYY-MM-DD), by the calendar's arithmetic alone: no zone is involved, so a date is
 * the same wherever the phone is.
 *
 * The engine (Hermes) keeps the zone the app started in for `new Date(y, m, d)`, `getDate()` and
 * their like, while the system and Intl follow the phone. After a flight the engine's today can be
 * yesterday or tomorrow, and a Date it made for one day is put into words as the day beside it. So
 * the app never asks the engine for a day or an hour: days are counted here, put into words in UTC
 * (format.ts), and what it is now, here, is asked for in the phone's zone by name
 * (src/reminders/model.ts and useToday.ts). eslint.config.js refuses the rest.
 */

/** A day of the week: 0 is Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The civil date of a year, a month (1-12) and a day, which may count on past the month's end. */
export function dateOf(year: number, month: number, day: number): string {
  const u = new Date(Date.UTC(year, month - 1, day, 12));
  return `${pad(u.getUTCFullYear(), 4)}-${pad(u.getUTCMonth() + 1)}-${pad(u.getUTCDate())}`;
}

/** Noon of a civil date in UTC: read with the getUTC… methods, and put into words in UTC, only. */
export function noonOf(date: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** `date` + `days`. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return dateOf(y, m, d + days);
}

/** The weekday of a civil date. */
export function weekdayOf(date: string): Weekday {
  return noonOf(date).getUTCDay() as Weekday;
}

/** Whole days from civil date `a` to civil date `b` (negative when b is earlier). */
export function daysFrom(a: string, b: string): number {
  return Math.round((noonOf(b).getTime() - noonOf(a).getTime()) / 86_400_000);
}

/** Whether `v` is a civil date that exists ("2026-02-30" does not). */
export function isDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && addDays(v, 0) === v;
}
