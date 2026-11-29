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
