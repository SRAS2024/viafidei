/**
 * What an exact match is, and how near a title comes to a search, wherever the site
 * searches (owner's item 24: "exact matches and relevant results first").
 *
 * A title is matched exactly when the words typed are its name, however it is written:
 * case and accents aside ("fatima" is "Fátima"), punctuation and apostrophes aside
 * ("apostles creed" is "Apostles' Creed"), "St." and "Saint" as one word ("st joseph" is
 * "Saint Joseph"), and without the words a name is introduced by — a leading "The" or
 * "A" ("angelus" is "The Angelus") and a leading "Saint", "Blessed", "Venerable" or "Pope"
 * ("thomas aquinas" is "Saint Thomas Aquinas"), though "Blessed" before a thing is part of
 * its name ("sacrament" is not "The Blessed Sacrament"). The name before a bracket or a comma is
 * the name too ("hail holy queen" is "Hail Holy Queen (Salve Regina)", "john paul ii" is
 * "Saint John Paul II, Pope"), and so is the other name in the bracket ("salve regina").
 * A word the reader typed is never dropped: "pope francis" is not "Saint Francis".
 *
 * This module reads titles in memory, for the lists that search what they hold
 * (list-search.ts). The searches run in Postgres use the same reading, written as
 * regular expressions in src/lib/data/search-patterns.ts and folds in published.ts;
 * tests/integration/search-ranking.test.ts feeds the same titles and searches to both.
 * It stays free of server imports: the list pages' search field ships to the browser.
 */

/** Letters with no accent to take off that a reader still types plain: "ł" is "l". */
const PLAIN_LETTER: Readonly<Record<string, string>> = {
  ł: "l",
  ø: "o",
  đ: "d",
  ð: "d",
  ħ: "h",
  ı: "i",
  ŧ: "t",
  æ: "ae",
  œ: "oe",
  ß: "ss",
  þ: "th",
};
const PLAIN_LETTERS = new RegExp(`[${Object.keys(PLAIN_LETTER).join("")}]`, "g");

/**
 * Case- and accent-folded words separated by single spaces: "St. Thérèse's" → "st
 * thereses". Apostrophes vanish so "Mary's" and "marys" agree; every other mark between
 * letters separates words.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(PLAIN_LETTERS, (letter) => PLAIN_LETTER[letter] ?? letter)
    .replace(/['’ʼ`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** "St." and "Sts." are "Saint" and "Saints": one word, however a title writes it. */
const ONE_WORD: Readonly<Record<string, string>> = { st: "saint", sts: "saints" };

/** A text's words, folded, with "St." read as "Saint". */
export function nameWords(text: string): string[] {
  const folded = normalizeSearchText(text);
  return folded ? folded.split(" ").map((word) => ONE_WORD[word] ?? word) : [];
}

/** Words a title may open with before what it names: "The Angelus". */
export const LEADING_ARTICLES: readonly string[] = ["the", "a", "an"];

/**
 * Words a name may be introduced by, as folded words, longest first. "Pope Saint John
 * Paul II" is John Paul II; "Servant of God Stefano Gobbi" is Stefano Gobbi.
 */
export const LEADING_HONORIFICS: ReadonlyArray<readonly string[]> = [
  ["servant", "of", "god"],
  ["saints"],
  ["saint"],
  ["blessed"],
  ["venerable"],
  ["pope"],
];

/**
 * Words "Blessed" goes before without naming a person, where it is part of the name: "The
 * Blessed Sacrament" is not a "Sacrament", nor "Blessed Trinity" a "Trinity", nor "the
 * Blessed Mother" a "Mother". search-patterns.ts reads them the same way.
 */
export const BLESSED_THINGS: readonly string[] = ["sacrament", "sacraments", "trinity", "mother"];

function startsWithWords(words: readonly string[], lead: readonly string[]): boolean {
  if (lead.length >= words.length || !lead.every((word, i) => words[i] === word)) return false;
  return !(lead.length === 1 && lead[0] === "blessed" && BLESSED_THINGS.includes(words[1]!));
}

/**
 * A name's words, and the same words without the article and the honorifics it opens
 * with, one at a time: "The Blessed Virgin Mary" is also "Blessed Virgin Mary" and
 * "Virgin Mary". Never an empty name.
 */
function withoutLeadingWords(words: readonly string[]): string[][] {
  const forms: string[][] = [[...words]];
  let rest = [...words];
  if (rest.length > 1 && LEADING_ARTICLES.includes(rest[0]!)) {
    rest = rest.slice(1);
    forms.push(rest);
  }
  for (;;) {
    const lead = LEADING_HONORIFICS.find((honorific) => startsWithWords(rest, honorific));
    if (!lead) break;
    rest = rest.slice(lead.length);
    forms.push(rest);
  }
  return forms;
}

/** Whether a name opens with an honorific, after an article: "Saint Lucy, Virgin and Martyr". */
function opensWithHonorific(words: readonly string[]): boolean {
  const rest = words.length > 1 && LEADING_ARTICLES.includes(words[0]!) ? words.slice(1) : words;
  return LEADING_HONORIFICS.some((honorific) => startsWithWords(rest, honorific));
}

/**
 * Whether a title's word is the query's word: the same, or its plural or possessive
 * ("Joseph" in "St. Joseph's", "Mary" in "The Three Hail Marys"), which fold alike.
 */
export function sameWord(titleWord: string, queryWord: string): boolean {
  return titleWord === queryWord || titleWord === `${queryWord}s`;
}

/** Whether a name's words are the query's, word for word (`sameWord`). */
function sameWords(name: readonly string[], query: readonly string[]): boolean {
  return name.length === query.length && query.every((word, i) => sameWord(name[i]!, word));
}

/**
 * Every way a title names its subject, as folded phrases: the whole title; the name
 * before a bracket ("Hail Holy Queen (Salve Regina)"); a person's name before a comma,
 * where the title opens with an honorific ("Saint John Paul II, Pope"; but "Mary,
 * Undoer of Knots" is not "Mary", nor "October, Month of the Holy Rosary" "October");
 * the other name in a bracket ("Salve Regina"); and each of these without the article
 * and the honorifics it opens with.
 */
export function titleNames(title: string): Set<string> {
  const names = new Set<string>();
  const add = (text: string) => {
    const words = nameWords(text);
    if (words.length === 0) return;
    for (const form of withoutLeadingWords(words)) names.add(form.join(" "));
  };
  add(title);
  const beforeBracket = title.split(/\s*\(/)[0] ?? title;
  add(beforeBracket);
  if (opensWithHonorific(nameWords(title))) add(beforeBracket.split(/\s*,/)[0] ?? beforeBracket);
  for (const [, inner] of title.matchAll(/\(([^()]*)\)/g)) add(inner ?? "");
  return names;
}

/**
 * The words of a query as a name is compared with them: folded, "St." as "Saint", and
 * without a leading article ("the angelus" asks for the Angelus, "The" or not). A query
 * that is only an article keeps it.
 */
export function queryNameWords(query: string): string[] {
  const words = nameWords(query);
  return words.length > 1 && LEADING_ARTICLES.includes(words[0]!) ? words.slice(1) : words;
}

/** Whether `title` is exactly what `query` names (see the head of this file). */
export function isExactTitle(title: string, query: string): boolean {
  const words = queryNameWords(query);
  if (words.length === 0) return false;
  for (const name of titleNames(title)) if (sameWords(name.split(" "), words)) return true;
  return false;
}

/**
 * Whether a title word answers a query word. The last word may be the start of a word,
 * since a list narrows as the reader types: "fran" finds Francis, and "st", on its way to
 * "Stephen", still finds Stephen as well as every "St.".
 */
function wordAnswers(titleWord: string, queryWord: string, typed: string, partial: boolean) {
  if (sameWord(titleWord, queryWord)) return true;
  if (!partial) return false;
  return titleWord.startsWith(queryWord) || titleWord.startsWith(typed);
}

/**
 * How a title holds a query: 0 it is the title's name (`isExactTitle`), 1 the query's
 * words stand together in the title, in order, 2 each word of the query is a word of the
 * title, in any order; null when some word is not in the title. With `partial`, a list
 * narrowing as the reader types, a word may be the start of a word: the last one of
 * words standing together ("francis of ass"), and any one of words in any order ("fran
 * assisi"), as the lists have always read them.
 */
export function titleMatchTier(
  title: string,
  query: string,
  opts: { partial?: boolean } = {},
): 0 | 1 | 2 | null {
  const typedWords = normalizeSearchText(query).split(" ").filter(Boolean);
  const words = queryNameWords(query);
  if (words.length === 0) return null;
  if (isExactTitle(title, query)) return 0;
  // The raw words line up with the read ones once a leading article is set aside.
  const typed = typedWords.slice(typedWords.length - words.length);
  const titleWords = nameWords(title);
  const partial = Boolean(opts.partial);
  const last = words.length - 1;
  const answers = (titleWord: string, i: number, mayBeStart: boolean) =>
    wordAnswers(titleWord, words[i]!, typed[i] ?? words[i]!, mayBeStart);
  for (let start = 0; start + words.length <= titleWords.length; start++) {
    if (words.every((_, i) => answers(titleWords[start + i]!, i, partial && i === last))) return 1;
  }
  const every = words.every((_, i) => titleWords.some((word) => answers(word, i, partial)));
  return every ? 2 : null;
}

/**
 * Whether every word of the query is a whole word of the title (`sameWord`), not only the
 * start of one: in a list narrowing as the reader types, "anne" finds "Annemund" too, but
 * "Anne-Marie Javouhey" answers it better, and "mark" "Mark Ji Tianxiang" before "Marko".
 */
export function titleHoldsWholeWords(title: string, query: string): boolean {
  const words = queryNameWords(query);
  if (words.length === 0) return false;
  const titleWords = nameWords(title);
  return words.every((word) => titleWords.some((titleWord) => sameWord(titleWord, word)));
}

/** Words after which a person's name goes on to say which one: "of Nursia", "the Evangelist". */
const NAME_ENDS_AT: ReadonlySet<string> = new Set([
  "the",
  "of",
  "and",
  "de",
  "del",
  "della",
  "di",
  "da",
  "von",
  "van",
]);

/**
 * The name a person is known by, as folded words: the name before a comma or a bracket,
 * without the article and the honorifics it opens with, up to the words that say which
 * one is meant. "Saint Benedict of Nursia" is "benedict", "Saint Mark the Evangelist"
 * "mark", "Saint Mother Teresa of Calcutta" "mother teresa", "The Blessed Virgin Mary"
 * "virgin mary", "Saint Pope John Paul II" "john paul ii".
 */
export function givenNameWords(title: string): string[] {
  const name = title.split(/\s*[(,]/)[0] ?? title;
  const forms = withoutLeadingWords(nameWords(name));
  const words = forms[forms.length - 1] ?? [];
  const end = words.findIndex((word, i) => i > 0 && NAME_ENDS_AT.has(word));
  return end < 0 ? words : words.slice(0, end);
}

/** Whether `words` stand together, whole, among `name` (`sameWord`: a plural or possessive too). */
export function holdsWords(name: readonly string[], words: readonly string[]): boolean {
  if (words.length === 0) return false;
  for (let start = 0; start + words.length <= name.length; start++) {
    if (words.every((word, i) => sameWord(name[start + i]!, word))) return true;
  }
  return false;
}

/**
 * Whether the title's name opens with the query's words, after the article and the
 * honorifics it may open with: "Saint Joseph the Worker" opens with "joseph".
 */
export function titleOpensWith(title: string, query: string): boolean {
  const words = queryNameWords(query);
  if (words.length === 0) return false;
  return withoutLeadingWords(nameWords(title)).some(
    (form) => form.length >= words.length && words.every((word, i) => sameWord(form[i]!, word)),
  );
}
