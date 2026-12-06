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
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

/** A civil date (YYYY-MM-DD) for a local Date. */
export function civilDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A local Date at noon for a civil date (noon: never shifted a day by a DST change). */
export function fromCivil(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}

export function addDays(date: string, n: number): string {
  const d = fromCivil(date);
  d.setDate(d.getDate() + n);
  return civilDate(d);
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
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return civilDate(fromCivil(v)) === v && inRange(v) ? v : null;
}

/** Latin and Tagalog dates are written in English (Intl has no Latin month names). */
export function formatDate(
  date: string,
  locale: string,
  opts: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  },
): string {
  const tag = locale === "la" ? "en" : locale;
  try {
    return new Intl.DateTimeFormat(tag, opts).format(fromCivil(date));
  } catch {
    return date;
  }
}

/** The first day (Sunday 0 or Monday 1) of the week holding `date`. */
export function startOfWeek(date: string, weekStart: 0 | 1): string {
  const d = fromCivil(date);
  const back = (d.getDay() - weekStart + 7) % 7;
  return addDays(date, -back);
}

/** The seven dates of the week that starts on `start`. */
export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** A month as { y, m } (m 0–11) for a civil date. */
export function monthOf(date: string): { y: number; m: number } {
  const d = fromCivil(date);
  return { y: d.getFullYear(), m: d.getMonth() };
}

/**
 * A month's grid: the days of the month in weeks starting on `weekStart`, with null for the
 * leading and trailing cells of other months.
 */
export function monthCells(y: number, m: number, weekStart: 0 | 1 = 0): (string | null)[] {
  const first = new Date(y, m, 1, 12);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const count = new Date(y, m + 1, 0, 12).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(civilDate(new Date(y, m, d, 12)));
  while (cells.length % 7) cells.push(null);
  return cells;
}
