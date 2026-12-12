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
 * The days of the week in Latin, Sunday first: the Church's own names, as the Roman calendar
 * numbers the days, in the ablative of the day something falls on ("Sabbato vespere", on
 * Saturday evening). Intl has no Latin, and would write an English weekday on a Latin page.
 */
export const LATIN_WEEKDAYS = [
  "Dominica",
  "Feria secunda",
  "Feria tertia",
  "Feria quarta",
  "Feria quinta",
  "Feria sexta",
  "Sabbato",
] as const;

/**
 * The first of a month, as these languages write it and a screen reader then says it
 * ("1er décembre", "1º gennaio", "1º de janeiro"). Intl gives the bare figure.
 */
const FIRST_OF_THE_MONTH: Readonly<Record<string, string>> = { fr: "1er", it: "1º", pt: "1º" };

/** The parts of a date whose month is written as a word, each as the reader writes it. */
export function datePartsInWords(
  day: Date,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatPart[] {
  const parts = new Intl.DateTimeFormat(INTL_TAG[locale] ?? locale, options).formatToParts(day);
  const first = FIRST_OF_THE_MONTH[locale];
  if (!first) return parts;
  return parts.map((part) =>
    part.type === "day" && part.value === "1" ? { ...part, value: first } : part,
  );
}

/** A date whose month is written as a word, as the reader writes it. */
export function dateInWords(day: Date, locale: string, options: Intl.DateTimeFormatOptions) {
  return datePartsInWords(day, locale, options)
    .map((part) => part.value)
    .join("");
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
    return dateInWords(day, locale, { dateStyle: style, timeZone });
  } catch {
    return day.toISOString().slice(0, 10);
  }
}

/**
 * A calendar date (midnight UTC) with its weekday: "Sunday, May 9, 2027",
 * "dimanche 9 mai 2027", "Dominica, 9 Maii 2027".
 */
export function weekdayAndDay(day: Date, locale: string): string {
  if (locale === "la") {
    return `${LATIN_WEEKDAYS[day.getUTCDay()]}, ${dayInWords(day, locale, { timeZone: "UTC" })}`;
  }
  return dateInWords(day, locale, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
