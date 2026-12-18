import type { Locale } from "./locales";

/**
 * Each language's own punctuation, put into every word of the dictionaries at one place
 * (./dictionaries), whichever file a word stands in. A straight apostrophe typed in one
 * sentence so never stands beside a curly one in the next, and no French line begins with
 * a colon.
 *
 * - French: ’ for the apostrophe; a space that a line never breaks at before : ; ! ? and
 *   inside « ».
 * - Italian: ’ between letters and after the last one ("l’ora", "un po’").
 * - Every other language but English: ’ for an apostrophe between two letters. English keeps
 *   its straight one, the same on every page.
 * - Korean: ‘ ’ and “ ” for straight quotation marks.
 * - Chinese: full-width punctuation between Chinese words.
 * - Every language: a figure and its unit are never parted ("5 min").
 *
 * Only the words are set, before any name or number goes into them: a prayer's name, a
 * member's own title or a place keeps its own letters. None of these marks changes what a
 * screen reader says.
 */

/** The space a line never breaks at. */
const NO_BREAK = "\u00a0";

/** "{n} km", "5 min", "20 %", "{n} 公里": the space between a figure and its unit. */
const UNIT = /([}\d]) (?=(?:km|mi|mil|dặm|公里|英里|倍|MB|KB|Mo|Ko|min|h|%)(?![\p{L}\p{N}]))/gu;

function french(text: string): string {
  return (
    text
      .replace(/(\p{L})'/gu, "$1’")
      // A colon in a time, a verse or an address ("8:00", "Mc 1:15", "https://") has no space
      // after it and is left alone.
      .replace(/[ \u00a0\u202f]*([:;!?]+)(?=$|[\s)»”])/gu, (_match, marks: string, at: number) =>
        at === 0 ? marks : `${NO_BREAK}${marks}`,
      )
      .replace(/«[ \u00a0\u202f]*/gu, `«${NO_BREAK}`)
      .replace(/[ \u00a0\u202f]*»/gu, `${NO_BREAK}»`)
  );
}

function korean(text: string): string {
  return text.replace(/'([^'\n]+)'/gu, "‘$1’").replace(/"([^"\n]+)"/gu, "“$1”");
}

const FULL_WIDTH: Readonly<Record<string, string>> = {
  ",": "，",
  ":": "：",
  ";": "；",
  "!": "！",
  "?": "？",
};

function chinese(text: string): string {
  return text.replace(
    /([\p{Script=Han}}])([,:;!?])\s*(?=[\p{Script=Han}{]|$)/gu,
    (_match, before: string, mark: string) => `${before}${FULL_WIDTH[mark] ?? mark}`,
  );
}

/** A dictionary's words in their language's own punctuation. */
export function typeset(locale: Locale, text: string): string {
  const units = text.replace(UNIT, `$1${NO_BREAK}`);
  switch (locale) {
    case "en":
      return units;
    case "fr":
      return french(units);
    case "it":
      return units.replace(/(\p{L})'/gu, "$1’");
    case "ko":
      return korean(units);
    case "zh":
      return chinese(units);
    default:
      return units.replace(/(\p{L})'(?=\p{L})/gu, "$1’");
  }
}

/**
 * The colon between a name and what it names, where a page joins the two ("Feast day: June 29",
 * « Fête : 29 juin »).
 */
export function colon(locale: string | undefined): string {
  if (locale === "fr") return `${NO_BREAK}: `;
  return locale === "zh" ? FULL_WIDTH[":"]! : ": ";
}

/** The comma between the names of a list a page joins ("Baptism, Confirmation"; 洗礼，坚振). */
export function comma(locale: string | undefined): string {
  return locale === "zh" ? FULL_WIDTH[","]! : ", ";
}

/**
 * French's space before : ; ! ? and inside « » as one a line never breaks at, and nothing else
 * changed: for a text that is shown as it was agreed to, the Agreement. No other language of
 * the site has a space there.
 */
export function holdMarks(text: string): string {
  return text.replace(/ (?=[:;!?»])/gu, NO_BREAK).replace(/« /gu, `«${NO_BREAK}`);
}

/** Every text of a dictionary set that way, by its key. */
export function typesetAll<Key extends string>(
  locale: Locale,
  words: Readonly<Record<Key, string>>,
): Record<Key, string> {
  return Object.fromEntries(
    Object.entries<string>(words).map(([key, text]) => [key, typeset(locale, text)]),
  ) as Record<Key, string>;
}
