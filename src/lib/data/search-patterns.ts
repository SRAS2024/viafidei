/**
 * The site's reading of a title against a search (src/lib/content-shared/search-match.ts),
 * written for Postgres, for the searches that run in SQL: /search, the header's
 * suggestions, the app's search, and the saint and parish lists. These RANK the rows a
 * search has found; they never find rows themselves, which would mean reading every
 * title of the 270,000 (a regular expression over accented classes is beyond the
 * title's trigram index).
 *
 * Each pattern is built from the folded words of the query, never from what was typed:
 * those are letters and digits only (normalizeSearchText), so nothing in them is a
 * metacharacter. Each letter stands for itself with any accent, in either case
 * ("fatima" is "Fátima", "lujan" "Luján"), from the same Unicode tables the parish
 * directory uses, so no extension and no locale is relied on.
 */
import { accentedFormsOf } from "@/lib/content-shared/parish";
import { BLESSED_THINGS, queryNameWords } from "@/lib/content-shared/search-match";

/** At most this many words are read, as everywhere else a query is read. */
const MAX_WORDS = 8;

/** Between two words of a title: anything that is not a letter or a digit. */
const SEP = "[^[:alnum:]]+";
/** At either end of a title or a bracket: spaces and marks, if any. */
const EDGE = "[^[:alnum:]]*";
/** An apostrophe a title may write inside a word the query writes without it. */
const APOSTROPHE = "['’ʼ`]?";

/**
 * The words a name may open with before the name itself (LEADING_ARTICLES and
 * LEADING_HONORIFICS in search-match.ts; tests/integration/search-ranking.test.ts reads
 * the same titles both ways): an article, then
 * any honorifics, "St." with or without its full stop. "Blessed" is no honorific before
 * a thing it names (BLESSED_THINGS: "The Blessed Sacrament" is not a "Sacrament"), and
 * the word after the honorifics is the query's first, so the query decides.
 */
const ARTICLE = `(?:(?:the|an?)${SEP})?`;

function honorificFor(words: readonly string[]): string {
  const blessed = BLESSED_THINGS.includes(words[0] ?? "") ? "" : "|blessed";
  return `(?:saints?|sts?\\.?${blessed}|venerable|pope|servant${SEP}of${SEP}god)${SEP}`;
}

function leadingFor(words: readonly string[]): string {
  return `${ARTICLE}(?:${honorificFor(words)})*`;
}

/** A letter with any accent, in either case; a digit or another script's letter as is. */
function letterPattern(letter: string): string {
  if (!/[a-z]/.test(letter)) return letter;
  return `[${letter}${letter.toUpperCase()}${accentedFormsOf(letter)}]`;
}

/**
 * Two letters a title may write as one, as search-match.ts folds them: "ae" is "Æ" in
 * "Ælfheah", "oe" "Œ", "ss" "ß", "th" "Þ".
 */
const ONE_LETTER_FOR = /ae|oe|ss|th|./gsu;

/**
 * One folded word of the query as it may stand in a title: "saint" as "Saint", "St"
 * or "St."; any other word letter by letter, and with `apostrophes`, an apostrophe
 * allowed between its letters ("patricks" is "Patrick's", "obrien" "O'Brien").
 */
function wordPattern(word: string, apostrophes: boolean): string {
  if (word === "saint") return "(?:saint|st\\.?)";
  if (word === "saints") return "(?:saints|sts\\.?)";
  const join = apostrophes ? APOSTROPHE : "";
  return (word.match(ONE_LETTER_FOR) ?? [])
    .map((part) => {
      if ([...part].length === 1) return letterPattern(part);
      const pair = [...part].map(letterPattern).join(join);
      const one = accentedFormsOf(part);
      return one ? `(?:${pair}|[${one}])` : pair;
    })
    .join(join);
}

/**
 * A whole word, or its plural or possessive: "Joseph" is in "St. Joseph's", "Mary" in
 * "The Three Hail Marys" (search-match.ts reads `sameWord` the same way).
 */
const WHOLE = `(?:${APOSTROPHE}s)?\\M`;

/** The words in order, one after another; the last whole unless `partial`. */
function phrasePattern(words: readonly string[], partial: boolean): string {
  const last = words.length - 1;
  return words
    .map((word, i) => wordPattern(word, true) + (i < last || !partial ? WHOLE : ""))
    .join(SEP);
}

/** The query's words as a name reads them (search-match.ts), capped. */
export function patternWords(query: string): string[] {
  return queryNameWords(query).slice(0, MAX_WORDS);
}

/**
 * The title is exactly the name typed: the whole title or the name before a bracket,
 * after any leading article and honorifics; a person's name before a comma ("Saint
 * John Paul II, Pope", where the title opens with an honorific: "Mary, Undoer of Knots"
 * is not "Mary"); or the other name in a bracket.
 */
export function exactTitlePattern(words: readonly string[]): string {
  const phrase = phrasePattern(words, false);
  const leading = leadingFor(words);
  return [
    `^${EDGE}${leading}${phrase}${EDGE}(?:\\(.*)?$`,
    `^${EDGE}${ARTICLE}(?=${honorificFor(words)})${leading}${phrase}${EDGE}(?:[(,].*)?$`,
    `\\(${EDGE}${leading}${phrase}${EDGE}\\)`,
  ].join("|");
}

/** The title opens with the words (after any leading article and honorifics). */
export function startsTitlePattern(words: readonly string[], partial: boolean): string {
  return `^${EDGE}${leadingFor(words)}${phrasePattern(words, partial)}`;
}

/** The words stand together somewhere in the title, from the start of a word. */
export function phraseTitlePattern(words: readonly string[], partial: boolean): string {
  return `\\m${phrasePattern(words, partial)}`;
}

/** One word of the query, from the start of a word; whole unless `partial`. */
export function wordTitlePattern(word: string, partial: boolean): string {
  return `\\m${wordPattern(word, true)}${partial ? "" : WHOLE}`;
}

/**
 * `translate(lower(text), FOLD_FROM, FOLD_TO)` is the text without its accents or its
 * apostrophes, in one cheap pass: "St. Patrick's — Fátima" is "st. patricks — fatima".
 * A search's rows are tested with it before any pattern runs, since most rows a broad
 * search finds hold the words only in their text, and a pattern costs far more. Both
 * cases are listed, so a database whose `lower` leaves accented capitals alone folds
 * them all the same; the apostrophes, past the end of FOLD_TO, are dropped.
 */
/**
 * The letters a title writes as one that search-match.ts reads as two ("Ælfheah" is
 * "aelfheah"), in both cases, for `replace` after the fold: `translate` maps one letter
 * to one letter only.
 */
export const FOLD_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["æ", "ae"],
  ["Æ", "ae"],
  ["œ", "oe"],
  ["Œ", "oe"],
  ["ß", "ss"],
  ["ẞ", "ss"],
  ["þ", "th"],
  ["Þ", "th"],
];

export const { FOLD_FROM, FOLD_TO } = (() => {
  let from = "";
  let to = "";
  for (const letter of "abcdefghijklmnopqrstuvwxyz") {
    for (const form of accentedFormsOf(letter)) {
      if ([...form].length !== 1 || from.includes(form)) continue;
      from += form;
      to += letter;
    }
  }
  return { FOLD_FROM: `${from}'’ʼ\``, FOLD_TO: to };
})();

/**
 * A church's name that is exactly the name typed, for finding those churches among two
 * hundred thousand from the title's trigram index: the words as typed, ASCII letters
 * only (so the index can read the pattern), perhaps after "The", "St.", "Saint" or
 * "Blessed", perhaps with a plural or possessive "s". Null when a word has a letter the
 * index cannot read this way; such a church is still found, a little further down.
 */
export function exactParishPattern(words: readonly string[]): string | null {
  if (words.length === 0 || !words.every((word) => /^[a-z0-9]+$/.test(word))) return null;
  const phrase = words
    .map((word) =>
      word === "saint" ? "(saint|st\\.?)" : word === "saints" ? "(saints|sts\\.?)" : word,
    )
    .join("[^[:alnum:]]+");
  const blessed = BLESSED_THINGS.includes(words[0]!) ? "" : "|blessed";
  // The name before a bracket is the name too, as the directory reads it ("Cathedral of
  // Saint Patrick (New York)").
  return `^(the |an? )?((saints?|sts?\\.?${blessed}) )*${phrase}(['’]?s)?( *\\(.*\\))?$`;
}
