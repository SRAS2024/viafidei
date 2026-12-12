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
import { addDays, dateOf, noonOf } from "./civil";

/** The tag Intl knows a language of the app's by. */
export function intlTag(locale: string): string {
  if (locale === "tl") return "fil";
  return locale === "la" ? "it" : locale;
}

/** A name begins with a capital, where its first word is written small inside a sentence ("mayo"). */
export function capitalised(text: string, locale: string): string {
  const [first = ""] = text;
  return `${first.toLocaleUpperCase(intlTag(locale))}${text.slice(first.length)}`;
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
  const weekday = parts.weekday ? LATIN_WEEKDAYS[parts.weekday][date.getUTCDay()]! : null;
  const names =
    parts.month === "long"
      ? parts.day
        ? LATIN_MONTHS.of
        : LATIN_MONTHS.alone
      : LATIN_MONTHS.short;
  const rest = [
    parts.day ? String(date.getUTCDate()) : null,
    parts.month ? names[date.getUTCMonth()]! : null,
    parts.year ? String(date.getUTCFullYear()) : null,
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

const formats = new Map<string, Intl.DateTimeFormat>();
/** Tests only: one that stands in for Intl begins and ends with no format made. */
export function forgetFormats(): void {
  formats.clear();
}

/**
 * A moment in UTC, in the reader's language: how a civil date (its noon, noonOf) and a time of day
 * are put into words, whatever zone the phone and the engine are in. Each format is made once
 * (Android looks the zone's name up in its whole list every time one is made).
 */
export function wordsInUtc(
  moment: Date,
  locale: string,
  options: DateParts | { hour: "numeric"; minute: "2-digit" },
): string {
  const tag = intlTag(locale);
  const key = `${tag} ${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) {
    // eslint-disable-next-line no-restricted-syntax -- in UTC: no zone of the phone is asked for.
    format = new Intl.DateTimeFormat(tag, { ...options, timeZone: "UTC" });
    formats.set(key, format);
  }
  return format.format(moment);
}

/** A civil date (YYYY-MM-DD) in the reader's language (its parts as Intl names them). */
export function formatCivil(date: string, locale: string, parts: DateParts): string {
  const noon = noonOf(date);
  if (locale === "la") return latinDate(noon, parts);
  const text = wordsInUtc(noon, locale, parts);
  const first = FIRST_OF_THE_MONTH[locale];
  const named = parts.month === "long" || parts.month === "short";
  return first && named && parts.day && noon.getUTCDate() === 1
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
  return formatCivil(addDays("2026-01-04", weekday), locale, { weekday: width });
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
  const text = formatCivil(dateOf(ASKED_YEAR, day.month, day.day), locale, {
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
  if (noonOf(dateOf(ASKED_YEAR, month, day)).getUTCMonth() !== month - 1) return null;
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

/** A figure in Roman numerals ("XXXIV"), as several languages number the Church's weeks. */
export function romanNumeral(n: number): string {
  const steps: readonly (readonly [number, string])[] = [
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let rest = n;
  let out = "";
  for (const [value, sign] of steps) {
    while (rest >= value) {
      out += sign;
      rest -= value;
    }
  }
  return out;
}

const CHINESE_FIGURES = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

/** A figure from 1 to 99 in Chinese ("二", "十二", "三十四"). */
function chineseNumeral(n: number): string {
  const tens = Math.floor(n / 10);
  return `${tens > 1 ? CHINESE_FIGURES[tens] : ""}${tens ? "十" : ""}${CHINESE_FIGURES[n % 10]}`;
}

/** The first ten in Filipino, with the linker that joins each to its noun. */
const FILIPINO_ORDINALS = [
  "Unang",
  "Ikalawang",
  "Ikatlong",
  "Ikaapat na",
  "Ikalimang",
  "Ikaanim na",
  "Ikapitong",
  "Ikawalong",
  "Ikasiyam na",
  "Ikasampung",
];

/**
 * A week's or a day's place in a season, as the language numbers it beside its noun: "2nd",
 * "II" (domingo), "2e" (dimanche), "1re" (semaine), "2." (Sonntag), "2º" (domingo), "Ikalawang"
 * (Linggo), "2" (제2주일), "二" (第二主日). `gender` is the noun's, where a language asks it.
 */
export function ordinalLabel(n: number, locale: string, gender: "m" | "f" = "m"): string {
  switch (locale) {
    case "fr":
      return n === 1 ? (gender === "f" ? "1re" : "1er") : `${n}e`;
    case "pt":
      return `${n}${gender === "f" ? "ª" : "º"}`;
    case "es":
    case "it":
    case "la":
    case "vi":
      return romanNumeral(n);
    case "de":
    case "pl":
      return `${n}.`;
    case "tl":
      return FILIPINO_ORDINALS[n - 1] ?? `Ika-${n}`;
    case "ko":
      return String(n);
    case "zh":
      return chineseNumeral(n);
    default: {
      const teen = n % 100 > 10 && n % 100 < 14;
      return `${n}${(!teen && ["th", "st", "nd", "rd"][n % 10]) || "th"}`;
    }
  }
}
