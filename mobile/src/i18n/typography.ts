import type { Locale } from "./locales";

/**
 * 1.4: each language's own punctuation, put into every word the app shows at one place
 * (translate, ./index.ts), whichever dictionary the word comes from. The website's French and
 * Italian words mix straight and curly apostrophes and its French writes a plain space before
 * a colon, so one screen showed "l'église" beside "l’église" and a line could begin with ":".
 *
 * - French: ’ for the apostrophe; a narrow no-break space (U+202F, the Imprimerie
 *   nationale's "espace fine insécable") before : ; ! ? and inside « », so none of them ever
 *   begins or ends a line alone.
 * - Every language but English: ’ for an apostrophe between two letters (and after the last
 *   letter in Italian: "un po’"). English keeps its straight one, the same on every screen.
 * - Korean: ‘ ’ and “ ” for straight quotes.
 * - Chinese: full-width punctuation between Chinese words.
 * - Every language: a figure and its unit are never parted ("12 km", "5 min").
 *
 * Only the words are set, before any name or number goes into them: a prayer's name, a
 * member's own title or a place keeps its own letters. None of these marks changes what a
 * screen reader says.
 */

/** U+202F, French's space before a high mark. */
export const NARROW_NO_BREAK = "\u202f";
/** U+00A0. */
export const NO_BREAK = "\u00a0";

/** "{n} km", "5 min", "20 %", "{n} 公里": the space between a figure and its unit. */
const UNIT = /([}\d]) (?=(?:km|mi|mil|dặm|公里|英里|倍|MB|KB|Mo|Ko|min|h|%)(?![\p{L}\p{N}]))/gu;

function french(text: string): string {
  return (
    text
      .replace(/(\p{L})'/gu, "$1’")
      // A high mark after a word: its own narrow space, whatever was written there. A colon in
      // a time or an address ("8:00", "https://") has no space after it and is left alone.
      .replace(/[ \u00a0\u202f]*([:;!?]+)(?=$|[\s)»”])/gu, (_m, marks: string, at: number) =>
        at === 0 ? marks : `${NARROW_NO_BREAK}${marks}`,
      )
      .replace(/«[ \u00a0\u202f]*/gu, `«${NARROW_NO_BREAK}`)
      .replace(/[ \u00a0\u202f]*»/gu, `${NARROW_NO_BREAK}»`)
  );
}

function korean(text: string): string {
  return text.replace(/'([^'\n]+)'/gu, "‘$1’").replace(/"([^"\n]+)"/gu, "“$1”");
}

const FULL_WIDTH: Record<string, string> = {
  ",": "，",
  ":": "：",
  ";": "；",
  "!": "！",
  "?": "？",
};

function chinese(text: string): string {
  return text.replace(
    /([\p{Script=Han}}])([,:;!?])\s*(?=[\p{Script=Han}{]|$)/gu,
    (_m, before: string, mark: string) => `${before}${FULL_WIDTH[mark] ?? mark}`,
  );
}

/** Pure and tested: a dictionary's words in their language's own punctuation. */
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

const cache = new Map<string, string>();

/** typeset, remembered (a screen asks for the same words at every redraw). */
export function typesetOnce(locale: Locale, text: string): string {
  const key = `${locale}|${text}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  const set = typeset(locale, text);
  cache.set(key, set);
  return set;
}

/** What stands between two names in a list: ", ", and Chinese's own "，". */
export function comma(locale: Locale): string {
  return locale === "zh" ? "，" : ", ";
}
