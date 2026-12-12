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

/** The months in the genitive a Latin date takes ("8 Maii 2027"). */
export const LATIN_DATE_MONTHS = [
  "Ianuarii",
  "Februarii",
  "Martii",
  "Aprilis",
  "Maii",
  "Iunii",
  "Iulii",
  "Augusti",
  "Septembris",
  "Octobris",
  "Novembris",
  "Decembris",
] as const;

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

/**
 * A day as the reader writes it: "December 10, 2026", "10 de diciembre de 2026",
 * "10 Decembris 2026"; with `style` "medium", "Dec 10, 2026". A time zone says which day a
 * moment falls on ("UTC" for a calendar date kept as midnight UTC); without one it is the
 * zone of whoever is asking.
 */
export function dayInWords(
  day: Date,
  locale: string,
  { style = "long", timeZone }: { style?: "long" | "medium"; timeZone?: string } = {},
): string {
  if (locale === "la") {
    const parts = new Intl.DateTimeFormat("en", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone,
    }).formatToParts(day);
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return `${part("day")} ${LATIN_DATE_MONTHS[part("month") - 1]} ${part("year")}`;
  }
  try {
    return new Intl.DateTimeFormat(INTL_TAG[locale] ?? locale, {
      dateStyle: style,
      timeZone,
    }).format(day);
  } catch {
    return day.toISOString().slice(0, 10);
  }
}
