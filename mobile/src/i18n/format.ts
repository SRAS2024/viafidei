/**
 * 1.4: dates, times and figures in the reader's language, decided at one place. Two of the
 * app's languages need more than their code:
 *
 * - Latin: Intl has none and fell back to English or to the phone's own language, so a Latin
 *   page said "Friday, December 11". The Church's own names stand here (as the website's
 *   today-words.ts has them); its figures and clock are the Holy See's, as Italy writes them.
 * - Tagalog: Intl calls it Filipino ("fil"); a phone that does not know the old code "tl"
 *   wrote these in its own language.
 *
 * Pure and tested (__tests__/polish-14-words.test.ts).
 */

/** The tag Intl knows a language of the app's by. */
export function intlTag(locale: string): string {
  if (locale === "tl") return "fil";
  return locale === "la" ? "it" : locale;
}

/** The days' names in Latin, Sunday first: in full, short ("Fer. VI") and as a column's head. */
const LATIN_WEEKDAYS = {
  long: [
    "Dominica",
    "Feria secunda",
    "Feria tertia",
    "Feria quarta",
    "Feria quinta",
    "Feria sexta",
    "Sabbato",
  ],
  short: ["Dom.", "Fer. II", "Fer. III", "Fer. IV", "Fer. V", "Fer. VI", "Sab."],
  narrow: ["D", "II", "III", "IV", "V", "VI", "S"],
} as const;

/** The months' names in Latin: after a day ("11 Decembris"), alone ("December") and short. */
const LATIN_MONTHS = {
  of: [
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
  ],
  alone: [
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
  ],
  short: [
    "Ian.",
    "Feb.",
    "Mar.",
    "Apr.",
    "Mai.",
    "Iun.",
    "Iul.",
    "Aug.",
    "Sep.",
    "Oct.",
    "Nov.",
    "Dec.",
  ],
} as const;

export type DateParts = Pick<Intl.DateTimeFormatOptions, "weekday" | "day" | "month" | "year">;

/** "Feria sexta, 11 Decembris 2026", "December 2026", "Fer. VI, 11 Dec.", "VI". */
function latinDate(date: Date, parts: DateParts): string {
  const weekday = parts.weekday ? LATIN_WEEKDAYS[parts.weekday][date.getDay()]! : null;
  const names =
    parts.month === "long"
      ? parts.day
        ? LATIN_MONTHS.of
        : LATIN_MONTHS.alone
      : LATIN_MONTHS.short;
  const rest = [
    parts.day ? String(date.getDate()) : null,
    parts.month ? names[date.getMonth()]! : null,
    parts.year ? String(date.getFullYear()) : null,
  ]
    .filter((p): p is string => p !== null)
    .join(" ");
  return [weekday, rest].filter(Boolean).join(", ");
}

/**
 * The first of a month, as these languages write it and a screen reader then says it ("le 1er
 * janvier", "il 1º gennaio", "1º de janeiro"): Intl gives the bare figure ("1 janvier").
 */
const FIRST_OF_THE_MONTH: Readonly<Record<string, string>> = { fr: "1er", it: "1º", pt: "1º" };

/** A day of the phone's own calendar, in the reader's language (its parts as Intl names them). */
export function formatLocalDate(date: Date, locale: string, parts: DateParts): string {
  if (locale === "la") return latinDate(date, parts);
  const text = new Intl.DateTimeFormat(intlTag(locale), parts).format(date);
  const first = FIRST_OF_THE_MONTH[locale];
  const named = parts.month === "long" || parts.month === "short";
  return first && named && parts.day && date.getDate() === 1
    ? text.replace(/(^|[^\d])0?1(?= )/u, `$1${first}`)
    : text;
}

/** A day of the week's name, Sunday 0: "Friday", "viernes", "Feria sexta", "금요일". */
export function weekdayLabel(
  weekday: number,
  locale: string,
  width: "long" | "short" | "narrow" = "long",
): string {
  // 4 January 2026 is a Sunday.
  return formatLocalDate(new Date(2026, 0, 4 + weekday, 12), locale, { weekday: width });
}

/** The year the engine is asked about, whatever the real one (a leap year: it has 29 February). */
const ASKED_YEAR = 2024;

/**
 * A day of the year, with its year when one is given: "January 1", "1 janvier", "11 Decembris
 * 1226". The engine is never asked about an old year: an iPhone counts the days before 1582
 * in the Julian calendar, and would move them.
 */
export function formatDayOfYear(
  day: { month: number; day: number; year?: number },
  locale: string,
): string {
  const date = new Date(ASKED_YEAR, day.month - 1, day.day, 12);
  const text = formatLocalDate(date, locale, {
    month: "long",
    day: "numeric",
    ...(day.year === undefined ? null : { year: "numeric" }),
  });
  return day.year === undefined ? text : text.replace(String(ASKED_YEAR), String(day.year));
}

const ENGLISH_MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/**
 * A date as the API writes it, which is always in English: "January 1", "16 December",
 * "October 4, 1226", "4 October 1226". Anything else ("Late June", "Christmas Eve") is null.
 */
export function parseEnglishDate(
  text: string,
): { month: number; day: number; year?: number } | null {
  const monthFirst = /^(\p{L}+) (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{3,4}))?$/u.exec(text.trim());
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)? (\p{L}+)(?:,? (\d{3,4}))?$/u.exec(text.trim());
  const name = monthFirst?.[1] ?? dayFirst?.[2];
  const day = Number(monthFirst?.[2] ?? dayFirst?.[1]);
  const year = monthFirst?.[3] ?? dayFirst?.[3];
  const month = name ? ENGLISH_MONTHS.indexOf(name.toLowerCase()) + 1 : 0;
  if (!month || !Number.isInteger(day) || day < 1) return null;
  // The month really has that day (29 February counts).
  if (new Date(ASKED_YEAR, month - 1, day, 12).getMonth() !== month - 1) return null;
  return { month, day, ...(year ? { year: Number(year) } : null) };
}

/** A figure as the reader's language writes it: "28,000", "28.000", "28 000", "0,4". */
export function formatNumber(
  n: number,
  locale: string,
  options: Intl.NumberFormatOptions = {},
): string {
  try {
    return new Intl.NumberFormat(intlTag(locale), options).format(n);
  } catch {
    return options.maximumFractionDigits === undefined
      ? String(n)
      : String(Number(n.toFixed(options.maximumFractionDigits)));
  }
}
