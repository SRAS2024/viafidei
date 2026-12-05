/**
 * Liturgical calendar engine (spec — "Liturgical Calendar: seasons, readings
 * cycle, Jubilee years").
 *
 * Pure, deterministic computation of the liturgical day for any civil date:
 * season, colour, lectionary cycles, the date of Easter (Computus), the exact
 * Proper-of-Time celebration, the Proper-of-Saints overlay (solemnities,
 * feasts, obligatory memorials) with the precedence and transfer rules of the
 * Universal Norms on the Liturgical Year and the Calendar (UNLY, Table of
 * Liturgical Days), and the national variant used by the site's readings
 * source (the Dioceses of the United States).
 *
 * Everything works on the date's civil year/month/day in UTC so it is
 * timezone-safe: the caller supplies the visitor's local calendar date and
 * gets the same answer regardless of where the server runs. This module is
 * the SINGLE SOURCE OF TRUTH for the calendar: the Python brain reads a JSON
 * export of it (scripts/lectionary/export-golden.ts) and the Admin Worker's
 * seasonal scorer imports from here.
 *
 * The daily Mass readings themselves live in the lectionary table, keyed on
 * `lectionaryKey` (+ `sundayCycle` / `weekdayCycle`).
 */
export type LiturgicalSeason = "advent" | "christmas" | "ordinary" | "lent" | "triduum" | "easter";

/**
 * Which calendar to compute.
 *  - "roman-general": the General Roman Calendar (Epiphany 6 Jan, Ascension
 *    and Corpus Christi on Thursday, Baptism on the Sunday after 6 Jan).
 *  - "roman-us": the calendar of the Dioceses of the United States (Epiphany
 *    on the Sunday 2–8 Jan, Ascension on the 7th Sunday of Easter except in
 *    the provinces that keep Thursday, Corpus Christi on the Sunday after
 *    Trinity, the Baptism on Monday when Epiphany is 7/8 Jan, the US proper
 *    feasts/memorials, and the US holy-day-of-obligation rules).
 */
export type LiturgicalCalendarId =
  | "roman-general"
  | "roman-us"
  | "roman-ca"
  | "roman-gb-eng"
  | "roman-gb-wls"
  | "roman-ie"
  | "roman-au"
  | "roman-nz"
  | "roman-ph";

/**
 * The national calendars of the Latin Church this engine computes besides the General
 * Roman Calendar and the United States' (see CALENDAR_RULES and NATIONAL_SANCTORAL for
 * their sources). Solemnities, feasts and obligatory memorials are modelled; optional
 * memorials are not, as for the United States.
 *  - "roman-ca": Canada (CCCB Ordo and Ordo Pastoral Notes).
 *  - "roman-gb-eng" / "roman-gb-wls": England / Wales (CBCEW Liturgy Office).
 *  - "roman-ie": Ireland, Northern Ireland included (ICBC National Proper, 2009).
 *  - "roman-au": Australia (ACBC National Liturgical Council; Liturgy Brisbane).
 *  - "roman-nz": New Zealand (NZCBC National Calendars 2024-2027; the bishops'
 *    statement on holy days, 1998; not every proper celebration is included yet).
 *  - "roman-ph": the Philippines (CBCP complementary norms: transfers and holy days;
 *    the national proper celebrations are not yet included).
 */
export const NATIONAL_CALENDARS = [
  "roman-ca",
  "roman-gb-eng",
  "roman-gb-wls",
  "roman-ie",
  "roman-au",
  "roman-nz",
  "roman-ph",
] as const satisfies readonly LiturgicalCalendarId[];

/**
 * A calendar's own rules (Universal Norms on the Liturgical Year 7 lets a conference
 * keep the Epiphany, the Ascension and Corpus Christi on a Sunday).
 *  - `epiphany`: "jan6"; "sunday" (the Sunday from 2 to 8 January); "jan6-weekend" (6
 *    January, or the Sunday next to it when it falls on a Saturday or a Monday).
 *  - `satMonToSunday`: solemnities kept on the Sunday next to them when they fall on a
 *    Saturday (the Sunday after) or a Monday (the Sunday before).
 *  - `sundayToMonday`: celebrations kept on the Monday when they fall on a Sunday.
 *  - `holyDays`: the weekday holy days of obligation (keys); the United States' are
 *    worked out by its own rules (holyDayOfObligation).
 */
interface CalendarRules {
  epiphany: "jan6" | "sunday" | "jan6-weekend";
  ascensionSunday: boolean;
  corpusChristiSunday: boolean;
  /** A key, or a key limited to the years it was so kept (`from`, `except`). */
  satMonToSunday: readonly (string | { key: string; from: number; except?: readonly number[] })[];
  sundayToMonday?: readonly string[];
  holyDays: readonly string[];
}

const ENGLAND_AND_WALES: CalendarRules = {
  // CBCEW, "Holydays of Obligation" (liturgyoffice.org.uk/Calendar/Holydays.shtml) and
  // the Congregation for Divine Worship's decree Prot. 180/17 (4 August 2017).
  epiphany: "jan6-weekend",
  ascensionSunday: false,
  corpusChristiSunday: true,
  satMonToSunday: ["sts-peter-and-paul", "assumption", "all-saints"],
  holyDays: ["nativity", "epiphany", "ascension", "sts-peter-and-paul", "assumption", "all-saints"],
};

export const CALENDAR_RULES: Readonly<Record<LiturgicalCalendarId, CalendarRules>> = {
  "roman-general": {
    epiphany: "jan6",
    ascensionSunday: false,
    corpusChristiSunday: false,
    satMonToSunday: [],
    holyDays: [
      "mary-mother-of-god",
      "epiphany",
      "st-joseph",
      "ascension",
      "corpus-christi",
      "sts-peter-and-paul",
      "assumption",
      "all-saints",
      "immaculate-conception",
      "nativity",
    ],
  },
  "roman-us": {
    epiphany: "sunday",
    ascensionSunday: true,
    corpusChristiSunday: true,
    satMonToSunday: [],
    holyDays: [],
  },
  // CCCB, Ordo Pastoral Notes (2023, rev. 2025), Note 15: two holy days besides Sundays.
  "roman-ca": {
    epiphany: "sunday",
    ascensionSunday: true,
    corpusChristiSunday: true,
    satMonToSunday: [],
    holyDays: ["mary-mother-of-god", "nativity"],
  },
  "roman-gb-eng": ENGLAND_AND_WALES,
  "roman-gb-wls": ENGLAND_AND_WALES,
  // ICBC, "Catechetical Resources for Holy Days of Obligation" (14 Aug 2013); the
  // Archdiocese of Dublin's Diocesan Diary 2026 (Epiphany 6 Jan, Ascension and Corpus
  // Christi on Sunday).
  "roman-ie": {
    epiphany: "jan6",
    ascensionSunday: true,
    corpusChristiSunday: true,
    satMonToSunday: [],
    holyDays: [
      "immaculate-conception",
      "nativity",
      "epiphany",
      "st-patrick",
      "assumption",
      "all-saints",
    ],
  },
  // ACBC National Liturgical Council, "Holy Days of Obligation".
  "roman-au": {
    epiphany: "sunday",
    ascensionSunday: true,
    corpusChristiSunday: true,
    satMonToSunday: [],
    holyDays: ["nativity", "assumption"],
  },
  // NZCBC, "Holy Days of Obligation in New Zealand" (1 September 1998): Christmas and the
  // Assumption besides Sundays, holy days "whenever they fall, including Saturdays and
  // Mondays"; the Epiphany, the Ascension and the Body and Blood of Christ on Sundays (the
  // Epiphany on the Sunday from 2 to 8 January: Universal Norms 7). The National Calendars
  // print Ascension and Body and Blood "Sunday" (2024-2027).
  // The Assumption on a Saturday or a Monday has been moved to the Sunday next to it from
  // 2015, announced year by year [S unless noted]: 2015 and 2016, the NZCBC secretary to
  // NZ Catholic (4 August 2015; Monday 15 August 2016 → Sunday 14 August); 2022, a parish
  // bulletin relaying the bishops' conference (Sunday 14 August); 2026, the National
  // Calendar [R] (Saturday 15 August → Sunday 16 August). 2020 was kept on the Saturday
  // (the National Liturgy Office's 2020 parish resource). Before 2015 the 1998 rule held.
  // Saint Peter Chanel on a Sunday is kept on the Monday (National Calendar 2024: 29 April).
  "roman-nz": {
    epiphany: "sunday",
    ascensionSunday: true,
    corpusChristiSunday: true,
    satMonToSunday: [{ key: "assumption", from: 2015, except: [2020] }],
    sundayToMonday: ["st-peter-chanel"],
    holyDays: ["nativity", "assumption"],
  },
  // CBCP, Updated Complementary Norms to the 1983 Code (recognitio 1985): three holy
  // days; "Epiphany, Ascension and Corpus Christi" on the nearest Sunday (the Sunday
  // from 2 to 8 January for the Epiphany, as the Universal Norms 7 give it).
  "roman-ph": {
    epiphany: "sunday",
    ascensionSunday: true,
    corpusChristiSunday: true,
    satMonToSunday: [],
    holyDays: ["mary-mother-of-god", "immaculate-conception", "nativity"],
  },
};

export interface LiturgicalCalendarOptions {
  /** Defaults to "roman-us": the site's readings source (USCCB) follows it. */
  calendar?: LiturgicalCalendarId;
  /**
   * "roman-us" only: keep the Ascension on Thursday, as the ecclesiastical provinces
   * in `ASCENSION_THURSDAY_PROVINCES` do.
   */
  ascensionOnThursday?: boolean;
}

/**
 * How an address names a calendar (?calendar=): none for the United States', the site's
 * default; "general" for the General Roman Calendar; the country otherwise.
 */
export const CALENDAR_PARAMS: Readonly<Record<LiturgicalCalendarId, string | null>> = {
  "roman-us": null,
  "roman-general": "general",
  "roman-ca": "ca",
  "roman-gb-eng": "gb-eng",
  "roman-gb-wls": "gb-wls",
  "roman-ie": "ie",
  "roman-au": "au",
  "roman-nz": "nz",
  "roman-ph": "ph",
};

/** The calendar an address's ?calendar= names, or null for none it knows. */
export function calendarForParam(value: string | null | undefined): LiturgicalCalendarId | null {
  if (!value) return null;
  const found = (Object.keys(CALENDAR_PARAMS) as LiturgicalCalendarId[]).find(
    (id) => CALENDAR_PARAMS[id] === value,
  );
  return found ?? null;
}

/** Default calendar for the whole site (the readings source is the USCCB). */
export const DEFAULT_LITURGICAL_CALENDAR: LiturgicalCalendarId = "roman-us";

/** The provinces that keep the Ascension on Thursday, as the USCCB calendars of 2026-2028 print them. */
const ASCENSION_THURSDAY_PROVINCES = "Boston, Hartford, New York, Omaha and Philadelphia";

export interface LiturgicalDay {
  /** Normalised ISO date (YYYY-MM-DD). */
  date: string;
  season: LiturgicalSeason;
  seasonLabel: string;
  /** Colour of the day's celebration (e.g. Red on a martyr's feast). */
  color: string;
  sundayCycle: "A" | "B" | "C";
  weekdayCycle: "I" | "II";
  isJubileeYear: boolean;
}

const SEASON_LABELS: Record<LiturgicalSeason, string> = {
  advent: "Advent",
  christmas: "Christmas",
  ordinary: "Ordinary Time",
  lent: "Lent",
  triduum: "Sacred Triduum",
  easter: "Easter",
};

function utc(year: number, month1to12: number, day: number): Date {
  return new Date(Date.UTC(year, month1to12 - 1, day));
}

function addDays(date: Date, n: number): Date {
  return new Date(date.getTime() + n * 86_400_000);
}

/** Strips any time-of-day, keeping the UTC calendar date. */
function startOfUtcDay(date: Date): Date {
  return utc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/**
 * The dates a visitor can ask for. The revised General Roman Calendar took effect in
 * 1970, so these rules say nothing true of an earlier year; and the USCCB's reading
 * pages are addressed by a two-digit year, which a later century would point at the
 * wrong year's page.
 */
export const FIRST_CALENDAR_DATE = "1970-01-01";
export const LAST_CALENDAR_DATE = "2099-12-31";

/** A device's YYYY-MM-DD at UTC midnight, which is what the helpers here read. */
export function civilDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return utc(year, month, day);
}

/**
 * A date a visitor asked for by hand, in a URL or a date field: the day itself, or
 * null when it is not a real YYYY-MM-DD within the calendar's years.
 */
export function parseCivilDate(raw: unknown): Date | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  // The format sorts as the dates do. Inside these years Date.UTC needs no care
  // either: it reads the years 0 to 99 as 1900 to 1999.
  if (raw < FIRST_CALENDAR_DATE || raw > LAST_CALENDAR_DATE) return null;
  const date = civilDate(raw);
  // February 30 rolls over into March, and is caught by coming back different.
  return iso(date) === raw ? date : null;
}

function iso(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function mmdd(date: Date): string {
  return `${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function dayDiff(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

/** Sunday on or before a date. */
function sundayOnOrBefore(date: Date): Date {
  return addDays(date, -date.getUTCDay());
}

function sameDay(a: Date, b: Date): boolean {
  return a.getTime() === b.getTime();
}

/**
 * Date of Easter Sunday for a Gregorian year (Meeus/Jones/Butcher Computus).
 * Returns the 1-based month (3 = March, 4 = April) and day.
 */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

function easterDate(year: number): Date {
  const { month, day } = easterSunday(year);
  return utc(year, month, day);
}

/** First Sunday of Advent: the last Sunday on or before December 24, minus three weeks. */
function firstSundayOfAdvent(year: number): Date {
  const dec24 = utc(year, 12, 24);
  const fourthSunday = addDays(dec24, -dec24.getUTCDay());
  return addDays(fourthSunday, -21);
}

/** The civil year in which the current liturgical year's Advent began. */
function adventStartYear(date: Date): number {
  const y = date.getUTCFullYear();
  return date.getTime() >= firstSundayOfAdvent(y).getTime() ? y : y - 1;
}

/** Epiphany by the calendar's rule (CALENDAR_RULES). */
function epiphanyDate(year: number, calendar: LiturgicalCalendarId): Date {
  const rule = CALENDAR_RULES[calendar].epiphany;
  const jan6 = utc(year, 1, 6);
  if (rule === "jan6") return jan6;
  if (rule === "jan6-weekend") {
    const dow = jan6.getUTCDay();
    return dow === 6 ? addDays(jan6, 1) : dow === 1 ? addDays(jan6, -1) : jan6;
  }
  const jan2 = utc(year, 1, 2);
  return addDays(jan2, (7 - jan2.getUTCDay()) % 7);
}

/**
 * The Baptism of the Lord, closing the Christmas season.
 *  - General calendar: the Sunday after 6 January (UNLY 38) — 13 January when
 *    6 January is itself a Sunday.
 *  - US: the Sunday after Epiphany, or the Monday after Epiphany when Epiphany
 *    falls on 7 or 8 January (Ordinary Time then begins on the Tuesday).
 */
function baptismDate(year: number, calendar: LiturgicalCalendarId): Date {
  const epiphany = epiphanyDate(year, calendar);
  const dow = epiphany.getUTCDay();
  // A Sunday Epiphany on 7 or 8 January: the Baptism is the Monday after (UNLY 38).
  if (dow === 0) return epiphany.getUTCDate() >= 7 ? addDays(epiphany, 1) : addDays(epiphany, 7);
  return addDays(epiphany, 7 - dow);
}

/** Holy Family: the Sunday in the Christmas octave, or Dec 30 if Christmas is a Sunday. */
function holyFamilyDate(year: number): Date {
  const christmas = utc(year, 12, 25);
  if (christmas.getUTCDay() === 0) return utc(year, 12, 30);
  return addDays(christmas, 7 - christmas.getUTCDay());
}

/** Sunday lectionary cycle (A/B/C) for the liturgical year containing the date. */
export function sundayCycle(input: Date): "A" | "B" | "C" {
  const r = ((adventStartYear(startOfUtcDay(input)) % 3) + 3) % 3;
  return r === 0 ? "A" : r === 1 ? "B" : "C";
}

/** Weekday lectionary cycle: Year I in odd liturgical years, Year II in even. */
export function weekdayCycle(input: Date): "I" | "II" {
  const liturgicalYearNumber = adventStartYear(startOfUtcDay(input)) + 1;
  return liturgicalYearNumber % 2 === 1 ? "I" : "II";
}

/** Ordinary jubilees fall every 25 years (… 2000, 2025, 2050 …). */
export function isJubileeYear(year: number): boolean {
  return year % 25 === 0;
}

/**
 * Link to the official daily Mass readings (USCCB) for a date. The full
 * lectionary is not reproduced here; this points at the authoritative
 * source, whose URLs are keyed by MMDDYY.
 */
export function usccbReadingsUrl(input: Date): string {
  const date = startOfUtcDay(input);
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const yy = String(date.getUTCFullYear() % 100).padStart(2, "0");
  return `https://bible.usccb.org/bible/readings/${mm}${dd}${yy}.cfm`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Year context: every Easter/Advent/Epiphany-anchored date of a civil year for
// a given calendar, plus the resolved Proper-of-Saints placements (after the
// UNLY precedence, transfer and omission rules). Memoised per (year, calendar).
// ─────────────────────────────────────────────────────────────────────────────

export type LiturgicalRank =
  | "SOLEMNITY"
  | "FEAST"
  | "MEMORIAL"
  | "COMMEMORATION"
  | "SUNDAY"
  | "WEEKDAY";

export type SanctoralRank = "SOLEMNITY" | "FEAST" | "MEMORIAL" | "COMMEMORATION";

/**
 * How a sanctoral celebration's readings relate to the weekday readings, as the
 * USCCB calendar and daily pages print them.
 *  - "proper": the Proper of Saints supplies the whole formulary (solemnities,
 *    feasts, and the memorial of Mary, Mother of the Church); look the readings
 *    up under the sanctoral `key`.
 *  - "proper-first": the first reading and psalm are proper, the acclamation and
 *    Gospel are the weekday's (Timothy and Titus, Barnabas).
 *  - "proper-gospel": the acclamation and Gospel are proper, the first reading
 *    and psalm are the weekday's (Martha, Passion of John the Baptist, Our Lady
 *    of Sorrows, Guardian Angels, Immaculate Heart).
 *  - "ferial": the weekday readings are used (`lectionaryKey === temporalKey`);
 *    the memorial only changes the celebration heading and colour.
 *  - "national": a national celebration whose readings are proper to that country's
 *    Lectionary, which Via Fidei does not have: no readings are shown, never another
 *    day's (see NATIONAL_READINGS_NOTE).
 *
 * `resolveDayReadings` in lectionary.ts is what puts the two halves together.
 */
export type SanctoralReadings = "proper" | "proper-first" | "proper-gospel" | "ferial" | "national";

export interface SanctoralEntry {
  month: number;
  day: number;
  key: string;
  celebration: string;
  rank: SanctoralRank;
  color: string;
  readings: SanctoralReadings;
  /** Feast of the Lord (UNLY Table rank 5): outranks Sundays of Christmas/OT. */
  ofTheLord?: boolean;
  /** Present only in the given calendars (absent = General Roman Calendar). */
  calendars?: readonly LiturgicalCalendarId[];
  /** A national (proper) celebration: Table rank 8 (feast) / 11 (memorial). */
  proper?: boolean;
}

export interface SanctoralOverlay {
  key: string;
  celebration: string;
  rank: SanctoralRank;
  color: string;
  readings: SanctoralReadings;
}

export interface LiturgicalDayDetail extends LiturgicalDay {
  calendar: LiturgicalCalendarId;
  /**
   * Every colour the calendar allows for the day, `color` first. One entry on
   * most days; several where the USCCB prints a choice ("violet or rose" on the
   * 3rd Sunday of Advent and 4th of Lent, three on All Souls).
   */
  colorOptions: readonly string[];
  /** 0 = Sunday … 6 = Saturday (UTC). */
  dayOfWeek: number;
  isSunday: boolean;
  /** Week number within the season — Advent 1–4, Lent 1–5, Easter 1–7, and
   *  Ordinary Time 1–34 (also for Trinity, Corpus Christi and the Sacred
   *  Heart, which sit inside an OT week). 0 when the day is a stand-alone
   *  celebration (e.g. the Triduum) or the Christmas season, which the
   *  lectionary keys by date. */
  weekOfSeason: number;
  /** Rank of the celebration actually observed that day. */
  rank: LiturgicalRank;
  /** Human label of the celebration observed, e.g. "Saint Agnes, Virgin and
   *  Martyr", "Tuesday of the 23rd Week in Ordinary Time". */
  celebration: string;
  /** The key the day's readings are looked up by: the sanctoral key when the
   *  Proper of Saints supplies (some of) the readings, otherwise the
   *  Proper-of-Time key. Sunday/solemnity readings also vary by `sundayCycle`;
   *  Ordinary-Time weekday first readings vary by `weekdayCycle`. */
  lectionaryKey: string;
  /** The underlying Proper-of-Time key, even when a feast overrides the day
   *  (a memorial with a proper Gospel still takes its first reading here). */
  temporalKey: string;
  /** Label of the underlying Proper-of-Time day. */
  temporalCelebration: string;
  /** The sanctoral celebration observed today, if any. */
  sanctoral?: SanctoralOverlay;
  /** A weekday holy day of obligation (Sundays are always days of obligation
   *  and are not flagged). US: Jan 1 / Aug 15 / Nov 1 lose the obligation when
   *  they fall on a Saturday or Monday; the Ascension only when kept on
   *  Thursday. General calendar: the ten days of canon 1246 §1. */
  isHolyDayOfObligation: boolean;
}

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** 7 to 12 January after a 6 January Epiphany, as the Lectionary names their readings. */
const AFTER_EPIPHANY_BY_DATE: Readonly<Record<number, string>> = {
  7: "monday",
  8: "tuesday",
  9: "wednesday",
  10: "thursday",
  11: "friday",
  12: "saturday",
};

const OCTAVE_DAY_LABELS = ["Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"] as const;

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/**
 * Precedence classes of the UNLY Table of Liturgical Days (lower wins).
 *   1  Paschal Triduum
 *   2  Nativity, Epiphany, Ascension, Pentecost; Sundays of Advent, Lent and
 *      Easter; Ash Wednesday; Holy Week Monday–Wednesday; the Easter octave
 *   3  Solemnities of the General Calendar; All Souls
 *   5  Feasts of the Lord in the General Calendar
 *   6  Sundays of Christmas and Ordinary Time
 *   7  Feasts of the BVM and the Saints in the General Calendar
 *   8  Proper (national) feasts
 *   9  Advent weekdays 17–24 Dec; days of the Christmas octave; Lent weekdays
 *  10  Obligatory memorials of the General Calendar
 *  11  Proper (national) obligatory memorials
 *  13  Weekdays of Advent to 16 Dec, of Christmas from 2 Jan, of Easter after
 *      the octave, and of Ordinary Time
 */
type Precedence = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 13;

interface Temporal {
  key: string;
  celebration: string;
  rank: LiturgicalRank;
  color: string;
  weekOfSeason: number;
  precedence: Precedence;
}

interface YearContext {
  year: number;
  calendar: LiturgicalCalendarId;
  easter: Date;
  ashWednesday: Date;
  pentecost: Date;
  /** First Sunday of Advent that falls in this civil year. */
  advent1: Date;
  /** First Sunday of Advent of the previous civil year (opens this year's January). */
  prevAdvent1: Date;
  christKing: Date;
  epiphany: Date;
  baptism: Date;
  /** Sunday that opens the 1st week of Ordinary Time (the Baptism, or the US Epiphany Sunday). */
  otAnchor: Date;
  holyFamily: Date;
  ascension: Date;
  corpusChristi: Date;
  sacredHeart: Date;
  /** ISO date → sanctoral celebration observed that day (after transfers). */
  sanctoral: Map<string, SanctoralEntry>;
}

const CONTEXT_MEMO = new Map<string, YearContext>();

function yearContext(year: number, opts: Required<LiturgicalCalendarOptions>): YearContext {
  const memoKey = `${year}|${opts.calendar}|${opts.ascensionOnThursday ? 1 : 0}`;
  const hit = CONTEXT_MEMO.get(memoKey);
  if (hit) return hit;

  const { calendar } = opts;
  const easter = easterDate(year);
  const advent1 = firstSundayOfAdvent(year);
  const baptism = baptismDate(year, calendar);
  const rules = CALENDAR_RULES[calendar];
  const sundayAscension =
    rules.ascensionSunday && !(calendar === "roman-us" && opts.ascensionOnThursday);
  const ctx: YearContext = {
    year,
    calendar,
    easter,
    ashWednesday: addDays(easter, -46),
    pentecost: addDays(easter, 49),
    advent1,
    prevAdvent1: firstSundayOfAdvent(year - 1),
    christKing: addDays(advent1, -7),
    epiphany: epiphanyDate(year, calendar),
    baptism,
    otAnchor: sundayOnOrBefore(baptism),
    holyFamily: holyFamilyDate(year),
    ascension: addDays(easter, sundayAscension ? 42 : 39),
    corpusChristi: addDays(easter, rules.corpusChristiSunday ? 63 : 60),
    sacredHeart: addDays(easter, 68),
    sanctoral: new Map(),
  };
  placeSanctoral(ctx);

  if (CONTEXT_MEMO.size > 600) CONTEXT_MEMO.clear();
  CONTEXT_MEMO.set(memoKey, ctx);
  return ctx;
}

function seasonOf(date: Date, ctx: YearContext): LiturgicalSeason {
  const t = date.getTime();
  const year = ctx.year;
  if (t >= utc(year, 1, 1).getTime() && t <= ctx.baptism.getTime()) return "christmas";
  const holyThu = addDays(ctx.easter, -3).getTime();
  if (t >= ctx.ashWednesday.getTime() && t < holyThu) return "lent";
  if (t >= holyThu && t < ctx.easter.getTime()) return "triduum";
  if (t >= ctx.easter.getTime() && t <= ctx.pentecost.getTime()) return "easter";
  if (t >= ctx.advent1.getTime() && t <= utc(year, 12, 24).getTime()) return "advent";
  if (t >= utc(year, 12, 25).getTime()) return "christmas";
  return "ordinary";
}

/**
 * Ordinary Time week number (1–34). The first stretch counts forward from the
 * week of the Baptism of the Lord; the resumption after Pentecost counts back
 * from Christ the King (the 34th Sunday) — the standard method that absorbs
 * Easter's variable date.
 */
function ordinaryTimeWeek(date: Date, ctx: YearContext): number {
  if (date.getTime() < ctx.ashWednesday.getTime()) {
    return Math.floor(dayDiff(sundayOnOrBefore(date), ctx.otAnchor) / 7) + 1;
  }
  const weeksBack = Math.floor(dayDiff(ctx.christKing, sundayOnOrBefore(date)) / 7);
  return 34 - weeksBack;
}

/** Week number within Advent / Lent / Easter (1-based). */
function seasonWeek(date: Date, seasonStartSunday: Date): number {
  return Math.floor(dayDiff(sundayOnOrBefore(date), seasonStartSunday) / 7) + 1;
}

function temporal(
  key: string,
  celebration: string,
  rank: LiturgicalRank,
  color: string,
  precedence: Precedence,
  weekOfSeason = 0,
): Temporal {
  return { key, celebration, rank, color, weekOfSeason, precedence };
}

/**
 * The exact Proper-of-Time celebration for a date: Easter-anchored days, the
 * season Sundays and weekdays, and the Christmas-season days keyed by date.
 */
function temporalCelebration(date: Date, ctx: YearContext): Temporal {
  const dow = date.getUTCDay();
  const dowName = WEEKDAY_NAMES[dow];
  const dowLabel = WEEKDAY_LABELS[dow];
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const fromEaster = dayDiff(date, ctx.easter);

  // ── Holy Week, the Paschal Triduum, the Easter octave, Easter-anchored days ─
  if (fromEaster === -7) {
    return temporal("palm-sunday", "Palm Sunday of the Passion of the Lord", "SUNDAY", "Red", 2);
  }
  if (fromEaster >= -6 && fromEaster <= -4) {
    return temporal(`holy-week-${dowName}`, `${dowLabel} of Holy Week`, "WEEKDAY", "Violet", 2);
  }
  if (fromEaster === -3) return temporal("holy-thursday", "Holy Thursday", "SOLEMNITY", "White", 1);
  if (fromEaster === -2) return temporal("good-friday", "Good Friday", "SOLEMNITY", "Red", 1);
  if (fromEaster === -1) {
    return temporal("easter-vigil", "Holy Saturday (Easter Vigil)", "SOLEMNITY", "White", 1);
  }
  if (fromEaster === 0) return temporal("easter-sunday", "Easter Sunday", "SOLEMNITY", "White", 1);
  if (fromEaster >= 1 && fromEaster <= 6) {
    return temporal(
      `easter-octave-${dowName}`,
      `${dowLabel} within the Octave of Easter`,
      "SOLEMNITY",
      "White",
      2,
    );
  }
  if (sameDay(date, ctx.ascension)) {
    return temporal("ascension", "The Ascension of the Lord", "SOLEMNITY", "White", 2);
  }
  if (fromEaster === 49) return temporal("pentecost", "Pentecost Sunday", "SOLEMNITY", "Red", 2);
  if (fromEaster === 56) {
    return temporal(
      "trinity-sunday",
      "The Most Holy Trinity",
      "SOLEMNITY",
      "White",
      3,
      ordinaryTimeWeek(date, ctx),
    );
  }
  if (sameDay(date, ctx.corpusChristi)) {
    return temporal(
      "corpus-christi",
      "The Most Holy Body and Blood of Christ",
      "SOLEMNITY",
      "White",
      3,
      ordinaryTimeWeek(date, ctx),
    );
  }
  if (fromEaster === 68) {
    return temporal(
      "sacred-heart",
      "The Most Sacred Heart of Jesus",
      "SOLEMNITY",
      "White",
      3,
      ordinaryTimeWeek(date, ctx),
    );
  }

  // ── Christ the King: the last Sunday before Advent (34th Sunday of OT) ──────
  if (sameDay(date, ctx.christKing)) {
    return temporal(
      "christ-the-king",
      "Our Lord Jesus Christ, King of the Universe",
      "SOLEMNITY",
      "White",
      3,
      34,
    );
  }

  const season = seasonOf(date, ctx);

  // ── Advent ─────────────────────────────────────────────────────────────────
  if (season === "advent") {
    const w = seasonWeek(date, ctx.advent1);
    if (dow === 0) {
      // Gaudete Sunday: rose where it is the practice, otherwise violet.
      return temporal(
        `advent-${w}-sunday`,
        `${ordinal(w)} Sunday of Advent`,
        "SUNDAY",
        w === 3 ? "Rose" : "Violet",
        2,
        w,
      );
    }
    if (month === 12 && day >= 17) {
      // Late-Advent weekdays (17–24 Dec) are keyed by date (the O Antiphons).
      return temporal(
        `advent-${mmdd(date)}`,
        `${dowLabel} of the ${ordinal(w)} Week of Advent`,
        "WEEKDAY",
        "Violet",
        9,
        w,
      );
    }
    return temporal(
      `advent-${w}-${dowName}`,
      `${dowLabel} of the ${ordinal(w)} Week of Advent`,
      "WEEKDAY",
      "Violet",
      13,
      w,
    );
  }

  // ── Christmas season (keyed by date; the Lord's days resolved by date) ─────
  if (season === "christmas") {
    if (month === 12 && day === 25) {
      return temporal("nativity", "The Nativity of the Lord", "SOLEMNITY", "White", 2);
    }
    if (month === 1 && day === 1) {
      return temporal(
        "mary-mother-of-god",
        "Mary, the Holy Mother of God",
        "SOLEMNITY",
        "White",
        3,
      );
    }
    if (sameDay(date, ctx.epiphany)) {
      return temporal("epiphany", "The Epiphany of the Lord", "SOLEMNITY", "White", 2);
    }
    if (sameDay(date, ctx.baptism)) {
      return temporal("baptism-of-the-lord", "The Baptism of the Lord", "FEAST", "White", 5);
    }
    if (sameDay(date, ctx.holyFamily)) {
      return temporal(
        "holy-family",
        "The Holy Family of Jesus, Mary and Joseph",
        "FEAST",
        "White",
        5,
      );
    }
    if (dow === 0) {
      // A Sunday between 2 and 5 January (general calendar; in the US that
      // Sunday is the Epiphany, resolved above).
      return temporal(
        "christmas-2-sunday",
        "Second Sunday after the Nativity",
        "SUNDAY",
        "White",
        6,
      );
    }
    if (month === 12) {
      return temporal(
        `christmas-${mmdd(date)}`,
        `${OCTAVE_DAY_LABELS[day - 26]} Day within the Octave of the Nativity of the Lord`,
        "WEEKDAY",
        "White",
        9,
      );
    }
    if (date.getTime() > ctx.epiphany.getTime()) {
      // Where the Epiphany is kept on 6 January the Lectionary's weekdays after it go by
      // date (7 January reads "Monday or 7 January"), elsewhere by the day of the week
      // (CBCEW Liturgy Office, "Weekday Lectionary: Christmas").
      const byDate = ctx.epiphany.getUTCMonth() === 0 && ctx.epiphany.getUTCDate() === 6;
      return temporal(
        `after-epiphany-${byDate ? AFTER_EPIPHANY_BY_DATE[day] : dowName}`,
        `${dowLabel} after Epiphany`,
        "WEEKDAY",
        "White",
        13,
      );
    }
    return temporal(
      `christmas-${mmdd(date)}`,
      `Christmas Weekday (January ${day})`,
      "WEEKDAY",
      "White",
      13,
    );
  }

  // ── Lent ─────────────────────────────────────────────────────────────────
  if (season === "lent") {
    if (sameDay(date, ctx.ashWednesday)) {
      return temporal("ash-wednesday", "Ash Wednesday", "WEEKDAY", "Violet", 2);
    }
    if (date.getTime() < addDays(ctx.ashWednesday, 4).getTime()) {
      return temporal(
        `after-ashes-${dowName}`,
        `${dowLabel} after Ash Wednesday`,
        "WEEKDAY",
        "Violet",
        9,
      );
    }
    const w = seasonWeek(date, addDays(ctx.easter, -42));
    if (dow === 0) {
      // Laetare Sunday: rose where it is the practice, otherwise violet.
      return temporal(
        `lent-${w}-sunday`,
        `${ordinal(w)} Sunday of Lent`,
        "SUNDAY",
        w === 4 ? "Rose" : "Violet",
        2,
        w,
      );
    }
    return temporal(
      `lent-${w}-${dowName}`,
      `${dowLabel} of the ${ordinal(w)} Week of Lent`,
      "WEEKDAY",
      "Violet",
      9,
      w,
    );
  }

  // ── Easter (octave handled above; weeks 2–7 here) ──────────────────────────
  if (season === "easter") {
    const w = seasonWeek(date, ctx.easter);
    if (dow === 0) {
      const label =
        w === 2 ? "2nd Sunday of Easter (Divine Mercy)" : `${ordinal(w)} Sunday of Easter`;
      return temporal(`easter-${w}-sunday`, label, "SUNDAY", "White", 2, w);
    }
    return temporal(
      `easter-${w}-${dowName}`,
      `${dowLabel} of the ${ordinal(w)} Week of Easter`,
      "WEEKDAY",
      "White",
      13,
      w,
    );
  }

  // ── Ordinary Time ──────────────────────────────────────────────────────────
  const w = ordinaryTimeWeek(date, ctx);
  if (dow === 0) {
    return temporal(
      `ordinary-${w}-sunday`,
      `${ordinal(w)} Sunday in Ordinary Time`,
      "SUNDAY",
      "Green",
      6,
      w,
    );
  }
  return temporal(
    `ordinary-${w}-${dowName}`,
    `${dowLabel} of the ${ordinal(w)} Week in Ordinary Time`,
    "WEEKDAY",
    "Green",
    13,
    w,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Proper of Saints (General Roman Calendar + the Proper Calendar for the
// Dioceses of the United States). Solemnities, feasts and every OBLIGATORY
// memorial; optional memorials are not modelled (the day resolves to the
// weekday, as the USCCB readings pages do). Data, not code: month/day, key,
// Missal title, rank, colour, readings mode.
// ─────────────────────────────────────────────────────────────────────────────

const US: readonly LiturgicalCalendarId[] = ["roman-us"];

function sol(month: number, day: number, key: string, celebration: string, color = "White") {
  return { month, day, key, celebration, rank: "SOLEMNITY", color, readings: "proper" } as const;
}
function feastOfTheLord(
  month: number,
  day: number,
  key: string,
  celebration: string,
  color: string,
) {
  return {
    month,
    day,
    key,
    celebration,
    rank: "FEAST",
    color,
    readings: "proper",
    ofTheLord: true,
  } as const;
}
function feast(month: number, day: number, key: string, celebration: string, color: string) {
  return { month, day, key, celebration, rank: "FEAST", color, readings: "proper" } as const;
}
function mem(
  month: number,
  day: number,
  key: string,
  celebration: string,
  color: string,
  readings: SanctoralReadings = "ferial",
) {
  return { month, day, key, celebration, rank: "MEMORIAL", color, readings } as const;
}
function usMem(month: number, day: number, key: string, celebration: string, color: string) {
  return { ...mem(month, day, key, celebration, color), calendars: US, proper: true } as const;
}

/** The fixed-date sanctoral table (moveable memorials are placed in `placeSanctoral`). */
export const SANCTORAL: readonly SanctoralEntry[] = [
  // ── January ──
  mem(
    1,
    2,
    "sts-basil-and-gregory",
    "Saints Basil the Great and Gregory Nazianzen, Bishops and Doctors of the Church",
    "White",
  ),
  usMem(1, 4, "st-elizabeth-ann-seton", "Saint Elizabeth Ann Seton, Religious", "White"),
  usMem(1, 5, "st-john-neumann", "Saint John Neumann, Bishop", "White"),
  mem(1, 17, "st-anthony-abbot", "Saint Anthony, Abbot", "White"),
  mem(1, 21, "st-agnes", "Saint Agnes, Virgin and Martyr", "Red"),
  mem(
    1,
    24,
    "st-francis-de-sales",
    "Saint Francis de Sales, Bishop and Doctor of the Church",
    "White",
  ),
  feast(1, 25, "conversion-of-st-paul", "The Conversion of Saint Paul the Apostle", "White"),
  mem(1, 26, "sts-timothy-and-titus", "Saints Timothy and Titus, Bishops", "White", "proper-first"),
  mem(1, 28, "st-thomas-aquinas", "Saint Thomas Aquinas, Priest and Doctor of the Church", "White"),
  mem(1, 31, "st-john-bosco", "Saint John Bosco, Priest", "White"),
  // ── February ──
  feastOfTheLord(2, 2, "presentation", "The Presentation of the Lord", "White"),
  mem(2, 5, "st-agatha", "Saint Agatha, Virgin and Martyr", "Red"),
  mem(2, 6, "st-paul-miki-and-companions", "Saint Paul Miki and Companions, Martyrs", "Red"),
  mem(2, 10, "st-scholastica", "Saint Scholastica, Virgin", "White"),
  mem(2, 14, "sts-cyril-and-methodius", "Saints Cyril, Monk, and Methodius, Bishop", "White"),
  feast(2, 22, "chair-of-st-peter", "The Chair of Saint Peter the Apostle", "White"),
  mem(2, 23, "st-polycarp", "Saint Polycarp, Bishop and Martyr", "Red"),
  // ── March ──
  mem(3, 7, "sts-perpetua-and-felicity", "Saints Perpetua and Felicity, Martyrs", "Red"),
  sol(3, 19, "st-joseph", "Saint Joseph, Spouse of the Blessed Virgin Mary"),
  sol(3, 25, "annunciation", "The Annunciation of the Lord"),
  // ── April ──
  mem(4, 7, "st-john-baptist-de-la-salle", "Saint John Baptist de la Salle, Priest", "White"),
  mem(4, 11, "st-stanislaus", "Saint Stanislaus, Bishop and Martyr", "Red"),
  feast(4, 25, "st-mark", "Saint Mark, Evangelist", "Red"),
  mem(
    4,
    29,
    "st-catherine-of-siena",
    "Saint Catherine of Siena, Virgin and Doctor of the Church",
    "White",
  ),
  // ── May ──
  mem(5, 2, "st-athanasius", "Saint Athanasius, Bishop and Doctor of the Church", "White"),
  feast(5, 3, "sts-philip-and-james", "Saints Philip and James, Apostles", "Red"),
  feast(5, 14, "st-matthias", "Saint Matthias, Apostle", "Red"),
  mem(5, 26, "st-philip-neri", "Saint Philip Neri, Priest", "White"),
  feast(5, 31, "visitation", "The Visitation of the Blessed Virgin Mary", "White"),
  // ── June ──
  mem(6, 1, "st-justin", "Saint Justin, Martyr", "Red"),
  mem(
    6,
    3,
    "st-charles-lwanga-and-companions",
    "Saint Charles Lwanga and Companions, Martyrs",
    "Red",
  ),
  mem(6, 5, "st-boniface", "Saint Boniface, Bishop and Martyr", "Red"),
  mem(6, 11, "st-barnabas", "Saint Barnabas, Apostle", "Red", "proper-first"),
  mem(
    6,
    13,
    "st-anthony-of-padua",
    "Saint Anthony of Padua, Priest and Doctor of the Church",
    "White",
  ),
  mem(6, 21, "st-aloysius-gonzaga", "Saint Aloysius Gonzaga, Religious", "White"),
  sol(6, 24, "nativity-of-john-the-baptist", "The Nativity of Saint John the Baptist"),
  mem(6, 28, "st-irenaeus", "Saint Irenaeus, Bishop, Martyr, and Doctor of the Church", "Red"),
  sol(6, 29, "sts-peter-and-paul", "Saints Peter and Paul, Apostles", "Red"),
  // ── July ──
  feast(7, 3, "st-thomas-apostle", "Saint Thomas, Apostle", "Red"),
  mem(7, 11, "st-benedict", "Saint Benedict, Abbot", "White"),
  usMem(7, 14, "st-kateri-tekakwitha", "Saint Kateri Tekakwitha, Virgin", "White"),
  mem(7, 15, "st-bonaventure", "Saint Bonaventure, Bishop and Doctor of the Church", "White"),
  feast(7, 22, "st-mary-magdalene", "Saint Mary Magdalene", "White"),
  feast(7, 25, "st-james", "Saint James, Apostle", "Red"),
  mem(
    7,
    26,
    "sts-joachim-and-anne",
    "Saints Joachim and Anne, Parents of the Blessed Virgin Mary",
    "White",
  ),
  mem(
    7,
    29,
    "sts-martha-mary-and-lazarus",
    "Saints Martha, Mary, and Lazarus",
    "White",
    "proper-gospel",
  ),
  mem(7, 31, "st-ignatius-of-loyola", "Saint Ignatius of Loyola, Priest", "White"),
  // ── August ──
  mem(
    8,
    1,
    "st-alphonsus-liguori",
    "Saint Alphonsus Liguori, Bishop and Doctor of the Church",
    "White",
  ),
  mem(8, 4, "st-john-vianney", "Saint John Vianney, Priest", "White"),
  feastOfTheLord(8, 6, "transfiguration", "The Transfiguration of the Lord", "White"),
  mem(8, 8, "st-dominic", "Saint Dominic, Priest", "White"),
  feast(8, 10, "st-lawrence", "Saint Lawrence, Deacon and Martyr", "Red"),
  mem(8, 11, "st-clare", "Saint Clare, Virgin", "White"),
  mem(8, 14, "st-maximilian-kolbe", "Saint Maximilian Kolbe, Priest and Martyr", "Red"),
  sol(8, 15, "assumption", "The Assumption of the Blessed Virgin Mary"),
  mem(8, 20, "st-bernard", "Saint Bernard, Abbot and Doctor of the Church", "White"),
  mem(8, 21, "st-pius-x", "Saint Pius X, Pope", "White"),
  mem(8, 22, "queenship-of-mary", "The Queenship of the Blessed Virgin Mary", "White"),
  feast(8, 24, "st-bartholomew", "Saint Bartholomew, Apostle", "Red"),
  mem(8, 27, "st-monica", "Saint Monica", "White"),
  mem(8, 28, "st-augustine", "Saint Augustine, Bishop and Doctor of the Church", "White"),
  mem(
    8,
    29,
    "passion-of-john-the-baptist",
    "The Passion of Saint John the Baptist",
    "Red",
    "proper-gospel",
  ),
  // ── September ──
  mem(
    9,
    3,
    "st-gregory-the-great",
    "Saint Gregory the Great, Pope and Doctor of the Church",
    "White",
  ),
  feast(9, 8, "nativity-of-mary", "The Nativity of the Blessed Virgin Mary", "White"),
  usMem(9, 9, "st-peter-claver", "Saint Peter Claver, Priest", "White"),
  mem(
    9,
    13,
    "st-john-chrysostom",
    "Saint John Chrysostom, Bishop and Doctor of the Church",
    "White",
  ),
  feastOfTheLord(9, 14, "exaltation-of-the-cross", "The Exaltation of the Holy Cross", "Red"),
  mem(9, 15, "our-lady-of-sorrows", "Our Lady of Sorrows", "White", "proper-gospel"),
  mem(
    9,
    16,
    "sts-cornelius-and-cyprian",
    "Saints Cornelius, Pope, and Cyprian, Bishop, Martyrs",
    "Red",
  ),
  mem(
    9,
    20,
    "sts-andrew-kim-and-companions",
    "Saints Andrew Kim Tae-gŏn, Priest, and Paul Chŏng Ha-sang, and Companions, Martyrs",
    "Red",
  ),
  feast(9, 21, "st-matthew", "Saint Matthew, Apostle and Evangelist", "Red"),
  mem(9, 23, "st-pius-of-pietrelcina", "Saint Pius of Pietrelcina, Priest", "White"),
  mem(9, 27, "st-vincent-de-paul", "Saint Vincent de Paul, Priest", "White"),
  feast(9, 29, "archangels", "Saints Michael, Gabriel and Raphael, Archangels", "White"),
  mem(9, 30, "st-jerome", "Saint Jerome, Priest and Doctor of the Church", "White"),
  // ── October ──
  mem(
    10,
    1,
    "st-therese-of-the-child-jesus",
    "Saint Thérèse of the Child Jesus, Virgin and Doctor of the Church",
    "White",
  ),
  mem(10, 2, "guardian-angels", "The Holy Guardian Angels", "White", "proper-gospel"),
  mem(10, 4, "st-francis-of-assisi", "Saint Francis of Assisi", "White"),
  mem(10, 7, "our-lady-of-the-rosary", "Our Lady of the Rosary", "White"),
  mem(
    10,
    15,
    "st-teresa-of-jesus",
    "Saint Teresa of Jesus, Virgin and Doctor of the Church",
    "White",
  ),
  mem(10, 17, "st-ignatius-of-antioch", "Saint Ignatius of Antioch, Bishop and Martyr", "Red"),
  feast(10, 18, "st-luke", "Saint Luke, Evangelist", "Red"),
  usMem(
    10,
    19,
    "sts-john-de-brebeuf-isaac-jogues-and-companions",
    "Saints John de Brébeuf and Isaac Jogues, Priests, and Companions, Martyrs",
    "Red",
  ),
  feast(10, 28, "sts-simon-and-jude", "Saints Simon and Jude, Apostles", "Red"),
  // ── November ──
  sol(11, 1, "all-saints", "All Saints"),
  {
    month: 11,
    day: 2,
    key: "all-souls",
    celebration: "The Commemoration of All the Faithful Departed (All Souls' Day)",
    rank: "COMMEMORATION",
    color: "Violet",
    readings: "proper",
  },
  mem(11, 4, "st-charles-borromeo", "Saint Charles Borromeo, Bishop", "White"),
  feastOfTheLord(11, 9, "lateran-basilica", "The Dedication of the Lateran Basilica", "White"),
  mem(11, 10, "st-leo-the-great", "Saint Leo the Great, Pope and Doctor of the Church", "White"),
  mem(11, 11, "st-martin-of-tours", "Saint Martin of Tours, Bishop", "White"),
  mem(11, 12, "st-josaphat", "Saint Josaphat, Bishop and Martyr", "Red"),
  usMem(11, 13, "st-frances-xavier-cabrini", "Saint Frances Xavier Cabrini, Virgin", "White"),
  mem(11, 17, "st-elizabeth-of-hungary", "Saint Elizabeth of Hungary, Religious", "White"),
  mem(11, 21, "presentation-of-mary", "The Presentation of the Blessed Virgin Mary", "White"),
  mem(11, 22, "st-cecilia", "Saint Cecilia, Virgin and Martyr", "Red"),
  mem(
    11,
    24,
    "st-andrew-dung-lac-and-companions",
    "Saint Andrew Dũng-Lạc, Priest, and Companions, Martyrs",
    "Red",
  ),
  feast(11, 30, "st-andrew", "Saint Andrew, Apostle", "Red"),
  // ── December ──
  mem(12, 3, "st-francis-xavier", "Saint Francis Xavier, Priest", "White"),
  mem(12, 7, "st-ambrose", "Saint Ambrose, Bishop and Doctor of the Church", "White"),
  sol(12, 8, "immaculate-conception", "The Immaculate Conception of the Blessed Virgin Mary"),
  {
    month: 12,
    day: 12,
    key: "our-lady-of-guadalupe",
    celebration: "Our Lady of Guadalupe",
    rank: "FEAST",
    color: "White",
    readings: "proper",
    calendars: US,
    proper: true,
  },
  mem(12, 13, "st-lucy", "Saint Lucy, Virgin and Martyr", "Red"),
  mem(
    12,
    14,
    "st-john-of-the-cross",
    "Saint John of the Cross, Priest and Doctor of the Church",
    "White",
  ),
  feast(12, 26, "st-stephen", "Saint Stephen, the First Martyr", "Red"),
  feast(12, 27, "st-john-apostle", "Saint John, Apostle and Evangelist", "White"),
  feast(12, 28, "holy-innocents", "The Holy Innocents, Martyrs", "Red"),
];

/** Moveable memorials, placed relative to Easter / a Sunday rule. */
const IMMACULATE_HEART: SanctoralEntry = {
  month: 0,
  day: 0,
  key: "immaculate-heart",
  celebration: "The Immaculate Heart of the Blessed Virgin Mary",
  rank: "MEMORIAL",
  color: "White",
  readings: "proper-gospel",
};
const MARY_MOTHER_OF_THE_CHURCH: SanctoralEntry = {
  month: 0,
  day: 0,
  key: "mary-mother-of-the-church",
  celebration: "The Blessed Virgin Mary, Mother of the Church",
  rank: "MEMORIAL",
  color: "White",
  readings: "proper",
};
const US_DAY_OF_PRAYER: SanctoralEntry = {
  month: 1,
  day: 22,
  key: "day-of-prayer-for-the-unborn",
  celebration: "Day of Prayer for the Legal Protection of Unborn Children",
  rank: "MEMORIAL",
  color: "White",
  readings: "ferial",
  calendars: US,
  proper: true,
};

// ─────────────────────────────────────────────────────────────────────────────
// National proper calendars. Each entry is the conference's own: date, title, rank.
// An entry with the key of a General Roman one replaces it in that country (a new
// rank or date); `omit` removes one the country keeps only as an optional memorial.
// A national solemnity or feast reads from that country's Lectionary ("national").
// ─────────────────────────────────────────────────────────────────────────────

type NationalEntry = SanctoralEntry | { key: string; omit: true };

function natSol(month: number, day: number, key: string, celebration: string, color = "White") {
  return {
    ...sol(month, day, key, celebration, color),
    readings: "national",
    proper: true,
  } as const;
}
function natFeast(month: number, day: number, key: string, celebration: string, color: string) {
  return {
    ...feast(month, day, key, celebration, color),
    readings: "national",
    proper: true,
  } as const;
}
function natMem(month: number, day: number, key: string, celebration: string, color: string) {
  return { ...mem(month, day, key, celebration, color), proper: true } as const;
}

/** The patrons of Europe, Feasts in England and in Wales. */
const PATRONS_OF_EUROPE: readonly SanctoralEntry[] = [
  natFeast(
    2,
    14,
    "sts-cyril-and-methodius",
    "Saints Cyril, Monk, and Methodius, Bishop, Patrons of Europe",
    "White",
  ),
  natFeast(
    4,
    29,
    "st-catherine-of-siena",
    "Saint Catherine of Siena, Virgin and Doctor of the Church, Patron of Europe",
    "White",
  ),
  natFeast(7, 11, "st-benedict", "Saint Benedict, Abbot, Patron of Europe", "White"),
  natFeast(7, 23, "st-bridget", "Saint Bridget, Religious, Patron of Europe", "White"),
  natFeast(
    8,
    9,
    "st-teresa-benedicta-of-the-cross",
    "Saint Teresa Benedicta of the Cross, Virgin and Martyr, Patron of Europe",
    "Red",
  ),
];

/** Thursday after Pentecost, a Feast in England and in Wales (CBCEW Ordo 2027). */
const ETERNAL_HIGH_PRIEST: SanctoralEntry = {
  month: 0,
  day: 0,
  key: "jesus-christ-eternal-high-priest",
  celebration: "Our Lord Jesus Christ, the Eternal High Priest",
  rank: "FEAST",
  color: "White",
  readings: "national",
  proper: true,
};

/**
 * The Philippines: the Feast of the Santo Niño, the third Sunday of January, "found only
 * in the liturgical calendar of the Catholic Church in the Philippines" (CBCP Monitor
 * Vol. 28 No. 1, January 2026; readings Isaiah 9:1-6, Ephesians 1:3-18, Matthew 18:1-10).
 * A feast of the Lord, so it takes the Sunday in Ordinary Time.
 */
const SANTO_NINO: SanctoralEntry = {
  month: 0,
  day: 0,
  key: "santo-nino",
  celebration: "The Santo Niño (the Holy Child Jesus)",
  rank: "FEAST",
  color: "White",
  readings: "national",
  ofTheLord: true,
  proper: true,
};

export const NATIONAL_SANCTORAL: Readonly<
  Partial<Record<LiturgicalCalendarId, readonly NationalEntry[]>>
> = {
  // CCCB, Ordo Pastoral Notes (2023, rev. 2025), "Proper Calendar for the Dioceses of
  // Canada" (Prot. n. 32/16); Ordo 2026-2027 and its corrections of 22 July 2026.
  "roman-ca": [
    natMem(1, 7, "st-andre-bessette", "Saint André Bessette, Religious", "White"),
    natMem(1, 12, "st-marguerite-bourgeoys", "Saint Marguerite Bourgeoys, Virgin", "White"),
    natMem(4, 17, "st-kateri-tekakwitha", "Saint Kateri Tekakwitha, Virgin", "White"),
    natMem(
      4,
      30,
      "st-marie-of-the-incarnation",
      "Saint Marie of the Incarnation, Religious",
      "White",
    ),
    natMem(5, 6, "st-francois-de-laval", "Saint François de Laval, Bishop", "White"),
    natFeast(
      7,
      26,
      "sts-joachim-and-anne",
      "Saint Anne and Saint Joachim, Parents of the Blessed Virgin Mary",
      "White",
    ),
    natFeast(
      9,
      26,
      "canadian-martyrs",
      "Saints Jean de Brébeuf and Isaac Jogues, Priests, and Companions, Martyrs, Secondary Patrons of Canada",
      "Red",
    ),
    natMem(10, 16, "st-marguerite-d-youville", "Saint Marguerite d'Youville, Religious", "White"),
    natFeast(12, 12, "our-lady-of-guadalupe", "Our Lady of Guadalupe", "White"),
  ],
  // CBCEW Liturgy Office, "National Calendar for England" (I and II).
  "roman-gb-eng": [
    ...PATRONS_OF_EUROPE,
    natFeast(3, 1, "st-david", "Saint David, Bishop, Patron of Wales", "White"),
    natFeast(3, 17, "st-patrick", "Saint Patrick, Bishop, Patron of Ireland", "White"),
    natSol(4, 23, "st-george", "Saint George, Martyr, Patron of England", "Red"),
    natFeast(5, 4, "english-martyrs", "The English Martyrs", "Red"),
    natMem(5, 25, "st-bede", "Saint Bede the Venerable, Priest and Doctor of the Church", "White"),
    natFeast(5, 27, "st-augustine-of-canterbury", "Saint Augustine of Canterbury, Bishop", "White"),
    natFeast(
      6,
      22,
      "sts-john-fisher-and-thomas-more",
      "Saints John Fisher, Bishop, and Thomas More, Martyrs",
      "Red",
    ),
    natFeast(
      9,
      3,
      "st-gregory-the-great",
      "Saint Gregory the Great, Pope and Doctor of the Church",
      "White",
    ),
    natFeast(9, 24, "our-lady-of-walsingham", "Our Lady of Walsingham", "White"),
    natFeast(
      10,
      9,
      "st-john-henry-newman",
      "Saint John Henry Newman, Priest and Doctor of the Church",
      "White",
    ),
    natFeast(12, 29, "st-thomas-becket", "Saint Thomas Becket, Bishop and Martyr", "Red"),
  ],
  // CBCEW Liturgy Office, "National Calendar for Wales".
  "roman-gb-wls": [
    ...PATRONS_OF_EUROPE,
    natSol(3, 1, "st-david", "Saint David, Bishop, Patron of Wales", "White"),
    natFeast(10, 25, "six-welsh-martyrs", "The Six Welsh Martyrs and their Companions", "Red"),
    natFeast(11, 8, "all-saints-of-wales", "All Saints of Wales", "White"),
  ],
  // ICBC, "National Proper for Ireland" (2009; CDWDS Prot. 816/07/L, 10 July 2007):
  // the celebrations it prints a rank for.
  "roman-ie": [
    natMem(1, 15, "st-ita", "Saint Ita, Virgin", "White"),
    natFeast(2, 1, "st-brigid", "Saint Brigid, Abbess, Secondary Patron of Ireland", "White"),
    natSol(3, 17, "st-patrick", "Saint Patrick, Bishop, Principal Patron of Ireland"),
    natMem(6, 3, "st-kevin", "Saint Kevin, Abbot", "White"),
    natMem(
      6,
      4,
      "st-charles-lwanga-and-companions",
      "Saints Charles Lwanga and Companions, Martyrs",
      "Red",
    ),
    natFeast(
      6,
      9,
      "st-columba",
      "Saint Columba (Colum Cille), Abbot and Missionary, Secondary Patron of Ireland",
      "White",
    ),
    natMem(6, 20, "irish-martyrs", "The Irish Martyrs", "Red"),
    natMem(7, 1, "st-oliver-plunkett", "Saint Oliver Plunkett, Bishop and Martyr", "Red"),
    natMem(9, 9, "st-ciaran", "Saint Ciarán, Abbot", "White"),
    natMem(11, 3, "st-malachy", "Saint Malachy, Bishop", "White"),
    natFeast(11, 6, "all-saints-of-ireland", "All the Saints of Ireland", "White"),
    natMem(11, 23, "st-columban", "Saint Columban, Abbot and Missionary", "White"),
  ],
  // ACBC National Liturgical Council; the national calendar as Liturgy Brisbane
  // (Archdiocese of Brisbane) prints it for 2026 and 2027: capitals = solemnities, bold =
  // feasts, plain = memorials, italics = optional memorials.
  // CBCP, Updated Complementary Norms (can. 1246 §2): "Immaculate Conception (Patroness
  // of the Philippines)". The Santo Niño is placed in placeSanctoral.
  "roman-ph": [
    sol(
      12,
      8,
      "immaculate-conception",
      "The Immaculate Conception of the Blessed Virgin Mary, Patroness of the Philippines",
    ),
  ],
  // NZCBC, National Calendar 2026 and 2027: "ST PETER CHANEL (F) … Proto-Martyr of
  // Oceania | Patron Saint of Oceania"; the Assumption, "Patronal Feast of Aotearoa New
  // Zealand". Other proper celebrations are in the NZ Ordo, not online: not yet included.
  "roman-nz": [
    natFeast(
      4,
      28,
      "st-peter-chanel",
      "Saint Peter Chanel, Priest and Martyr, Proto-Martyr and Patron of Oceania",
      "Red",
    ),
    sol(
      8,
      15,
      "assumption",
      "The Assumption of the Blessed Virgin Mary, Patronal Feast of Aotearoa New Zealand",
    ),
  ],
  "roman-au": [
    { key: "sts-timothy-and-titus", omit: true },
    natSol(3, 17, "st-patrick", "Saint Patrick, Bishop"),
    { ...feast(4, 26, "st-mark", "Saint Mark, Evangelist", "Red"), proper: true },
    natMem(4, 28, "st-peter-chanel", "Saint Peter Chanel, Priest and Martyr", "Red"),
    natSol(5, 24, "our-lady-help-of-christians", "Our Lady, Help of Christians"),
    natMem(
      6,
      22,
      "sts-john-fisher-and-thomas-more",
      "Saints John Fisher, Bishop, and Thomas More, Martyrs",
      "Red",
    ),
    natMem(8, 3, "st-dominic", "Saint Dominic, Priest", "White"),
    natSol(8, 8, "st-mary-of-the-cross", "Saint Mary of the Cross (Mary MacKillop), Virgin"),
  ],
};

/** The sanctoral entries that belong to a calendar (fixed dates only). */
export function sanctoralEntries(
  calendar: LiturgicalCalendarId = DEFAULT_LITURGICAL_CALENDAR,
): readonly SanctoralEntry[] {
  const national = NATIONAL_SANCTORAL[calendar] ?? [];
  const replaced = new Set(national.map((e) => e.key));
  return [
    ...SANCTORAL.filter(
      (e) => (!e.calendars || e.calendars.includes(calendar)) && !replaced.has(e.key),
    ),
    ...national.filter((e): e is SanctoralEntry => !("omit" in e)),
  ];
}

/**
 * The date a solemnity is kept: on the Sunday next to it where the calendar keeps it
 * there when it falls on a Saturday (the Sunday after) or a Monday (the Sunday before);
 * and the Monday, for a celebration the calendar moves off a Sunday.
 */
function keptOn(entry: SanctoralEntry, date: Date, calendar: LiturgicalCalendarId): Date {
  const rules = CALENDAR_RULES[calendar];
  if (rules.sundayToMonday?.includes(entry.key) && date.getUTCDay() === 0) {
    return addDays(date, 1);
  }
  const year = date.getUTCFullYear();
  const moves = rules.satMonToSunday.some((r) =>
    typeof r === "string"
      ? r === entry.key
      : r.key === entry.key && year >= r.from && !(r.except ?? []).includes(year),
  );
  if (!moves) return date;
  const dow = date.getUTCDay();
  return dow === 6 ? addDays(date, 1) : dow === 1 ? addDays(date, -1) : date;
}

function sanctoralPrecedence(e: SanctoralEntry): Precedence {
  switch (e.rank) {
    case "SOLEMNITY":
      // A proper (national) solemnity is rank 4 of the Table of Liturgical Days, below
      // the General Calendar's solemnities (3).
      return e.proper ? 4 : 3;
    case "COMMEMORATION":
      return 3;
    case "FEAST":
      return e.ofTheLord ? 5 : e.proper ? 8 : 7;
    case "MEMORIAL":
      return e.proper ? 11 : 10;
  }
}

/** First day after `from` on which a transferred solemnity may be celebrated. */
function nextFreeDay(from: Date, ctx: YearContext): Date {
  let d = addDays(from, 1);
  for (let guard = 0; guard < 60; guard++) {
    const t = temporalCelebration(d, ctx);
    const occupant = ctx.sanctoral.get(iso(d));
    if (t.precedence > 4 && !(occupant && sanctoralPrecedence(occupant) <= 4)) return d;
    d = addDays(d, 1);
  }
  return d;
}

/** Last day before `from` on which a transferred solemnity may be celebrated. */
function previousFreeDay(from: Date, ctx: YearContext): Date {
  let d = addDays(from, -1);
  for (let guard = 0; guard < 60; guard++) {
    const t = temporalCelebration(d, ctx);
    const occupant = ctx.sanctoral.get(iso(d));
    if (t.precedence > 4 && !(occupant && sanctoralPrecedence(occupant) <= 4)) return d;
    d = addDays(d, -1);
  }
  return d;
}

/**
 * Where an impeded solemnity goes (UNLY 60 + the standing rulings):
 *  - St Joseph in Holy Week → the Saturday before Palm Sunday;
 *  - the Nativity of John the Baptist coinciding with the Sacred Heart → 23 June
 *    (CDW, 2022);
 *  - otherwise the closest following day not impeded: the Immaculate
 *    Conception on an Advent Sunday → 9 Dec; the Annunciation on a Lent Sunday
 *    → Monday, in Holy Week or the Easter octave → the Monday after the 2nd
 *    Sunday of Easter; St Joseph on a Lent Sunday → 20 March.
 */
function transferTarget(entry: SanctoralEntry, from: Date, ctx: YearContext): Date {
  const fromEaster = dayDiff(from, ctx.easter);
  if (entry.key === "st-joseph" && fromEaster >= -7 && fromEaster <= -1) {
    return addDays(ctx.easter, -8);
  }
  if (entry.key === "nativity-of-john-the-baptist" && sameDay(from, ctx.sacredHeart)) {
    return addDays(from, -1);
  }
  // On Ash Wednesday: the day before (St David in Wales, Tuesday 29 February 2028:
  // CBCEW Liturgy Office, draft Calendar Notes for 2028).
  if (fromEaster === -46) return addDays(from, -1);
  const next = nextFreeDay(from, ctx);
  // A national solemnity impeded late in Lent, whose next free day would be after Easter,
  // is kept on the nearest day before instead (St Patrick in Ireland, 2008: Saturday
  // 15 March, before Holy Week).
  if (entry.proper && fromEaster < 0 && next.getTime() > ctx.easter.getTime()) {
    return previousFreeDay(from, ctx);
  }
  return next;
}

function placeOne(entry: SanctoralEntry, date: Date, ctx: YearContext): void {
  const t = temporalCelebration(date, ctx);
  const cls = sanctoralPrecedence(entry);
  const key = iso(date);
  const occupant = ctx.sanctoral.get(key);

  if (cls < t.precedence) {
    if (!occupant) {
      ctx.sanctoral.set(key, entry);
      return;
    }
    const occupantCls = sanctoralPrecedence(occupant);
    if (cls < occupantCls) {
      ctx.sanctoral.set(key, entry);
      return;
    }
    if (entry.rank === "SOLEMNITY" || entry.rank === "COMMEMORATION") {
      // A solemnity or All Souls that meets one of equal or higher rank is transferred,
      // never omitted (Universal Norms 60): All Souls on Monday 3 November when All
      // Saints is kept on Sunday 2 November in England and Wales (CBCEW Calendar Notes
      // 2025); St Patrick meeting St Joseph moved out of Holy Week (Ireland, 2035).
      const target = transferTarget(entry, date, ctx);
      ctx.sanctoral.set(iso(target), entry);
      return;
    }
    if (cls === occupantCls && entry.rank === "MEMORIAL" && occupant.rank === "MEMORIAL") {
      // Two obligatory memorials on one day. The Immaculate Heart and the other
      // memorial both become optional (CDW notification of 8 Dec 1998), so the
      // day is the weekday; Mary, Mother of the Church prevails over the
      // memorial it meets (Monday after Pentecost).
      if (entry.key === IMMACULATE_HEART.key || occupant.key === IMMACULATE_HEART.key) {
        ctx.sanctoral.delete(key);
      } else if (entry.key === MARY_MOTHER_OF_THE_CHURCH.key) {
        ctx.sanctoral.set(key, entry);
      }
    }
    return;
  }

  // Impeded. Solemnities transfer; everything else is omitted this year.
  if (entry.rank === "SOLEMNITY") {
    const target = transferTarget(entry, date, ctx);
    ctx.sanctoral.set(iso(target), entry);
  }
}

/** Resolve every sanctoral placement of a civil year into `ctx.sanctoral`. */
function placeSanctoral(ctx: YearContext): void {
  const entries = sanctoralEntries(ctx.calendar);
  // Higher ranks first so lower ones see the occupant.
  const ordered = [...entries].sort((a, b) => sanctoralPrecedence(a) - sanctoralPrecedence(b));
  for (const e of ordered) placeOne(e, keptOn(e, utc(ctx.year, e.month, e.day), ctx.calendar), ctx);

  placeOne(MARY_MOTHER_OF_THE_CHURCH, addDays(ctx.pentecost, 1), ctx);
  placeOne(IMMACULATE_HEART, addDays(ctx.sacredHeart, 1), ctx);
  if (ctx.calendar === "roman-gb-eng" || ctx.calendar === "roman-gb-wls") {
    placeOne(ETERNAL_HIGH_PRIEST, addDays(ctx.pentecost, 4), ctx);
  }
  if (ctx.calendar === "roman-ph") {
    // The third Sunday of January (15 to 21 January).
    const jan15 = utc(ctx.year, 1, 15);
    placeOne(SANTO_NINO, addDays(jan15, (7 - jan15.getUTCDay()) % 7), ctx);
  }

  if (ctx.calendar === "roman-us") {
    // 22 January, or 23 January when the 22nd is a Sunday.
    const jan22 = utc(ctx.year, 1, 22);
    placeOne(US_DAY_OF_PRAYER, jan22.getUTCDay() === 0 ? addDays(jan22, 1) : jan22, ctx);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Holy days of obligation
// ─────────────────────────────────────────────────────────────────────────────

/** US holy days whose obligation is abrogated when they fall on a Saturday or Monday. */
const US_ABROGABLE_HOLY_DAYS = new Set(["mary-mother-of-god", "assumption", "all-saints"]);
const US_FIXED_HOLY_DAYS = new Set(["immaculate-conception", "nativity", "ascension"]);

function holyDayOfObligation(date: Date, key: string, calendar: LiturgicalCalendarId): boolean {
  const dow = date.getUTCDay();
  if (dow === 0) return false;
  if (calendar !== "roman-us") return CALENDAR_RULES[calendar].holyDays.includes(key);
  if (US_FIXED_HOLY_DAYS.has(key)) return true;
  if (US_ABROGABLE_HOLY_DAYS.has(key)) return dow !== 6 && dow !== 1;
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Colours with a choice
// ─────────────────────────────────────────────────────────────────────────────

/** Where the USCCB calendar prints more than one colour for the celebration itself. */
const COLOR_CHOICES: Readonly<Record<string, readonly string[]>> = {
  "advent-3-sunday": ["Rose", "Violet"],
  "lent-4-sunday": ["Rose", "Violet"],
  "all-souls": ["Violet", "White", "Black"],
  "day-of-prayer-for-the-unborn": ["White", "Violet"],
};

// ─────────────────────────────────────────────────────────────────────────────
// Public resolvers
// ─────────────────────────────────────────────────────────────────────────────

function normaliseOptions(opts?: LiturgicalCalendarOptions): Required<LiturgicalCalendarOptions> {
  return {
    calendar: opts?.calendar ?? DEFAULT_LITURGICAL_CALENDAR,
    ascensionOnThursday: opts?.ascensionOnThursday ?? false,
  };
}

export function liturgicalSeasonFor(
  input: Date,
  opts?: LiturgicalCalendarOptions,
): LiturgicalSeason {
  const date = startOfUtcDay(input);
  return seasonOf(date, yearContext(date.getUTCFullYear(), normaliseOptions(opts)));
}

/** Liturgical colour of the day's celebration (Good Friday and martyrs red, etc.). */
export function liturgicalColor(input: Date, opts?: LiturgicalCalendarOptions): string {
  return resolveLiturgicalDay(input, opts).color;
}

/** Bundles the full liturgical description of a civil date. */
export function liturgicalDay(input: Date, opts?: LiturgicalCalendarOptions): LiturgicalDay {
  const date = startOfUtcDay(input);
  const season = liturgicalSeasonFor(date, opts);
  return {
    date: iso(date),
    season,
    seasonLabel: SEASON_LABELS[season],
    color: liturgicalColor(date, opts),
    sundayCycle: sundayCycle(date),
    weekdayCycle: weekdayCycle(date),
    isJubileeYear: isJubileeYear(date.getUTCFullYear()),
  };
}

/**
 * The precise liturgical day for a civil date — the stable key a verified
 * lectionary table maps to Scripture citations — with the Proper of Saints
 * applied under the UNLY precedence and transfer rules.
 */
export function resolveLiturgicalDay(
  input: Date,
  opts?: LiturgicalCalendarOptions,
): LiturgicalDayDetail {
  const options = normaliseOptions(opts);
  const date = startOfUtcDay(input);
  const ctx = yearContext(date.getUTCFullYear(), options);
  const t = temporalCelebration(date, ctx);
  const season = seasonOf(date, ctx);
  const dow = date.getUTCDay();
  const s = ctx.sanctoral.get(iso(date));

  const color = s?.color ?? t.color;
  const base = {
    date: iso(date),
    season,
    seasonLabel: SEASON_LABELS[season],
    colorOptions: COLOR_CHOICES[s?.key ?? t.key] ?? [color],
    sundayCycle: sundayCycle(date),
    weekdayCycle: weekdayCycle(date),
    isJubileeYear: isJubileeYear(date.getUTCFullYear()),
    calendar: options.calendar,
    dayOfWeek: dow,
    isSunday: dow === 0,
    weekOfSeason: t.weekOfSeason,
    temporalKey: t.key,
    temporalCelebration: t.celebration,
  };

  if (s) {
    const lectionaryKey = s.readings === "ferial" ? t.key : s.key;
    return {
      ...base,
      color: s.color,
      rank: s.rank,
      celebration: s.celebration,
      lectionaryKey,
      sanctoral: {
        key: s.key,
        celebration: s.celebration,
        rank: s.rank,
        color: s.color,
        readings: s.readings,
      },
      // A holy day kept on another day than its own carries no obligation there
      // (Dicastery for Divine Worship, Note Prot. n. 51/25, no. 7).
      isHolyDayOfObligation:
        holyDayOfObligation(date, s.key, options.calendar) &&
        (s.month === 0 || (s.month === date.getUTCMonth() + 1 && s.day === date.getUTCDate())),
    };
  }

  return {
    ...base,
    color: t.color,
    rank: t.rank,
    celebration: t.celebration,
    lectionaryKey: t.key,
    isHolyDayOfObligation: holyDayOfObligation(date, t.key, options.calendar),
  };
}

/** "Violet", "Rose or violet", "Violet, white or black": the colours as a phrase. */
export function liturgicalColorLabel(day: Pick<LiturgicalDayDetail, "colorOptions">): string {
  const [first, ...rest] = day.colorOptions;
  if (rest.length === 0) return first;
  const lower = rest.map((c) => c.toLowerCase());
  const last = lower.pop() as string;
  return `${[first, ...lower].join(", ")} or ${last}`;
}

const RANK_LABELS: Record<LiturgicalRank, string> = {
  SOLEMNITY: "Solemnity",
  FEAST: "Feast",
  MEMORIAL: "Memorial",
  COMMEMORATION: "Commemoration",
  SUNDAY: "Sunday",
  WEEKDAY: "Weekday",
};

/**
 * The rank as a reader should see it. The engine files the Triduum and the Day
 * of Prayer under the nearest rank so that the precedence rules work, but neither
 * is printed with that rank: the Triduum stands above every rank, and the Day of
 * Prayer is a day of prayer, not a memorial.
 */
export function liturgicalRankLabel(
  day: Pick<LiturgicalDayDetail, "rank" | "season" | "sanctoral"> & { temporalKey?: string },
): string {
  if (day.season === "triduum") return "Paschal Triduum";
  if (day.sanctoral?.key === US_DAY_OF_PRAYER.key) return "Day of prayer";
  // The USCCB calendar gives these days no title of solemnity; its note says the first
  // eight days of Easter Time "are celebrated as Solemnities of the Lord".
  if (day.temporalKey?.startsWith("easter-octave-") && !day.sanctoral) {
    return "Kept as a solemnity";
  }
  return RANK_LABELS[day.rank];
}

/**
 * The Diocese of Honolulu's own norm: its holy days of obligation are two, the
 * Immaculate Conception and Christmas (Office of Worship, "2026 Liturgical Notes for the
 * Diocese of Honolulu", 6 November 2025, Miscellaneous Notes 1).
 */
export const HONOLULU_HOLY_DAYS_SOURCE =
  "https://www.catholichawaii.org/media/652056/2026-liturgical-notes-for-the-diocese-of-honolulu.pdf";

/**
 * One of the three United States holy days (January 1, August 15, November 1) that are
 * not holy days of obligation in the Diocese of Honolulu (HONOLULU_HOLY_DAYS_SOURCE): in
 * Hawaii they are labelled so, and elsewhere the label names the exception.
 */
export function isUsLocalNormHolyDay(
  day: Pick<LiturgicalDayDetail, "calendar" | "isHolyDayOfObligation" | "lectionaryKey">,
): boolean {
  return (
    day.calendar === "roman-us" &&
    day.isHolyDayOfObligation &&
    US_ABROGABLE_HOLY_DAYS.has(day.lectionaryKey)
  );
}

/**
 * The holy-day note the USCCB prints beside a rank: "Holy day of obligation", or
 * "Not a holy day of obligation this year" when a Saturday or Monday lifts it. On
 * January 1, August 15 and November 1 it names the Diocese of Honolulu's exception; in
 * Hawaii (`hawaii`) they are not holy days of obligation (see isUsLocalNormHolyDay).
 */
export function liturgicalObligationLabel(
  day: Pick<
    LiturgicalDayDetail,
    "calendar" | "isSunday" | "isHolyDayOfObligation" | "lectionaryKey"
  >,
  opts: { hawaii?: boolean } = {},
): string | null {
  if (isUsLocalNormHolyDay(day)) {
    return opts.hawaii
      ? "Not a holy day of obligation in the Diocese of Honolulu"
      : "Holy day of obligation (except in the Diocese of Honolulu)";
  }
  if (day.isHolyDayOfObligation) return "Holy day of obligation";
  const lifted =
    day.calendar === "roman-us" && !day.isSunday && US_ABROGABLE_HOLY_DAYS.has(day.lectionaryKey);
  return lifted ? "Not a holy day of obligation this year" : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// The evening Mass: the Vigil
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The celebrations whose evening-before Mass has readings of its own in the
 * Lectionary. Epiphany and the Ascension have a Vigil Mass in the Missal too, but
 * the Lectionary gives them one formulary, so they read the Mass of the day.
 */
const OWN_VIGIL_READINGS = new Set([
  "nativity",
  "pentecost",
  "nativity-of-john-the-baptist",
  "sts-peter-and-paul",
  "assumption",
]);

/**
 * The US holy days. A day on this list keeps its evening Mass in a year when the
 * obligation is lifted for falling on a Saturday or Monday: the solemnity has not
 * moved, and parishes still anticipate it.
 */
const US_ANTICIPATED_DAYS = new Set([...US_ABROGABLE_HOLY_DAYS, ...US_FIXED_HOLY_DAYS]);

/** What the two-way choice calls the next day's celebration. */
const VIGIL_SHORT_NAMES: Readonly<Record<string, string>> = {
  "all-saints": "All Saints",
  "all-souls": "All Souls",
  ascension: "Ascension",
  assumption: "Assumption",
  "baptism-of-the-lord": "Baptism of the Lord",
  "christ-the-king": "Christ the King",
  "corpus-christi": "Corpus Christi",
  epiphany: "Epiphany",
  "holy-family": "Holy Family",
  "immaculate-conception": "Immaculate Conception",
  "mary-mother-of-god": "Mary, Mother of God",
  nativity: "Christmas",
  "nativity-of-john-the-baptist": "Saint John the Baptist",
  "palm-sunday": "Palm Sunday",
  "santo-nino": "Santo Niño",
  "st-patrick": "Saint Patrick",
  pentecost: "Pentecost",
  "st-joseph": "Saint Joseph",
  "sts-peter-and-paul": "Saints Peter and Paul",
  "trinity-sunday": "Trinity Sunday",
};

function vigilTitle(celebration: string): string {
  if (celebration.startsWith("The ")) return `Vigil of the ${celebration.slice(4)}`;
  if (/^(\d|Second )/.test(celebration)) return `Vigil of the ${celebration}`;
  return `Vigil of ${celebration}`;
}

export interface EveningMass {
  /** The day this evening anticipates. */
  next: LiturgicalDayDetail;
  /** True when the Lectionary gives this evening readings of its own. */
  ownReadings: boolean;
  /** "Vigil of the 32nd Sunday in Ordinary Time". */
  title: string;
  /** The choice as a reader sees it: "Sunday Vigil (Saturday evening)". */
  label: string;
}

/**
 * The anticipated evening Mass a civil date offers, or null when it has none.
 *
 * A Saturday evening is Sunday's, whatever the Saturday itself is: the daytime
 * Mass may be a solemnity or a feast, but a Saturday evening Mass in the United
 * States is the Mass of Sunday, and it satisfies the Sunday obligation (can. 1248
 * §1). A solemnity that falls on the Sunday replaces it, so its Mass is what the
 * evening anticipates.
 *
 * Any other day's evening anticipates only a holy day or a solemnity with its own
 * Vigil readings, and only when the Table of Liturgical Days lets the next day's
 * First Vespers displace this day's Second (UNLY 61): the Second Sunday of Advent
 * keeps its evening when the Immaculate Conception is on the Monday, and the Sacred
 * Heart keeps its own when John the Baptist is on the Saturday, since a tie goes to
 * the current day. Christmas Eve is the exception: its Vigil is celebrated on the
 * evening of 24 December even when that is the Fourth Sunday of Advent.
 *
 * Holy Saturday returns null: the Easter Vigil is already its only Mass, so there
 * are not two Masses to choose between.
 */
export function eveningMass(input: Date, opts?: LiturgicalCalendarOptions): EveningMass | null {
  const options = normaliseOptions(opts);
  const date = startOfUtcDay(input);
  const today = resolveLiturgicalDay(date, options);
  if (today.temporalKey === "easter-vigil") return null;

  const tomorrow = addDays(date, 1);
  const next = resolveLiturgicalDay(tomorrow, options);
  const key = next.sanctoral?.key ?? next.temporalKey;
  const ownReadings = OWN_VIGIL_READINGS.has(key);
  if (!next.isSunday) {
    const anticipated =
      ownReadings ||
      (options.calendar === "roman-us"
        ? US_ANTICIPATED_DAYS.has(key)
        : CALENDAR_RULES[options.calendar].holyDays.includes(key));
    if (!anticipated) return null;
    if (
      key !== "nativity" &&
      observedPrecedence(tomorrow, options) >= observedPrecedence(date, options)
    ) {
      return null;
    }
  }

  const weekday = WEEKDAY_LABELS[today.dayOfWeek];
  return {
    next,
    ownReadings,
    title: vigilTitle(next.celebration),
    // A weekday holy day without a short name is called by its own name, never "Sunday".
    label: `${VIGIL_SHORT_NAMES[key] ?? (next.isSunday ? "Sunday" : next.celebration)} Vigil (${weekday} evening)`,
  };
}

/**
 * Solemnities the General Roman Calendar keeps on a weekday that a conference of
 * bishops may keep on another day: the Epiphany, the Ascension and Corpus Christi on a
 * Sunday (Universal Norms on the Liturgical Year 7; Canada, England and Wales, and many
 * others), and Saint Joseph, which some conferences move.
 */
const GENERAL_MOVABLE_SOLEMNITIES = new Set([
  "epiphany",
  "ascension",
  "corpus-christi",
  "st-joseph",
]);

/**
 * True when a date's evening Mass is the one a page opens on from noon (see
 * `prefersEveningMass`). In the General Roman Calendar it is not when the next day is a
 * weekday Epiphany, Ascension, Corpus Christi or Saint Joseph: the visitor's own country
 * may keep that solemnity on another day, so the evening Mass stays a choice only.
 */
export function eveningMassIsDefault(input: Date, opts?: LiturgicalCalendarOptions): boolean {
  const evening = eveningMass(input, opts);
  if (!evening) return false;
  // An evening whose readings are its country's own (not in Via Fidei) is not opened on
  // by itself: the day's own Mass has readings to show.
  if (evening.next.sanctoral?.readings === "national") return false;
  if (normaliseOptions(opts).calendar !== "roman-general" || evening.next.isSunday) return true;
  return !GENERAL_MOVABLE_SOLEMNITIES.has(evening.next.sanctoral?.key ?? evening.next.temporalKey);
}

/** Said where a national celebration's readings are its country's own (readings "national"). */
export const NATIONAL_READINGS_NOTE =
  "The readings of this celebration are proper to this country's Lectionary and are not yet in Via Fidei.";

/** A solemnity the General Roman Calendar keeps on a weekday and many countries on a Sunday. */
export type MovedSolemnity = "epiphany" | "ascension" | "corpus-christi";

/**
 * On the General Roman Calendar's weekday Epiphany (6 January), Ascension (Thursday) or
 * Corpus Christi (Thursday), the Sunday many countries keep it on instead; on that
 * Sunday, the solemnity they keep today (`today: true`). Null on any other date, and when
 * 6 January is itself a Sunday. The Sundays are those of the Universal Norms 7: the
 * Epiphany on the Sunday from 2 to 8 January, the Ascension on the Seventh Sunday of
 * Easter, Corpus Christi on the Sunday after Holy Trinity.
 */
export function movedSolemnity(
  input: Date,
): { feast: MovedSolemnity; today: boolean; other: Date } | null {
  const date = startOfUtcDay(input);
  const year = date.getUTCFullYear();
  const same = (a: Date, b: Date) => a.getTime() === b.getTime();
  const epiphany = new Date(Date.UTC(year, 0, 6));
  const epiphanySunday = new Date(
    Date.UTC(year, 0, 2 + ((7 - new Date(Date.UTC(year, 0, 2)).getUTCDay()) % 7)),
  );
  const e = easterSunday(year);
  const easter = new Date(Date.UTC(year, e.month - 1, e.day));
  const pairs: [MovedSolemnity, Date, Date][] = [
    ["epiphany", epiphany, epiphanySunday],
    ["ascension", addDays(easter, 39), addDays(easter, 42)],
    ["corpus-christi", addDays(easter, 60), addDays(easter, 63)],
  ];
  for (const [feast, weekday, sunday] of pairs) {
    if (same(weekday, sunday)) continue;
    if (same(date, weekday)) return { feast, today: false, other: sunday };
    if (same(date, sunday)) return { feast, today: true, other: weekday };
  }
  return null;
}

/** The Table of Liturgical Days class of what a date actually celebrates. */
function observedPrecedence(date: Date, options: Required<LiturgicalCalendarOptions>): Precedence {
  const ctx = yearContext(date.getUTCFullYear(), options);
  const s = ctx.sanctoral.get(iso(date));
  return s ? sanctoralPrecedence(s) : temporalCelebration(date, ctx).precedence;
}

// ─────────────────────────────────────────────────────────────────────────────
// The Masses of a date, and the Ascension's two observances
// ─────────────────────────────────────────────────────────────────────────────

const LONG_DAY = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * What the USCCB's calendar notes for the four dates the two observances differ, or
 * null on any other date. Most of the country keeps the Ascension on the Seventh
 * Sunday of Easter, which is what the site shows first, so someone in the provinces
 * that keep Thursday must be told, or would miss a holy day of obligation.
 */
export function ascensionNote(input: Date, opts?: LiturgicalCalendarOptions): string | null {
  // The Thursday provinces are the United States': no other calendar has the note.
  if (normaliseOptions(opts).calendar !== "roman-us") return null;
  const date = startOfUtcDay(input);
  const easter = easterDate(date.getUTCFullYear());
  if (![38, 39, 41, 42].includes(dayDiff(date, easter))) return null;
  const thursday = LONG_DAY.format(addDays(easter, 39));
  const sunday = LONG_DAY.format(addDays(easter, 42));
  return `In the ecclesiastical provinces of ${ASCENSION_THURSDAY_PROVINCES}, the Ascension of the Lord is kept on ${thursday}, as a holy day of obligation. All other provinces of the United States keep it on ${sunday}.`;
}

/** One Mass a date offers, as the choice of Masses calls it. */
export interface MassOption {
  label: string;
  /** True when this is the date's evening Mass (?mass=vigil). */
  evening: boolean;
  /** True when this is what the provinces that keep the Ascension on Thursday read. */
  ascensionOnThursday: boolean;
}

/**
 * Every Mass a date offers, the day's own first: its evening Mass when it has one,
 * and on the four dates the Ascension's observances differ, what the provinces that
 * keep Thursday read, as the USCCB's two columns for those dates do.
 */
export function massOptions(input: Date, opts?: LiturgicalCalendarOptions): MassOption[] {
  const date = startOfUtcDay(input);
  const weekday = WEEKDAY_LABELS[date.getUTCDay()];
  // The evening Mass (and its name) is the asked calendar's own; the Thursday-province
  // alternatives exist only in the United States' calendar.
  const options_ = normaliseOptions(opts);
  const evening = eveningMass(date, { calendar: options_.calendar });
  const options: MassOption[] = [
    { label: `${weekday} Mass`, evening: false, ascensionOnThursday: false },
  ];
  if (evening) options.push({ label: evening.label, evening: true, ascensionOnThursday: false });
  if (options_.calendar !== "roman-us") return options;
  const thursday = (label: string, isEvening: boolean) =>
    options.push({ label, evening: isEvening, ascensionOnThursday: true });
  switch (dayDiff(date, easterDate(date.getUTCFullYear()))) {
    case 38:
      thursday("Ascension Vigil (Wednesday evening), where kept on Thursday", true);
      break;
    case 39:
      thursday("The Ascension, where kept on Thursday", false);
      break;
    case 41:
      thursday(
        "7th Sunday of Easter Vigil (Saturday evening), where the Ascension was on Thursday",
        true,
      );
      break;
    case 42:
      options[0].label = "The Ascension of the Lord";
      thursday("7th Sunday of Easter, where the Ascension was on Thursday", false);
      break;
  }
  return options;
}

/**
 * The readings page's address for a date and one of the Masses it offers. `day` says
 * the day's own Mass was chosen (?mass=day) on a date that also has an evening Mass:
 * an address that names no Mass leaves the choice to the site, which for the current
 * day is the evening Mass from noon (`prefersEveningMass` in mass-default.ts), so a
 * visitor who picked the day's own Mass in the afternoon must be able to say so.
 */
export function massHref(
  isoDate: string,
  option: {
    evening?: boolean;
    ascensionOnThursday?: boolean;
    variant?: string | null;
    day?: boolean;
    /** A calendar other than the United States' (?calendar=, see CALENDAR_PARAMS). */
    calendar?: LiturgicalCalendarId;
  },
): string {
  const parts = [`date=${isoDate}`];
  const calendar = option.calendar ? CALENDAR_PARAMS[option.calendar] : null;
  if (calendar) parts.push(`calendar=${calendar}`);
  if (option.evening) parts.push("mass=vigil");
  else if (option.day) parts.push("mass=day");
  if (option.ascensionOnThursday) parts.push("ascension=thursday");
  if (option.variant) parts.push(`variant=${option.variant}`);
  return `/liturgy/readings?${parts.join("&")}`;
}
