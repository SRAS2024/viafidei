import { datePartsInWords, LATIN_DATE_MONTHS } from "./months";

/** A day that some year has: February's 29th is one, its 30th is not. Months count from 1. */
export function isDayOfYear(month: number, day: number): boolean {
  if (![month, day].every(Number.isInteger) || month < 1 || month > 12 || day < 1) return false;
  return new Date(Date.UTC(2000, month - 1, day)).getUTCDate() === day;
}

/**
 * A day of the year without its year ("December 12", "12 de diciembre", "12월 12일",
 * "12 Decembris"), and the same with "{year}" in the place a year takes, for a page that
 * learns the year later. Months count from 1, and February has its 29th.
 */
export function dayOfYear(
  month: number,
  day: number,
  locale: string,
): { day: string; withYear: string } {
  if (locale === "la") {
    const latin = `${day} ${LATIN_DATE_MONTHS[month - 1]}`;
    return { day: latin, withYear: `${latin} {year}` };
  }
  const date = new Date(Date.UTC(2000, month - 1, day));
  const written = (options: Intl.DateTimeFormatOptions) =>
    datePartsInWords(date, locale, { ...options, month: "long", day: "numeric", timeZone: "UTC" })
      .map((part) => (part.type === "year" ? "{year}" : part.value))
      .join("");
  return { day: written({}), withYear: written({ year: "numeric" }) };
}
