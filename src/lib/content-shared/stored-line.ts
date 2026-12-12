import type { Locale } from "@/lib/i18n/locales";
import { colon } from "@/lib/i18n/typography";

/**
 * The one line kept with an entry ("Priest · Doctor of the Church — Angelic Doctor · Feast
 * January 28") as a page shows it. The stored line has a dash before the part that explains
 * the one before it, and the installed apps find a Doctor's title by that dash, so it is
 * stored and answered so. On a page a colon says the same, and no voice reads a dash aloud.
 * `locale` is the language the line is in; a line not translated is English.
 */
export function shownLine(stored: string, locale?: Locale): string {
  return stored.replace(/\s+—\s+/gu, colon(locale));
}
