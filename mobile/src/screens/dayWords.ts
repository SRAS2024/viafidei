/**
 * 1.4: the day's own name, its obligation, and the notes over and under its readings, in the
 * reader's language.
 *
 * The website's calendar writes them in English only ("Friday of the 2nd Week of Advent",
 * "Holy day of obligation", "Psalm 98 of the lectionary is Psalm 97 in the Douay-Rheims
 * (Vulgate) numbering."), so the main page, the Calendar, a saved reading and the daily
 * readings' notification each had an English line in every language. They come from closed
 * lists in the website's code (src/lib/content-shared/liturgical-calendar.ts, bible/dra.ts and
 * src/app/liturgy/readings/readings-view.ts), and the words for them stand here: the days of the
 * seasons, the solemnities, and the days of the Lord and of Our Lady, named as the Church's books
 * name them in each language.
 *
 * A saint's own day ("Saint Lucy, Virgin and Martyr") is the saint's name, which the app never
 * writes itself: it stays as the API sends it and is marked as English, so a screen reader says
 * it in its English voice. So does anything new the website may say one day.
 *
 * For an English reader nothing here changes a letter.
 *
 * Pure and tested (__tests__/polish-14-day.test.ts) against every name, title and note the
 * website's calendars give over the coming years.
 */
import type { LiturgicalDay } from "@/api/types";
import type { MessageKey, Translate } from "@/i18n";
import { ENGLISH_DAYS, type Said } from "@/i18n/content";
import {
  capitalised,
  formatDayOfYear,
  ordinalLabel,
  parseEnglishDate,
  weekdayLabel,
} from "@/i18n/format";
import { passageList, referenceWords, verseWords } from "@/i18n/scripture";
import { NO_BREAK } from "@/i18n/typography";
import { normalizeLiturgicalColor } from "@/theme/tokens";

/** The days with a name of their own, as the website's calendar writes them. */
const NAMES: Readonly<Record<string, MessageKey>> = {
  // The seasons' great days.
  "Ash Wednesday": "day.ashWednesday",
  "Palm Sunday of the Passion of the Lord": "day.palmSunday",
  "Holy Thursday": "day.holyThursday",
  "Good Friday": "day.goodFriday",
  "Holy Saturday (Easter Vigil)": "day.easterVigil",
  "Easter Sunday": "day.easterSunday",
  "2nd Sunday of Easter (Divine Mercy)": "day.easter.mercy",
  "The Ascension of the Lord": "day.ascension",
  "Pentecost Sunday": "day.pentecost",
  "The Most Holy Trinity": "day.trinity",
  "The Most Holy Body and Blood of Christ": "day.corpusChristi",
  "The Most Sacred Heart of Jesus": "day.sacredHeart",
  "Our Lord Jesus Christ, King of the Universe": "day.christTheKing",
  "The Nativity of the Lord": "day.nativity",
  "The Holy Family of Jesus, Mary and Joseph": "day.holyFamily",
  "Mary, the Holy Mother of God": "day.motherOfGod",
  "Second Sunday after the Nativity": "day.christmas2",
  "The Epiphany of the Lord": "day.epiphany",
  "The Baptism of the Lord": "day.baptism",
  // The other solemnities, and the days of the Lord.
  "The Immaculate Conception of the Blessed Virgin Mary": "day.immaculateConception",
  "The Immaculate Conception of the Blessed Virgin Mary, Patroness of the Philippines":
    "day.immaculateConceptionPh",
  "Saint Joseph, Spouse of the Blessed Virgin Mary": "day.joseph",
  "The Annunciation of the Lord": "day.annunciation",
  "The Nativity of Saint John the Baptist": "day.johnTheBaptist",
  "Saints Peter and Paul, Apostles": "day.peterAndPaul",
  "The Assumption of the Blessed Virgin Mary": "day.assumption",
  "The Assumption of the Blessed Virgin Mary, Patronal Feast of Aotearoa New Zealand":
    "day.assumptionNz",
  "All Saints": "day.allSaints",
  "The Commemoration of All the Faithful Departed (All Souls' Day)": "day.allSouls",
  "The Presentation of the Lord": "day.presentation",
  "The Transfiguration of the Lord": "day.transfiguration",
  "The Exaltation of the Holy Cross": "day.holyCross",
  "The Dedication of the Lateran Basilica": "day.lateran",
  "Our Lord Jesus Christ, the Eternal High Priest": "day.highPriest",
  "The Santo Niño (the Holy Child Jesus)": "day.santoNino",
  // Our Lady's.
  "The Visitation of the Blessed Virgin Mary": "day.visitation",
  "The Nativity of the Blessed Virgin Mary": "day.nativityOfMary",
  "The Immaculate Heart of the Blessed Virgin Mary": "day.immaculateHeart",
  "The Blessed Virgin Mary, Mother of the Church": "day.motherOfTheChurch",
  "The Queenship of the Blessed Virgin Mary": "day.queenship",
  "Our Lady of Sorrows": "day.sorrows",
  "Our Lady of the Rosary": "day.rosary",
  "The Presentation of the Blessed Virgin Mary": "day.presentationOfMary",
  "Our Lady of Guadalupe": "day.guadalupe",
  "Our Lady of Walsingham": "day.walsingham",
  "Our Lady, Help of Christians": "day.helpOfChristians",
  // A day of prayer (the United States).
  "Day of Prayer for the Legal Protection of Unborn Children": "day.prayerForTheUnborn",
};

/** The seasons whose weeks are counted, by the words the website's names end with. */
const COUNTED = {
  "of Advent": "advent",
  "of Lent": "lent",
  "of Easter": "easter",
  "in Ordinary Time": "ordinary",
} as const;

/** The days that are a weekday beside something else ("Monday of Holy Week"). */
const WEEKDAYS_BY: readonly (readonly [string, MessageKey])[] = [
  ["of Holy Week", "day.holyWeek"],
  ["within the Octave of Easter", "day.easter.octave"],
  ["after Ash Wednesday", "day.afterAshes"],
  ["after Epiphany", "day.afterEpiphany"],
];

const IN_WORDS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"];

const WEEKDAY = `(${ENGLISH_DAYS.join("|")})`;
const SEASON = `(${Object.keys(COUNTED).join("|")})`;
const A_WEEKDAY = new RegExp(`^${WEEKDAY} of the (\\d+)(?:st|nd|rd|th) Week ${SEASON}$`);
const A_SUNDAY = new RegExp(`^(\\d+)(?:st|nd|rd|th) Sunday ${SEASON}$`);
const A_DAY_BY = new RegExp(`^${WEEKDAY} (${WEEKDAYS_BY.map(([words]) => words).join("|")})$`);
const AN_OCTAVE_DAY = new RegExp(
  `^(${IN_WORDS.join("|")}) Day within the Octave of the Nativity of the Lord$`,
);

const isSeason = (words: string): words is keyof typeof COUNTED =>
  Object.prototype.hasOwnProperty.call(COUNTED, words);

/** The number beside its noun: in French and Portuguese a week is feminine, a Sunday or day not. */
function numbered(n: number, t: Translate, noun: "day" | "week" | "Sunday"): string {
  return ordinalLabel(n, t.locale, noun === "week" ? "f" : "m");
}

/** A number stays on the line of the word it counts ("2. Adventswoche", "Tuần II"). */
function holdNumber(text: string, nth: string, locale: string): string {
  // Latin and Vietnamese count after the noun; the others before it.
  return locale === "la" || locale === "vi"
    ? text.replace(` ${nth} `, `${NO_BREAK}${nth} `)
    : text.replace(`${nth} `, `${nth}${NO_BREAK}`);
}

/** The day's name in the reader's language, or null when the app has no words for it. */
function nameOfDay(t: Translate, name: string): string | null {
  if (Object.prototype.hasOwnProperty.call(NAMES, name)) return t(NAMES[name]!);

  const weekday = A_WEEKDAY.exec(name);
  if (weekday && isSeason(weekday[3]!)) {
    const nth = numbered(Number(weekday[2]), t, "week");
    const said = t(`day.${COUNTED[weekday[3]]}.weekday`, {
      weekday: weekdayLabel(ENGLISH_DAYS.indexOf(weekday[1]!), t.locale),
      nth,
    });
    return capitalised(holdNumber(said, nth, t.locale), t.locale);
  }
  const sunday = A_SUNDAY.exec(name);
  if (sunday && isSeason(sunday[2]!)) {
    const nth = numbered(Number(sunday[1]), t, "Sunday");
    return holdNumber(t(`day.${COUNTED[sunday[2]]}.sunday`, { nth }), nth, t.locale);
  }
  const by = A_DAY_BY.exec(name);
  const key = by ? WEEKDAYS_BY.find(([words]) => words === by[2])?.[1] : undefined;
  if (by && key) {
    const day = weekdayLabel(ENGLISH_DAYS.indexOf(by[1]!), t.locale);
    return capitalised(t(key, { weekday: day }), t.locale);
  }
  const octave = AN_OCTAVE_DAY.exec(name);
  if (octave) {
    const nth = numbered(IN_WORDS.indexOf(octave[1]!) + 1, t, "day");
    return holdNumber(t("day.christmasOctave", { nth }), nth, t.locale);
  }
  const christmas = /^Christmas Weekday \((.+)\)$/.exec(name);
  const date = christmas ? parseEnglishDate(christmas[1]!) : null;
  if (date) {
    const said = formatDayOfYear(date, t.locale).replace(/ /g, NO_BREAK);
    return t("day.christmasWeekday", { date: said });
  }
  // An evening Mass's readings are titled by the day it opens: "Vigil of the 3rd Sunday of
  // Advent", "Vigil of All Saints".
  const vigil = /^Vigil of (the )?(.+)$/.exec(name);
  if (vigil) {
    const next = nameOfDay(t, vigil[2]!) ?? (vigil[1] ? nameOfDay(t, `The ${vigil[2]!}`) : null);
    return next === null ? null : t("day.vigil", { name: next });
  }
  return null;
}

const asSent = (text: string, lang?: string): Said => (lang ? { text, lang } : { text });

/**
 * The day's name ("Freitag der 2. Adventswoche", "연중 제32주일"), or the name of the readings
 * of its evening Mass. `lang` is the language the API says it is in.
 */
export function celebrationWords(t: Translate, name: string, lang?: string): Said {
  if (t.locale === "en" || (lang && lang !== "en")) return asSent(name, lang);
  const said = nameOfDay(t, name.trim());
  return said === null ? asSent(name, lang) : { text: said };
}

const OBLIGATIONS: Readonly<Record<string, MessageKey>> = {
  "Holy day of obligation": "day.obligation",
  "Holy day of obligation (except in the Diocese of Honolulu)": "day.obligationExceptHonolulu",
  "Holy day of obligation in England and Wales": "day.obligationEnglandWales",
  "Not a holy day of obligation this year": "day.obligationNotThisYear",
  "Not a holy day of obligation in the Diocese of Honolulu": "day.obligationNotHonolulu",
};

/** "Día de precepto", "의무 축일": the website's words about a holy day, in the reader's language. */
export function obligationWords(t: Translate, label: string, lang?: string): Said {
  if (t.locale === "en" || (lang && lang !== "en")) return asSent(label, lang);
  const key = Object.prototype.hasOwnProperty.call(OBLIGATIONS, label)
    ? OBLIGATIONS[label]
    : undefined;
  return key ? { text: t(key) } : asSent(label, lang);
}

/**
 * Every colour the day may have, in one phrase, as the website has it: "Rose or violet", "Violet,
 * white or black". The swatches show the first.
 */
export function colourWords(
  t: Translate,
  day: Pick<LiturgicalDay, "color" | "colorOptions">,
): string | null {
  const may = day.colorOptions?.length ? day.colorOptions : day.color ? [day.color] : [];
  const names = may.map((colour, i) => {
    const name = t(`liturgical.${normalizeLiturgicalColor(colour)}`);
    // Only the first one begins the phrase; a colour is a noun in German.
    return i === 0 || t.locale === "de" ? name : name.toLowerCase();
  });
  const last = names.pop();
  if (!last || !names.length) return last ?? null;
  return t("liturgical.choice", { first: names.join(t.locale === "zh" ? "、" : ", "), last });
}

/**
 * What the website says beside the day's rank: that it is a holy day of obligation, and where, or
 * that it is none this year. Its words decide, not `holyDayOfObligation`: for a reader in Britain
 * that is null (Scotland and Northern Ireland keep other days), and the words say where it is one.
 */
export const dayObligation = (
  t: Translate,
  day: Pick<LiturgicalDay, "obligationLabel" | "lang">,
): Said | null => (day.obligationLabel ? obligationWords(t, day.obligationLabel, day.lang) : null);

/** "42 and 43" → "42–43": a psalm the two countings cut differently is two psalms in a row. */
const psalms = (numbers: string) => numbers.replace(/ and /g, "–");

/** "42:4, 42:5" → "42:4-5": the verses one modern verse is cut into, one after the other. */
function verseRuns(verses: string): string[] {
  const all = verses.split(", ");
  const [chapter, first] = all[0]!.split(":");
  if (all.length < 2 || !all.every((v) => v.startsWith(`${chapter}:`))) return all;
  return [`${chapter}:${first}-${all[all.length - 1]!.split(":")[1]}`];
}

/** "modern 43:4 spans Douay 42:4, 42:5; modern 5:3-4 is one Douay verse (5:3)", in figures. */
function dividedVerses(t: Translate, parts: string): string | null {
  const said: string[] = [];
  for (const part of parts.split("; ")) {
    const m =
      /^modern (\S+) spans Douay ([\d:, ]+)$/.exec(part) ??
      /^modern (\S+) is one Douay verse \(([\d:]+)\)$/.exec(part);
    if (!m) return null;
    said.push(
      t("readings.note.dividedVerse", {
        modern: verseWords(t.locale, m[1]!),
        douay: passageList(
          t.locale,
          verseRuns(m[2]!).map((v) => verseWords(t.locale, v)),
        ),
      }),
    );
  }
  return passageList(t.locale, said);
}

/** Every sentence the website writes under a reading, and the words for it. */
const READING_NOTES: readonly (readonly [
  RegExp,
  (t: Translate, m: RegExpExecArray) => string | null,
])[] = [
  [
    /^Psalms? ([\d ,and]+) of the lectionary (?:is|are) Psalms? ([\d ,and]+) in the Douay-Rheims \(Vulgate\) numbering\.(?: |$)/,
    (t, m) => t("readings.note.psalm", { a: psalms(m[1]!), b: psalms(m[2]!) }),
  ],
  [
    /^Verse numbers follow the Douay-Rheims: ([^.]+?)(?: \(Vulgate numbering\))?\.(?: |$)/,
    (t, m) => t("readings.note.verses", { verses: referenceWords(t, m[1]!, { douay: true }).text }),
  ],
  [
    /^The Douay-Rheims divides verses differently here: ([^.]+)\.(?: |$)/,
    (t, m) => {
      const verses = dividedVerses(t, m[1]!);
      return verses && t("readings.note.divided", { verses });
    },
  ],
  [
    /^Where the lectionary reads only part of a verse \(a\/b\/c\), the whole Douay-Rheims verse is shown\.(?: |$)/,
    (t) => t("readings.note.partial"),
  ],
  [
    /^The citation offers (\d+) alternative readings; the first is shown\.(?: |$)/,
    (t, m) => t("readings.note.choice", { count: m[1]! }),
  ],
  [/^Text withheld: .+$/, (t) => t("readings.note.withheld")],
];

/** The note under a reading: how the Douay-Rheims, whose text is shown, numbers it. */
export function readingNoteWords(t: Translate, note: string): Said {
  if (t.locale === "en") return { text: note };
  const said: string[] = [];
  let rest = note.trim();
  while (rest) {
    let words: string | null = null;
    for (const [pattern, say] of READING_NOTES) {
      const m = pattern.exec(rest);
      if (!m) continue;
      words = say(t, m);
      rest = rest.slice(m[0].length).trim();
      break;
    }
    // One sentence the app does not know: the whole note stays in the website's English.
    if (words === null) return { text: note, lang: "en" };
    said.push(words);
  }
  return { text: said.join(t.locale === "zh" ? "" : " ") };
}

/** Each whole note the website writes over a day's readings. */
const MASS_NOTES: Readonly<Record<string, MessageKey>> = {
  "No Mass is celebrated on Good Friday. These are the readings of the Celebration of the Passion of the Lord.":
    "mass.note.goodFriday",
  "Holy Saturday has no Mass during the day. The Easter Vigil, celebrated after nightfall, is the first Mass of Easter.":
    "mass.note.holySaturday",
  "Any readings from the Masses for the Dead may be used. These are among them.":
    "mass.note.allSouls",
  "These are the weekday's readings. For the Day of Prayer, any readings from the Mass For Giving Thanks to God for the Gift of Human Life or the Mass For Peace and Justice may be used.":
    "mass.note.unborn",
  "This is Thanksgiving Day in the United States. Any readings from the Mass In Thanksgiving to God may be used.":
    "mass.note.thanksgiving",
  "This is Independence Day in the United States. Any readings from the Mass For the Country or a City or the Mass For Peace and Justice may be used.":
    "mass.note.independence",
  "The readings of this celebration are proper to this country's Lectionary and are not yet in Via Fidei.":
    "mass.note.national",
};
const SIXTH_SUNDAY =
  /^Where the Ascension is kept next Sunday, the Second Reading and Gospel of the Seventh Sunday of Easter \(Lectionary (\d+)\) may be read at this Mass\.$/;
const ASCENSION =
  /^In the ecclesiastical provinces of Boston, Hartford, New York, Omaha and Philadelphia, the Ascension of the Lord is kept on Thursday, (\p{L}+ \d+), as a holy day of obligation\. All other provinces of the United States keep it on Sunday, (\p{L}+ \d+)\.$/u;

/** The note over a day's readings: what the calendar says of that day's Mass. */
export function massNoteWords(t: Translate, note: string): Said {
  if (t.locale === "en") return { text: note };
  const key = Object.prototype.hasOwnProperty.call(MASS_NOTES, note) ? MASS_NOTES[note] : undefined;
  if (key) return { text: t(key) };
  const sixth = SIXTH_SUNDAY.exec(note);
  if (sixth) return { text: t("mass.note.sixthSunday", { number: sixth[1]! }) };
  const ascension = ASCENSION.exec(note);
  const thursday = ascension ? parseEnglishDate(ascension[1]!) : null;
  const sunday = ascension ? parseEnglishDate(ascension[2]!) : null;
  if (thursday && sunday) {
    const said = (day: { month: number; day: number }) =>
      formatDayOfYear(day, t.locale).replace(/ /g, NO_BREAK);
    return { text: t("mass.note.ascension", { thursday: said(thursday), sunday: said(sunday) }) };
  }
  return { text: note, lang: "en" };
}
