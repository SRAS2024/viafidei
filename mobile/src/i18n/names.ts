import { formatNumber } from "./format";
import type { Locale } from "./locales";

/**
 * 1.4: a name put into a sentence, joined to it as its language asks. Many prayers open with
 * their article ("Ang Koronilya ng Banal na Awa", "Le Chapelet de la Divine Miséricorde", "La
 * Coroncina …"), and the sentence has a small word of its own before the name, so TalkBack
 * said "Alisin ang Ang Koronilya", "Rappel de Le Chapelet", "Orario di La Coroncina".
 *
 * - Tagalog: the sentence's "ang", "ng" or "sa" is the name's article, so the name gives up
 *   its own.
 * - French, Italian, Portuguese: the preposition and the article join ("du Chapelet", "della
 *   Coroncina", "do Terço").
 * - German: the article would have to change its case, and an adjective after it too, so the
 *   name stands as written, in quotation marks (für „Der Barmherzigkeitsrosenkranz“).
 * - Korean: a particle has one form after a closed syllable and one after an open one; the
 *   words are written with both ("을(를)"), which a screen reader says as two. The one the name
 *   asks for is kept; after a name that does not end in Hangul both stay, as they were.
 *
 * Pure and tested (__tests__/polish-14-words.test.ts).
 */

type Joins = Readonly<Record<string, Readonly<Record<string, string>>>>;

const JOINS: Partial<Record<Locale, Joins>> = {
  tl: {
    ang: { "Ang ": "ang " },
    ng: { "Ang ": "ng " },
    sa: { "Ang ": "sa " },
  },
  fr: {
    de: { "Le ": "du ", "La ": "de la ", "Les ": "des ", "L’": "de l’", "L'": "de l’" },
    à: { "Le ": "au ", "La ": "à la ", "Les ": "aux ", "L’": "à l’", "L'": "à l’" },
  },
  it: {
    di: {
      "Il ": "del ",
      "Lo ": "dello ",
      "La ": "della ",
      "I ": "dei ",
      "Gli ": "degli ",
      "Le ": "delle ",
      "L’": "dell’",
      "L'": "dell’",
    },
    a: {
      "Il ": "al ",
      "Lo ": "allo ",
      "La ": "alla ",
      "I ": "ai ",
      "Gli ": "agli ",
      "Le ": "alle ",
      "L’": "all’",
      "L'": "all’",
    },
    da: {
      "Il ": "dal ",
      "Lo ": "dallo ",
      "La ": "dalla ",
      "I ": "dai ",
      "Gli ": "dagli ",
      "Le ": "dalle ",
      "L’": "dall’",
      "L'": "dall’",
    },
  },
  pt: {
    de: { "O ": "do ", "A ": "da ", "Os ": "dos ", "As ": "das " },
    a: { "O ": "ao ", "A ": "à ", "Os ": "aos ", "As ": "às " },
  },
};

/** German prepositions that put the article after them into another case. */
const GERMAN_BEFORE = new Set(["für", "von", "zu", "aus", "mit", "an", "in", "bei"]);
const GERMAN_ARTICLE = /^(?:Der|Die|Das) /u;

/** "Ang" for "ang": a joined word begins as the sentence's own word did. */
function likeFirst(model: string, word: string): string {
  const first = model.charAt(0);
  return first !== first.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/**
 * Pure: the small word before a name and the name, joined ("de" + "Le Chapelet" → "du
 * Chapelet"), or null when the two simply follow one another.
 */
export function joinName(locale: Locale, word: string, name: string): string | null {
  if (locale === "de") {
    return GERMAN_BEFORE.has(word.toLowerCase()) && GERMAN_ARTICLE.test(name)
      ? `${word} „${name}“`
      : null;
  }
  const joins = JOINS[locale]?.[word.toLowerCase()];
  if (!joins) return null;
  for (const [article, joined] of Object.entries(joins)) {
    if (name.startsWith(article) && name.length > article.length) {
      return `${likeFirst(word, joined)}${name.slice(article.length)}`;
    }
  }
  return null;
}

/** Each written pair's form after a closed syllable and after an open one. */
const PARTICLES: Readonly<Record<string, readonly [string, string]>> = {
  "을(를)": ["을", "를"],
  "은(는)": ["은", "는"],
  "이(가)": ["이", "가"],
  "과(와)": ["과", "와"],
  "(으)로": ["으로", "로"],
};
/** The place of ㄹ among the closing consonants: after it, too, it is 로 ("서울로"). */
const RIEUL = 8;

/** Pure: the Korean particle a name asks for ("기도" + 을(를) → 를), or null when it cannot tell. */
export function particleAfter(name: string, pair: string): string | null {
  const forms = PARTICLES[pair];
  // What is said last: a closing mark or bracket after the name does not count.
  const last = name.replace(/[\s\p{P}]+$/u, "").slice(-1);
  const code = last ? last.charCodeAt(0) : 0;
  if (!forms || code < 0xac00 || code > 0xd7a3) return null;
  const closing = (code - 0xac00) % 28;
  return closing === 0 || (closing === RIEUL && pair === "(으)로") ? forms[1] : forms[0];
}

/**
 * What the dictionaries call an amount ("{count} characters … the limit is {max}"): given as a
 * number it is written in the reader's own figures ("20,000", "20.000", "20 000"). A number by
 * any other name (a request's number, a year) is no amount and stays as it is.
 */
const AMOUNTS: ReadonlySet<string> = new Set(["count", "max", "min", "done"]);

const BEFORE_NAME = /(^|[^\p{L}\p{N}])(\p{L}+) \{(\w+)\}/gu;
/** A name and its particle, also with the name in quotation marks ("“{title}”을(를)"). */
const WITH_PARTICLE = /\{(\w+)\}(\p{P}?)(을\(를\)|은\(는\)|이\(가\)|과\(와\)|\(으\)로)/gu;

/** A dictionary's words with their names and numbers put in ("{title}"), joined as above. */
export function fillIn(
  locale: Locale,
  text: string,
  vars: Readonly<Record<string, string | number>>,
): string {
  const value = (name: string) => {
    const v = vars[name];
    if (v === undefined) return undefined;
    return typeof v === "number" && AMOUNTS.has(name) ? formatNumber(v, locale) : String(v);
  };
  let out = text;
  // The names are marked first and put in together at the end, so one that itself holds
  // "{…}" is never taken for a place to fill.
  const filled: string[] = [];
  const mark = (s: string) => `\u0000${filled.push(s) - 1}\u0000`;
  if (locale === "ko") {
    out = out.replace(WITH_PARTICLE, (whole, name: string, close: string, pair: string) => {
      const v = value(name);
      const particle = v === undefined ? null : particleAfter(v, pair);
      return v === undefined || particle === null ? whole : mark(`${v}${close}${particle}`);
    });
  } else if (locale === "de" || JOINS[locale]) {
    out = out.replace(BEFORE_NAME, (whole, lead: string, word: string, name: string) => {
      const v = value(name);
      const joined = v === undefined ? null : joinName(locale, word, v);
      return joined === null ? whole : `${lead}${mark(joined)}`;
    });
  }
  out = out.replace(/\{(\w+)\}/g, (whole, name: string) => value(name) ?? whole);
  return out.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => filled[Number(i)] ?? "");
}
