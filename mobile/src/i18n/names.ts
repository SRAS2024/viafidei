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
 *   Coroncina", "do Terço"), and French says "d’" before a vowel ("d’Acte de contrition").
 * - German: the article would have to change its case, and an adjective after it too, so the
 *   name stands as written, in quotation marks (für „Der Barmherzigkeitsrosenkranz“).
 * - Korean: a particle has one form after a closed syllable and one after an open one; the
 *   words are written with both ("을(를)"), which a screen reader says as two. The one the name
 *   asks for is kept; after a name that does not end in Hangul both stay, as they were.
 *
 * A number, a date and a time are put in the same way, and there the small word goes by how the
 * figure is said:
 *
 * - Italian: "l’8 dicembre", "all’11 dicembre", "dall’858 all’867", "dell’XI settimana".
 * - Spanish, Italian, Portuguese: one o'clock is a single hour ("a la 1:00", "all’1:00",
 *   "à 1:00"), every other hour is many ("a las 8:00", "alle 8:00", "às 8:00").
 * - Portuguese, Polish: a day of the week has its gender, in Polish its case too ("Todo
 *   domingo", "Toda segunda-feira"; "W każdą niedzielę", "we wtorek").
 *
 * Pure and tested (__tests__/polish-14-words.test.ts, __tests__/words-14.test.ts).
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

/**
 * The names that "de" loses its vowel before: those that open with a vowel ("Acte de
 * contrition", "Angélus") or a silent h. Not "onze" and "oui", nor the call "Ô".
 */
const FRENCH_VOWEL_FIRST =
  /^(?!(?:onze|onzième|oui|ô|o)(?!\p{L}))(?:[aàâæeéèêëiîïoôœuùûü]|h(?:adrien|eures?|ilaire|omélie|ommage|onneur|onorius|ormisdas|ostie|umble|umilité|ygin|ymnes?)(?!\p{L}))/iu;

/**
 * The Italian articles, alone and joined to their preposition, before a number that is said with
 * a vowel first (otto, undici, ottanta, ottocento).
 */
const ITALIAN_BEFORE_A_VOWEL: Readonly<Record<string, string>> = {
  il: "l’",
  al: "all’",
  del: "dell’",
  dal: "dall’",
  nel: "nell’",
  sul: "sull’",
  la: "l’",
  alla: "all’",
  della: "dell’",
  dalla: "dall’",
  nella: "nell’",
  sulla: "sull’",
  i: "gli ",
  ai: "agli ",
  dei: "degli ",
  dai: "dagli ",
  nei: "negli ",
  sui: "sugli ",
};
/** 8 and every number that begins with it, 11, and the two as the weeks are numbered. */
const SAID_WITH_A_VOWEL = /^(?:8\d*|11|VIII|XI)(?![^\P{L}ºª]|\p{N})/u;

/**
 * "At" before one o'clock. Portuguese counts the hour after midnight as one as well ("à 0:30");
 * Italian keeps the plural where the hour is written with two figures ("alle 01:00").
 */
const AT_ONE: Partial<Record<Locale, { at: string; joined: string; hour: RegExp }>> = {
  es: { at: "las", joined: "la ", hour: /^0?1:/ },
  it: { at: "alle", joined: "all’", hour: /^1:/ },
  pt: { at: "às", joined: "à ", hour: /^(?:0?1|00?):/ },
};

/**
 * A day of the week after the small word the sentences are written with; a day that is not named
 * here goes with that word as it is ("Toda segunda-feira", "W każdy piątek").
 */
const WEEKDAYS: Partial<Record<Locale, Joins>> = {
  pt: {
    toda: { domingo: "todo domingo", sábado: "todo sábado" },
    na: { domingo: "no domingo", sábado: "no sábado" },
  },
  pl: {
    każdy: { niedziela: "każdą niedzielę", środa: "każdą środę", sobota: "każdą sobotę" },
    w: { niedziela: "w niedzielę", wtorek: "we wtorek", środa: "w środę", sobota: "w sobotę" },
  },
};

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
  return locale === "fr" && word.toLowerCase() === "de" && FRENCH_VOWEL_FIRST.test(name)
    ? `${likeFirst(word, "d’")}${name}`
    : null;
}

/**
 * Pure: the small word before a number, a date or a time and the figure, as the figure is said
 * ("il" + "8 dicembre" → "l’8 dicembre", "las" + "1:00" → "la 1:00"), or null when the two simply
 * follow one another.
 */
export function joinNumber(locale: Locale, word: string, figure: string): string | null {
  const small = word.toLowerCase();
  const one = AT_ONE[locale];
  if (one?.at === small && one.hour.test(figure)) return `${likeFirst(word, one.joined)}${figure}`;
  const article = locale === "it" ? ITALIAN_BEFORE_A_VOWEL[small] : undefined;
  return article && SAID_WITH_A_VOWEL.test(figure) ? `${likeFirst(word, article)}${figure}` : null;
}

/**
 * Pure: the small word before a day of the week and the day, in the form the two have together
 * ("Toda" + "domingo" → "Todo domingo"), or null when they simply follow one another.
 */
export function joinWeekday(locale: Locale, word: string, day: string): string | null {
  const joined = WEEKDAYS[locale]?.[word.toLowerCase()]?.[day.toLowerCase()];
  return joined ? likeFirst(word, joined) : null;
}

/** The languages that join the small word before a name, a figure or a day to it. */
const JOINING: ReadonlySet<Locale> = new Set<Locale>(["tl", "fr", "it", "pt", "de", "es", "pl"]);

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
      if (v === undefined) return whole;
      // A name it cannot tell the particle of (Latin script, digits) is said with none: both
      // forms ("을(를)") would be read out as two. "과(와)" becomes "및" ("X 및 그 알림").
      if (particle === null) return mark(`${v}${close}${pair === "과(와)" ? " 및" : ""}`);
      return mark(`${v}${close}${particle}`);
    });
  } else if (JOINING.has(locale)) {
    out = out.replace(BEFORE_NAME, (whole, lead: string, word: string, name: string) => {
      const v = value(name);
      if (v === undefined) return whole;
      const joined =
        joinName(locale, word, v) ?? joinNumber(locale, word, v) ?? joinWeekday(locale, word, v);
      return joined === null ? whole : `${lead}${mark(joined)}`;
    });
  }
  out = out.replace(/\{(\w+)\}/g, (whole, name: string) => value(name) ?? whole);
  return out.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => filled[Number(i)] ?? "");
}
