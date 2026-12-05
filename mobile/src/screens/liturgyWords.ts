/**
 * The day's liturgical words in the reader's language. The API sends them in English (as the
 * website's calendar names them), with a code beside each: the rank (`WEEKDAY`), the season
 * (`advent`), each reading's kind (`FIRST_READING`) and each Mass's variant. Where the English
 * is the calendar's own word for that code, the app's dictionary says it; anything else (a
 * table's own heading, "Paschal Triduum", a celebration's name) stays as the API sends it.
 * The evening Mass is named as the website names it (`site:mass.evening`, `site:mass.vigil.*`).
 *
 * Pure and tested (__tests__/liturgy-words.test.ts).
 */
import type { LiturgicalDay, ReadingSection } from "@/api/types";
import type { MessageKey, Translate } from "@/i18n";
import siteEn from "@/i18n/site/en.json";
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

function word(table: Words, code: string | undefined, label: string | undefined, t: Translate) {
  const w = code ? table[code] : undefined;
  return w && label === w.en ? t(w.key) : label;
}

/** The day's rank ("Wochentag"), or the API's own words when they are not the code's. */
export function rankLabel(t: Translate, day: Pick<LiturgicalDay, "rank" | "rankLabel">) {
  return word(RANKS, day.rank, day.rankLabel, t);
}

/** The day's season ("Adwent"), or the API's own words when they are not the code's. */
export function seasonLabel(t: Translate, day: Pick<LiturgicalDay, "season" | "seasonLabel">) {
  return word(SEASONS, day.season, day.seasonLabel, t);
}

/** A reading's heading ("Erste Lesung"), or the table's own (the Easter Vigil's readings). */
export function readingLabel(t: Translate, section: Pick<ReadingSection, "kind" | "label">) {
  return word(READINGS, section.kind, section.label, t) ?? section.label;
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
// Intl has no Latin: the Church's own names for the days (as the website writes them).
const LATIN_WEEKDAYS = [
  "Dominica",
  "Feria secunda",
  "Feria tertia",
  "Feria quarta",
  "Feria quinta",
  "Feria sexta",
  "Sabbato",
] as const;

/** A day of the week in the reader's language ("Samstag", "sobota", "토요일"). */
export function weekdayName(date: string, locale: string): string {
  const d = fromCivil(date);
  if (locale === "la") return LATIN_WEEKDAYS[d.getDay()]!;
  try {
    return new Intl.DateTimeFormat(locale === "tl" ? "fil" : locale, { weekday: "long" }).format(d);
  } catch {
    return EN_WEEKDAYS[d.getDay()]!;
  }
}

const SITE_EN = siteEn as Record<string, string>;
/** The website's English Mass names (vigils and the Ascension's), by their English. */
const MASS_KEYS: ReadonlyMap<string, string> = new Map(
  Object.entries(SITE_EN)
    .filter(([k]) => k.startsWith("mass.vigil.") || k.startsWith("mass.ascension."))
    .map(([k, v]) => [v, k]),
);

/**
 * One of the Masses a date offers, in the reader's language: "Saturday Mass" (the day's own)
 * as the app's `liturgy.massOfDay`; "Sunday Vigil (Saturday evening)" as the website names it
 * (`site:mass.vigil.sunday` in `site:mass.evening`); the Ascension's observances by their own
 * website words. Any other name stays as the API sends it.
 */
export function massLabel(t: Translate, mass: { label: string }, date: string): string {
  const day = fromCivil(date).getDay();
  if (mass.label === `${EN_WEEKDAYS[day]} Mass`) {
    return t("liturgy.massOfDay", { weekday: weekdayName(date, t.locale) });
  }
  const whole = MASS_KEYS.get(mass.label);
  if (whole) return t(`site:${whole}`);
  const evening = /^(.+) \((\w+) evening\)$/.exec(mass.label);
  const vigil = evening ? MASS_KEYS.get(evening[1]!) : undefined;
  if (evening && vigil?.startsWith("mass.vigil.") && evening[2] === EN_WEEKDAYS[day]) {
    return t("site:mass.evening", {
      vigil: t(`site:${vigil}`),
      weekday: weekdayName(date, t.locale),
    });
  }
  return mass.label;
}
