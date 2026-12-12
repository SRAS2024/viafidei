import type { Said } from "./content";
import type { MessageKey, Translate } from "./index";
import type { Locale } from "./locales";
import { NARROW_NO_BREAK, NO_BREAK } from "./typography";

/**
 * 1.4: a Bible reference as the reader's own Bible writes it. The website's lectionary names
 * every reading as the American one does ("See John 6:63c and 68c", "Philippians 3:17—4:1"),
 * so a Spanish page headed each reading in English, and that heading is what a reader looks a
 * passage up by. The books are a closed list (the 73 of the Catholic Bible), and the figures
 * follow each language's own printed lectionary: "Juan 6,63c.68c", "Jean 6, 63c.68c",
 * "Juan 6:63c at 68c", "若望福音 6:63c、68c".
 *
 * English readers see the website's reference letter for letter. A reference the app cannot
 * read in full stays in English and is said to be.
 */

/** The books, by the names the website's lectionary gives them. */
const BOOKS: Readonly<Record<string, MessageKey>> = {
  Genesis: "bible.gen",
  Exodus: "bible.exo",
  Leviticus: "bible.lev",
  Numbers: "bible.num",
  Deuteronomy: "bible.deu",
  Joshua: "bible.jos",
  Judges: "bible.jdg",
  Ruth: "bible.rut",
  "1 Samuel": "bible.1sa",
  "2 Samuel": "bible.2sa",
  "1 Kings": "bible.1ki",
  "2 Kings": "bible.2ki",
  "1 Chronicles": "bible.1ch",
  "2 Chronicles": "bible.2ch",
  Ezra: "bible.ezr",
  Nehemiah: "bible.neh",
  Tobit: "bible.tob",
  Judith: "bible.jdt",
  Esther: "bible.est",
  "1 Maccabees": "bible.1ma",
  "2 Maccabees": "bible.2ma",
  Job: "bible.job",
  Psalm: "bible.psa",
  Proverbs: "bible.pro",
  Ecclesiastes: "bible.ecc",
  "Song of Songs": "bible.sng",
  Wisdom: "bible.wis",
  Sirach: "bible.sir",
  Isaiah: "bible.isa",
  Jeremiah: "bible.jer",
  Lamentations: "bible.lam",
  Baruch: "bible.bar",
  Ezekiel: "bible.ezk",
  Daniel: "bible.dan",
  Hosea: "bible.hos",
  Joel: "bible.jol",
  Amos: "bible.amo",
  Obadiah: "bible.oba",
  Jonah: "bible.jon",
  Micah: "bible.mic",
  Nahum: "bible.nam",
  Habakkuk: "bible.hab",
  Zephaniah: "bible.zep",
  Haggai: "bible.hag",
  Zechariah: "bible.zec",
  Malachi: "bible.mal",
  Matthew: "bible.mat",
  Mark: "bible.mrk",
  Luke: "bible.luk",
  John: "bible.jhn",
  Acts: "bible.act",
  Romans: "bible.rom",
  "1 Corinthians": "bible.1co",
  "2 Corinthians": "bible.2co",
  Galatians: "bible.gal",
  Ephesians: "bible.eph",
  Philippians: "bible.php",
  Colossians: "bible.col",
  "1 Thessalonians": "bible.1th",
  "2 Thessalonians": "bible.2th",
  "1 Timothy": "bible.1ti",
  "2 Timothy": "bible.2ti",
  Titus: "bible.tit",
  Philemon: "bible.phm",
  Hebrews: "bible.heb",
  James: "bible.jas",
  "1 Peter": "bible.1pe",
  "2 Peter": "bible.2pe",
  "1 John": "bible.1jn",
  "2 John": "bible.2jn",
  "3 John": "bible.3jn",
  Jude: "bible.jud",
  Revelation: "bible.rev",
};

/**
 * The names only the Douay-Rheims gives them, as the notes under a reading cite it. Its 1 and
 * 2 Kings are everyone else's 1 and 2 Samuel.
 */
const DOUAY_BOOKS: Readonly<Record<string, MessageKey>> = {
  Josue: "bible.jos",
  "1 Kings": "bible.1sa",
  "2 Kings": "bible.2sa",
  "3 Kings": "bible.1ki",
  "4 Kings": "bible.2ki",
  "1 Paralipomenon": "bible.1ch",
  "2 Paralipomenon": "bible.2ch",
  "1 Esdras": "bible.ezr",
  "2 Esdras": "bible.neh",
  Tobias: "bible.tob",
  "1 Machabees": "bible.1ma",
  "2 Machabees": "bible.2ma",
  "Canticle of Canticles": "bible.sng",
  Ecclesiasticus: "bible.sir",
  Isaias: "bible.isa",
  Jeremias: "bible.jer",
  Ezechiel: "bible.ezk",
  Osee: "bible.hos",
  Abdias: "bible.oba",
  Jonas: "bible.jon",
  Micheas: "bible.mic",
  Habacuc: "bible.hab",
  Sophonias: "bible.zep",
  Aggeus: "bible.hag",
  Zacharias: "bible.zec",
  Malachias: "bible.mal",
  Apocalypse: "bible.rev",
};

/**
 * What stands between a chapter and its verse, two verses, "6 and 8", a passage that goes on
 * into the next chapter, and two passages.
 */
type Marks = { chapter: string; verse: string; and: string; on: string; then: string };
/** "7,21.24-27", "3,17–4,1", "15,3-4; 16,1-2". */
const POINTS: Marks = { chapter: ",", verse: ".", and: ".", on: "–", then: "; " };
/** "7, 21.24-27", "3, 17 – 4, 1" (French, Polish and Latin set the verse a little apart). */
const APART: Marks = {
  ...POINTS,
  chapter: `,${NO_BREAK}`,
  on: `${NO_BREAK}–${NO_BREAK}`,
};
const MARKS: Readonly<Record<Exclude<Locale, "en">, Marks>> = {
  es: POINTS,
  it: POINTS,
  de: POINTS,
  pt: POINTS,
  vi: POINTS,
  ko: { ...POINTS, on: "—" },
  fr: { ...APART, then: `${NARROW_NO_BREAK}; ` },
  pl: APART,
  la: APART,
  tl: { chapter: ":", verse: ", ", and: " at ", on: "—", then: "; " },
  zh: { chapter: ":", verse: "、", and: "、", on: "—", then: "；" },
};

/** A Korean lectionary letters the parts of a verse ㄱ, ㄴ, ㄷ. */
const KOREAN_PARTS = ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ"];

/** A book and its figures ("1 Samuel", "3:9"), or figures alone. */
const PART = /^(?:((?:[1-4] )?[A-Z][A-Za-z ]*?) )?((?:[A-F]:)?\d.*)$/;
/** "6:63c", "67:2-3, 5, 6 and 8", "1:20—2:4a"; the Greek chapters of Esther are letters. */
const VERSES = /^(?:(?:[A-F]|\d+):)?\d+[a-h]*(?:(?:-|–|—|, | and )(?:(?:[A-F]|\d+):)?\d+[a-h]*)*$/;

/** Pure and tested: the figures of chapters and verses with the language's own marks. */
export function verseWords(locale: Locale, figures: string): string {
  if (locale === "en") return figures;
  const marks = MARKS[locale];
  const said: Readonly<Record<string, string>> = {
    ":": marks.chapter,
    ", ": marks.verse,
    " and ": marks.and,
    "—": marks.on,
  };
  const set = figures.replace(/:|, | and |—/g, (mark) => said[mark] ?? mark);
  if (locale !== "ko") return set;
  return set.replace(/[a-h]/g, (part) => KOREAN_PARTS[part.charCodeAt(0) - 97] ?? part);
}

/** One passage after another: "15,3-4; 16,1-2", French "15, 3-4 ; 16, 1-2", Chinese "；". */
export function passageList(locale: Locale, passages: readonly string[]): string {
  return passages.join(locale === "en" ? "; " : MARKS[locale].then);
}

/** Pure and tested: "See John 1:7; Luke 1:17" in the reader's language, else as it was sent. */
export function referenceWords(
  t: Translate,
  reference: string,
  { douay = false }: { douay?: boolean } = {},
): Said {
  if (t.locale === "en") return { text: reference };
  const asSent: Said = { text: reference, lang: "en" };
  const see = reference.startsWith("See ");
  const passages: string[] = [];
  for (const passage of reference.slice(see ? 4 : 0).split("; ")) {
    const [, book, figures] = PART.exec(passage) ?? [];
    if (!figures || !VERSES.test(figures)) return asSent;
    const verses = verseWords(t.locale, figures);
    if (!book) {
      // "15:3-4; 16:1-2": the same book goes on. The first passage always names one.
      if (!passages.length) return asSent;
      passages.push(verses);
      continue;
    }
    const key = (douay ? DOUAY_BOOKS[book] : undefined) ?? BOOKS[book];
    if (!key) return asSent;
    // "1 Samuel" is one name: its figure never ends a line.
    passages.push(`${t(key).replace(/^(\d) /, `$1${NO_BREAK}`)} ${verses}`);
  }
  const text = passageList(t.locale, passages);
  return { text: see ? t("bible.see", { reference: text }) : text };
}
