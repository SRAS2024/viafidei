/**
 * The day's liturgical words in the reader's language. The API sends them in English (as the
 * website's calendar names them), with a code beside each: the rank (`WEEKDAY`), the season
 * (`advent`), each reading's kind (`FIRST_READING`) and each Mass's variant. Where the English
 * is the calendar's own word for that code, the app's dictionary says it, and so it does the few
 * the website writes in a code's place ("Paschal Triduum", the Easter Vigil's "Third Reading");
 * anything else stays as the API sends it. The day's own name is ./dayWords.ts's.
 * The evening Mass is named as the website names it (`site:mass.evening`, `site:mass.vigil.*`).
 *
 * Pure and tested (__tests__/liturgy-words.test.ts, polish-14-day.test.ts).
 */
import type { LiturgicalDay, ReadingSection } from "@/api/types";
import type { MessageKey, Translate } from "@/i18n";
import { weekdayLabel } from "@/i18n/format";
import siteEn from "@/i18n/site/en.json";
import { celebrationWords } from "./dayWords";
import { fromCivil } from "./time";

type Words = Record<string, { en: string; key: MessageKey }>;

/** The website's English for each rank (src/lib/content-shared/liturgical-calendar.ts). */
const RANKS: Words = {
  SOLEMNITY: { en: "Solemnity", key: "liturgy.rank.solemnity" },
  FEAST: { en: "Feast", key: "liturgy.rank.feast" },
  MEMORIAL: { en: "Memorial", key: "liturgy.rank.memorial" },
  COMMEMORATION: { en: "Commemoration", key: "liturgy.rank.commemoration" },
  SUNDAY: { en: "Sunday", key: "liturgy.rank.sunday" },
  WEEKDAY: { en: "Weekday", key: "liturgy.rank.weekday" },
};

const SEASONS: Words = {
  advent: { en: "Advent", key: "liturgy.season.advent" },
  christmas: { en: "Christmas", key: "liturgy.season.christmas" },
  ordinary: { en: "Ordinary Time", key: "liturgy.season.ordinary" },
  lent: { en: "Lent", key: "liturgy.season.lent" },
  triduum: { en: "Sacred Triduum", key: "liturgy.season.triduum" },
  easter: { en: "Easter", key: "liturgy.season.easter" },
};

/** The Lectionary's default heading for each kind (src/lib/content-shared/lectionary.ts). */
const READINGS: Words = {
  FIRST_READING: { en: "First Reading", key: "liturgy.reading.first" },
  PSALM: { en: "Responsorial Psalm", key: "liturgy.reading.psalm" },
  SECOND_READING: { en: "Second Reading", key: "liturgy.reading.second" },
  ACCLAMATION: { en: "Gospel Acclamation", key: "liturgy.reading.acclamation" },
  GOSPEL: { en: "Gospel", key: "liturgy.reading.gospel" },
  OTHER: { en: "Reading", key: "liturgy.reading.other" },
};

/** What the website writes in a rank's place (liturgicalRankLabel), where none is printed. */
const RANK_PHRASES: Readonly<Record<string, MessageKey>> = {
  "Paschal Triduum": "liturgy.season.triduum",
  "Kept as a solemnity": "liturgy.rank.asSolemnity",
  "Day of prayer": "liturgy.rank.dayOfPrayer",
};

/** The Easter Vigil's readings after the second, which have one code between them (`OTHER`). */
const VIGIL_READINGS: Readonly<Record<string, MessageKey>> = {
  "Third Reading": "liturgy.reading.third",
  "Fourth Reading": "liturgy.reading.fourth",
  "Fifth Reading": "liturgy.reading.fifth",
  "Sixth Reading": "liturgy.reading.sixth",
  "Seventh Reading": "liturgy.reading.seventh",
  Epistle: "liturgy.reading.epistle",
};

/** The words for the API's own label, in a language other than its English. */
function phrase(
  table: Readonly<Record<string, MessageKey>>,
  label: string | undefined,
  t: Translate,
): string | undefined {
  if (!label || t.locale === "en") return undefined;
  const key = Object.prototype.hasOwnProperty.call(table, label) ? table[label] : undefined;
  return key && t(key);
}

function word(table: Words, code: string | undefined, label: string | undefined, t: Translate) {
  const w = code ? table[code] : undefined;
  return w && label === w.en ? t(w.key) : label;
}

/** The day's rank ("Wochentag"), or the API's own words when the app has none for them. */
export function rankLabel(t: Translate, day: Pick<LiturgicalDay, "rank" | "rankLabel">) {
  return phrase(RANK_PHRASES, day.rankLabel, t) ?? word(RANKS, day.rank, day.rankLabel, t);
}

/** The day's season ("Adwent"), or the API's own words when they are not the code's. */
export function seasonLabel(t: Translate, day: Pick<LiturgicalDay, "season" | "seasonLabel">) {
  return word(SEASONS, day.season, day.seasonLabel, t);
}

/** A reading's heading ("Erste Lesung", at the Easter Vigil "Siebte Lesung"), or the table's own. */
export function readingLabel(t: Translate, section: Pick<ReadingSection, "kind" | "label">) {
  return (
    phrase(VIGIL_READINGS, section.label, t) ??
    word(READINGS, section.kind, section.label, t) ??
    section.label
  );
}

const EN_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** A day of the week in the reader's language ("Samstag", "sobota", "토요일"). */
export function weekdayName(date: string, locale: string): string {
  const weekday = fromCivil(date).getDay();
  try {
    return weekdayLabel(weekday, locale);
  } catch {
    return EN_WEEKDAYS[weekday]!;
  }
}

const SITE_EN = siteEn as Record<string, string>;
/** The website's English Mass names (vigils and the Ascension's), by their English. */
const MASS_KEYS: ReadonlyMap<string, string> = new Map(
  Object.entries(SITE_EN)
    .filter(([k]) => k.startsWith("mass.vigil.") || k.startsWith("mass.ascension."))
    .map(([k, v]) => [v, k]),
);

/** A feast's evening Mass by its short English name ("Christmas Vigil"), as the website says it. */
function vigilName(t: Translate, english: string): string | undefined {
  const key = MASS_KEYS.get(english);
  if (key?.startsWith("mass.vigil.")) return t(`site:${key}`);
  if (t.locale === "en") return undefined;
  // Two countries' own feasts have no such name in the website's dictionaries: the Philippines'
  // Santo Niño (without the words in brackets after it), and a patron's, whose name stays as it is.
  if (english === "Santo Niño Vigil") {
    return t("day.vigil", { name: t("day.santoNino").replace(/\s*[(（].+[)）]$/, "") });
  }
  const patron = /^(Saints? .+) Vigil$/.exec(english)?.[1];
  return patron && t("day.vigil", { name: patron });
}

/**
 * One of the Masses a date offers, in the reader's language: "Saturday Mass" (the day's own)
 * as the app's `liturgy.massOfDay`; "Sunday Vigil (Saturday evening)" as the website names it
 * (`site:mass.vigil.sunday` in `site:mass.evening`); the Ascension's observances by their own
 * website words; a feast's own Mass by the feast ("The Ascension of the Lord"). Any other name
 * stays as the API sends it.
 */
export function massLabel(t: Translate, mass: { label: string }, date: string): string {
  const day = fromCivil(date).getDay();
  if (mass.label === `${EN_WEEKDAYS[day]} Mass`) {
    return t("liturgy.massOfDay", { weekday: weekdayName(date, t.locale) });
  }
  const whole = MASS_KEYS.get(mass.label);
  if (whole) return t(`site:${whole}`);
  const evening = /^(.+) \((\w+) evening\)$/.exec(mass.label);
  const vigil = evening ? vigilName(t, evening[1]!) : undefined;
  if (evening && vigil && evening[2] === EN_WEEKDAYS[day]) {
    return t("site:mass.evening", { vigil, weekday: weekdayName(date, t.locale) });
  }
  return celebrationWords(t, mass.label, "en").text;
}
