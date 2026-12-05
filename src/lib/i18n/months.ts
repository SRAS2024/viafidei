/**
 * The twelve month names in a site language, January first, as a list of choices shows
 * them (the stand-alone form: Polish "styczeń", not the "stycznia" of a date). Intl has no
 * Latin, so Latin's are written out; every other site language comes from Intl.
 */
const LATIN_MONTHS = [
  "Ianuarius",
  "Februarius",
  "Martius",
  "Aprilis",
  "Maius",
  "Iunius",
  "Iulius",
  "Augustus",
  "September",
  "October",
  "November",
  "December",
] as const;

const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Intl's tag for a site language whose own code Intl reads differently. */
const INTL_TAG: Readonly<Record<string, string>> = { tl: "fil", zh: "zh-Hans" };

export function monthNames(locale: string): string[] {
  if (locale === "la") return [...LATIN_MONTHS];
  try {
    const format = new Intl.DateTimeFormat(INTL_TAG[locale] ?? locale, {
      month: "long",
      timeZone: "UTC",
    });
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2000, i, 1))));
  } catch {
    return [...ENGLISH_MONTHS];
  }
}
