/**
 * Which calendar answers a Church and region, and how much of it Via Fidei has verified.
 *
 * The rule (owner, 2026-11-28): never Roman data under another Church's name. A Church
 * and region shows only the levels listed here, each checked against that Church's own
 * official source; everything else is said plainly to be not yet in Via Fidei.
 *
 * Levels:
 * - "day": the whole liturgical day (celebration, season, rank, colour, cycles).
 *   Only the Latin Church has it today, from the engine in liturgical-calendar.ts.
 * - "readings": the day's Mass readings (Latin: the Lectionary tables).
 * - "frame": for a Byzantine Church, the frame of each day (byzantine.ts): the movable
 *   cycle, the great feasts of the fixed cycle, the fasting seasons and, where the
 *   Church's calendar gives them, the Sunday tone and Matins Gospel. Not the saints of
 *   each day, nor the readings.
 * - "paschal": the date of Pascha (Easter) by the Church's own Paschalion, for the
 *   years its official source confirms.
 *
 * Pure data, no imports beyond the calendar folder.
 */
import { byzantineDay, type ByzantineRules } from "./byzantine";
import { syroMalabarDay } from "./east-syriac";
import { maroniteDay } from "./maronite";
import type { FrameDay } from "./frame";
import { type ChurchChoice, type ChurchId } from "./churches";
import { paschaFor, type Paschalion } from "./paschalion";

export type CalendarLevel = "day" | "readings" | "frame" | "paschal";

export interface CalendarSource {
  publisher: string;
  title: string;
  url: string;
}

/**
 * Countries where the Catholic Church keeps Holy Week and Easter, in some or all places,
 * on the Orthodox date even though it otherwise uses the Gregorian Easter: Greece,
 * Cyprus, Egypt, Ethiopia, Eritrea, Jordan, the Ramallah region and Northern Palestine,
 * Antakya; and, from 2015, the Eastern Catholic Churches in the Holy Land. Sources:
 * B. J. Groen, "Calendrical Labyrinth and Paschal Envisioning" (Graz/Pro Oriente, 2021);
 * Agenzia Fides, 10 April 2015; the Syriac Catholic Eparchy of Cairo, 2 May 2021
 * (syr-cath.org/news/printn/3935). Until each place's own rule is modelled and checked,
 * no Gregorian-Easter calendar is answered for them.
 */
export const ORTHODOX_EASTER_COUNTRIES: ReadonlySet<string> = new Set([
  "GR",
  "CY",
  "EG",
  "ET",
  "ER",
  "JO",
  "PS",
  "IL",
  "TR",
]);

/** See USCCB_COUNTRIES below (the US Virgin Islands: Diocese of St. Thomas). */
export const US_CALENDAR_COUNTRIES = ["US", "VI"] as const;

export const SOURCES = {
  usccb: {
    publisher: "United States Conference of Catholic Bishops, Secretariat of Divine Worship",
    title: "Liturgical Calendar for the Dioceses of the United States of America",
    url: "https://www.usccb.org/resources/liturgical-calendar-dioceses-united-states-america",
  },
  ugccCalendarReform: {
    publisher: "Ukrainian Greek Catholic Church",
    title:
      "Historical decision: the UGCC in Ukraine switches to a new calendar (6 February 2023; the Paschalia are kept)",
    url: "https://ugcc.ua/en/data/historical-decision-the-ugcc-in-ukraine-switches-to-a-new-calendar-232/",
  },
  ugccCalendar2026: {
    publisher: "Patriarchal Liturgical Commission, Ukrainian Greek Catholic Church",
    title: "Church calendar of the UGCC for 2026",
    url: "https://ugcc.ua/data/tserkovnyy-kalendar-ugkts-na-2026-rik-8059/",
  },
  maroniteOrdo: {
    publisher: "Eparchy of Saint Maron of Brooklyn (USA)",
    title:
      "Order for the Prayer of the Faithful according to the Rite of the Syriac Maronite Church 2026-2027",
    url: "https://www.stmaron.org/s/2026-2027-Ordo-Complete.pdf",
  },
  hajdudorogOrdo: {
    publisher: "Metropolia of Hajdúdorog, Hungarian Greek Catholic Church",
    title: "Liturgical ordos 2020/21-2026/27",
    url: "https://hd.gorogkatolikus.hu/liturgia-utasitas",
  },
  bruCalendar: {
    publisher: "Romanian Church United with Rome, Greek-Catholic (Biserica Română Unită cu Roma)",
    title: "Liturgical calendars 2025 and 2026",
    url: "https://www.bru.ro/calendar-liturgic-2026/",
  },
  mciPittsburgh: {
    publisher: "Metropolitan Cantor Institute, Byzantine Catholic Archeparchy of Pittsburgh",
    title: "Liturgical Calendar for the Year of Grace (2005-2027)",
    url: "https://mci.archpitt.org/LiturgicalCalendar.html",
  },
  syroMalabar: {
    publisher: "Commission for Liturgy, Syro-Malabar Major Archiepiscopal Curia, Mount St. Thomas",
    title: "Syro-Malabar Liturgical Calendar (Second Set) 2025-2026",
    url: "https://www.syromalabarliturgy.org/assets/uploads/pdfs/beef9-2025-2026-panchangam-english-pdf-text-.pdf",
  },
  cccbOrdo: {
    publisher: "Canadian Conference of Catholic Bishops",
    title: "Ordo 2026-2027, Liturgical Calendar",
    url: "https://www.cccb.ca/wp-content/uploads/2024/10/2026-2027.pdf",
  },
  cbcewEngland: {
    publisher: "Liturgy Office of the Catholic Bishops' Conference of England and Wales",
    title: "National Calendar for England",
    url: "https://www.liturgyoffice.org.uk/Calendar/National/England1.shtml",
  },
  cbcewWales: {
    publisher: "Liturgy Office of the Catholic Bishops' Conference of England and Wales",
    title: "National Calendar for Wales",
    url: "https://www.liturgyoffice.org.uk/Calendar/National/Wales1.shtml",
  },
  icbcProper: {
    publisher: "Irish Catholic Bishops' Conference",
    title: "National Proper for Ireland (2009)",
    url: "https://www.catholicbishops.ie/wp-content/uploads/2024/09/National-Proper-for-Ireland-web.pdf",
  },
  australia: {
    publisher: "Liturgy Brisbane, Archdiocese of Brisbane (the Australian calendar)",
    title: "2027 Liturgical Calendar",
    url: "https://liturgybrisbane.net.au/resources/liturgical-calendars/2027-liturgical-calendar/",
  },
  nzcbc: {
    publisher: "New Zealand Catholic Bishops Conference",
    title: "National Calendar 2027",
    url: "https://www.catholic.org.nz/assets/FINAL-National-Calendar-2027.pdf",
  },
  cbcpNorms: {
    publisher: "Catholic Bishops' Conference of the Philippines",
    title: "Updated Complementary Norms to the 1983 Code of Canon Law",
    url: "https://cbcponline.net/updated-complementary-norms-to-the-1983-canon-law-of-the-cbcp/",
  },
  syroMalankara: {
    publisher: "Synodal Commission for Liturgy, Syro-Malankara Major Archiepiscopal Curia",
    title: "The Syro-Malankara Catholic Church: The Sacred Lectionary 2025-2026",
    url: "https://malankaracatholicchurch.in//admin/about/Panchangam_2025-26_English.pdf",
  },
} satisfies Record<string, CalendarSource>;

interface PaschalRule {
  paschalion: Paschalion;
  /** The civil years the source confirms (inclusive). */
  from: number;
  to: number;
  source: CalendarSource;
  /** Countries the rule is confirmed for; null = the whole Church, except ORTHODOX_EASTER_COUNTRIES. */
  countries: readonly string[] | null;
}

/**
 * Pascha dates confirmed by a Church's own official source:
 * - Ukrainian Greek Catholic Church in Ukraine: Julian Paschalion kept by the Synod's
 *   decision of 1-2 February 2023 (fixed feasts moved to the new style on 1 Sept 2023).
 * - Ruthenian (Byzantine Catholic Metropolia of Pittsburgh, USA): the Gregorian Pascha in
 *   every one of its calendars 2005-2027.
 * - Maronite Church, Eparchy of Saint Maron (USA): the Resurrection on 5 April 2026 (desk
 *   calendar 2026) and 28 March 2027 (Ordo 2026-2027).
 * - Hungarian Greek Catholic Church (Hungary): the Gregorian Pascha in each of its
 *   liturgical ordos 2020/21-2026/27.
 * - Romanian Church United with Rome (Romania): Pascha 20 April 2025 and 12 April 2026
 *   in its own calendars (the Julian Paschalion).
 * - Syro-Malabar Church: the printed table of Easter 2026-2030 (all Gregorian).
 * - Syro-Malankara Catholic Church: the Great Lent 15 February - 5 April 2026.
 */
const PASCHAL_RULES: Partial<Record<ChurchId, PaschalRule>> = {
  ukrainian: {
    paschalion: "julian",
    from: 2023,
    to: 2030,
    source: SOURCES.ugccCalendarReform,
    countries: ["UA"],
  },
  maronite: {
    paschalion: "gregorian",
    from: 2026,
    to: 2027,
    source: SOURCES.maroniteOrdo,
    countries: ["US"],
  },
  hungarian: {
    paschalion: "gregorian",
    from: 2021,
    to: 2027,
    source: SOURCES.hajdudorogOrdo,
    countries: ["HU"],
  },
  romanian: {
    paschalion: "julian",
    from: 2025,
    to: 2026,
    source: SOURCES.bruCalendar,
    countries: ["RO"],
  },
  ruthenian: {
    paschalion: "gregorian",
    from: 2005,
    to: 2027,
    source: SOURCES.mciPittsburgh,
    countries: ["US"],
  },
  "syro-malabar": {
    paschalion: "gregorian",
    from: 2026,
    to: 2030,
    source: SOURCES.syroMalabar,
    countries: null,
  },
  "syro-malankara": {
    paschalion: "gregorian",
    from: 2026,
    to: 2026,
    source: SOURCES.syroMalankara,
    countries: null,
  },
};

/** 1 September 2023, when the UGCC in Ukraine moved its fixed cycle to the new style. */
const UGCC_NEW_STYLE_FROM = Date.UTC(2023, 8, 1);

interface FrameRule {
  /** The Byzantine usage rules (byzantine.ts), or the tradition's own day function. */
  rules?: ByzantineRules;
  day?: (date: Date) => FrameDay;
  /** The first and last civil dates the Church's own calendars confirm ("2020-09-01"). */
  from: string;
  to: string;
  /** The calendar a date was checked against ("2025-09-14" → that year's calendar). */
  source: (iso: string) => CalendarSource;
  countries: readonly string[] | null;
}

const once = (source: CalendarSource) => () => source;

/** The Metropolitan Cantor Institute's calendar of the date's own year. */
const mciYear = (iso: string): CalendarSource => ({
  publisher: SOURCES.mciPittsburgh.publisher,
  title: `Liturgical Calendar for the Year of Grace ${iso.slice(0, 4)}`,
  url: `https://mci.archpitt.org/LiturgicalCalendar${iso.slice(0, 4)}.html`,
});

/** The UGCC's own calendar of the date's year, or the Synod's decision for the rules. */
const UGCC_CALENDARS: readonly { from: string; to: string; title: string; url: string }[] = [
  {
    from: "2023-09-01",
    to: "2023-12-31",
    title: "Church calendar in the new style, September-December 2023",
    url: "https://ugcc.ua/data/tserkovnyy-kalendar-za-novym-stylem-veresen-gruden-2023-2154/",
  },
  {
    from: "2024-01-01",
    to: "2024-12-31",
    title: "Church calendar of the UGCC for 2024",
    url: "https://ugcc.ua/data/tserkovnyy-kalendar-ugkts-na-2024-rik-3911/",
  },
  {
    from: "2025-01-01",
    to: "2025-12-31",
    title: "Church calendar of the UGCC for 2025",
    url: "https://ugcc.ua/data/tserkovnyy-kalendar-ugkts-na-2025-rik-5931/",
  },
  {
    from: "2026-01-01",
    to: "2026-12-31",
    title: "Church calendar of the UGCC for 2026",
    url: "https://ugcc.ua/data/tserkovnyy-kalendar-ugkts-na-2026-rik-8059/",
  },
];
const ugccYear = (iso: string): CalendarSource => {
  const own = UGCC_CALENDARS.find((c) => iso >= c.from && iso <= c.to);
  return own
    ? { publisher: SOURCES.ugccCalendar2026.publisher, title: own.title, url: own.url }
    : SOURCES.ugccCalendarReform;
};

/** The Hajdúdorog ordo of the liturgical year (September to August) that holds the date. */
const HAJDUDOROG_ORDOS: Readonly<Record<number, string>> = {
  2020: "2c66bd604741d869c36e7a403def9261",
  2021: "4b609772e819fda9e822d117c37f7c40",
  2022: "705f89fac0c91c3399f8e0c2d10342a1",
  2023: "0dfa2079cae8a7ca5265165e2abc4865",
  2024: "a9d392c711c68fd7abb9157514c00e04",
  2025: "049b147e1b59a9ee1fc9f02f262bebee",
  2026: "3ce8faf4a37a18839c0b75e99180978f",
};
const hajdudorogYear = (iso: string): CalendarSource => {
  const y = Number(iso.slice(0, 4));
  const start = Number(iso.slice(5, 7)) >= 9 ? y : y - 1;
  const doc = HAJDUDOROG_ORDOS[start];
  return {
    publisher: SOURCES.hajdudorogOrdo.publisher,
    title: `Liturgical ordo ${start}/${String(start + 1).slice(2)}`,
    url: doc ? `https://hd.gorogkatolikus.hu/media_doc/${doc}.pdf` : SOURCES.hajdudorogOrdo.url,
  };
};

/** The Romanian Church's calendar of the date's year. */
const bruYear = (iso: string): CalendarSource => ({
  publisher: SOURCES.bruCalendar.publisher,
  title: `Liturgical calendar ${iso.slice(0, 4)}`,
  url: `https://www.bru.ro/calendar-liturgic-${iso.slice(0, 4)}/`,
});

const NO_VOLUNTARY: readonly ByzantineRules["voluntaryFasts"][number][] = [];

/**
 * Byzantine and other Eastern Churches whose day frame is checked against their own
 * calendars (tests/content/byzantine-frame.test.ts and the tradition tests):
 * - Ruthenian (Metropolia of Pittsburgh, USA), 2005-2027: every year's MCI calendar.
 * - Ukrainian Greek Catholic Church in Ukraine, 2023-2030: its calendars for
 *   Sept-Dec 2023, 2024, 2025 and 2026; the Synod's decision (new style from
 *   1 September 2023, the Julian Paschalion kept) for the years without one online.
 * - Hungarian Greek Catholic Church, Sept 2020 - Aug 2027: its ordos 2020/21-2026/27.
 * - Romanian Church United with Rome, 2025-2026: its calendars for 2025 and 2026.
 * - Syro-Malabar and Maronite (US): see their modules.
 */
const FRAME_RULES: Partial<Record<ChurchId, FrameRule>> = {
  hungarian: {
    rules: {
      paschalion: "gregorian",
      fixedStyle: () => "new",
      zacchaeus: true,
      zacchaeusYieldsToTheophany: false,
      tones: true,
      matinsGospels: false,
      pentecostTone: true,
      thomasSundayTone: true,
      // The ordo prints the tone on the Nativity (2022) and the Transfiguration (2023), not
      // on the Exaltation (2025).
      toneOnLordsFeasts: ["nativity", "transfiguration"],
      resurrectionGospelOnFeasts: false,
      numberSundays: false,
      numberBeside: [],
      numberZacchaeus: false,
      vigilOnSunday: false,
      // "bűnbánati időszak kezdete": 15 November, the Monday after All Saints, 1 August;
      // "A szent nagyböjti időszak kezdete" on Clean Monday.
      fastSeasons: true,
      saturdayFastStartsFriday: false,
      singleFastDays: false,
      voluntaryFasts: NO_VOLUNTARY,
      movesDisplaced: false,
    },
    from: "2020-09-01",
    to: "2027-08-31",
    source: hajdudorogYear,
    countries: ["HU"],
  },
  romanian: {
    rules: {
      paschalion: "julian",
      fixedStyle: () => "new",
      zacchaeus: true,
      zacchaeusYieldsToTheophany: true,
      // 2025: "DUMINICA 32 dR (Zaheu vameșul)" on 26 January, the Canaanite Woman with the
      // Meeting on 2 February, the Publican on 9 February.
      canaaniteBeforePublican: [2025],
      tones: false,
      matinsGospels: false,
      pentecostTone: false,
      thomasSundayTone: false,
      toneOnLordsFeasts: [],
      resurrectionGospelOnFeasts: false,
      numberSundays: false,
      numberBeside: [],
      numberZacchaeus: false,
      vigilOnSunday: false,
      fastSeasons: true,
      saturdayFastStartsFriday: true,
      singleFastDays: false,
      voluntaryFasts: NO_VOLUNTARY,
      movesDisplaced: false,
    },
    from: "2025-01-01",
    to: "2026-12-31",
    source: bruYear,
    countries: ["RO"],
  },
  ukrainian: {
    rules: {
      paschalion: "julian",
      fixedStyle: (date) => (date.getTime() < UGCC_NEW_STYLE_FROM ? "old" : "new"),
      zacchaeus: true,
      zacchaeusYieldsToTheophany: true,
      tones: true,
      matinsGospels: true,
      pentecostTone: false,
      thomasSundayTone: false,
      // 14 September 2025: "Неділя 14-та … Глас 5, Єв. 3" with the Exaltation.
      toneOnLordsFeasts: ["nativity", "theophany", "transfiguration", "exaltation-cross"],
      resurrectionGospelOnFeasts: true,
      numberSundays: true,
      // The count is printed beside the Sundays of the fixed cycle and the Exaltation
      // (2023-2026; it is left out now and then: 18 January 2026), never beside Zacchaeus.
      numberBeside: [
        "before-theophany",
        "after-theophany",
        "six-councils-fathers",
        "before-exaltation",
        "after-exaltation",
        "seventh-council-fathers",
        "forefathers",
        "before-nativity",
        "after-nativity",
        "exaltation-cross",
        "nativity",
        "theophany",
        "transfiguration",
      ],
      numberZacchaeus: false,
      vigilOnSunday: true,
      fastSeasons: true,
      saturdayFastStartsFriday: false,
      singleFastDays: false,
      voluntaryFasts: NO_VOLUNTARY,
      movesDisplaced: false,
      names: {
        "before-nativity": "Sunday before the Nativity (Sunday of the Holy Fathers)",
        meeting: "Encounter of Our Lord with Simeon and Anna",
      },
    },
    from: "2023-01-01",
    to: "2030-12-31",
    source: ugccYear,
    countries: ["UA"],
  },
  ruthenian: {
    rules: {
      paschalion: "gregorian",
      fixedStyle: () => "new",
      zacchaeus: true,
      zacchaeusYieldsToTheophany: true,
      tones: true,
      matinsGospels: true,
      pentecostTone: false,
      thomasSundayTone: true,
      toneOnLordsFeasts: [],
      resurrectionGospelOnFeasts: false,
      numberSundays: true,
      numberBeside: ["six-councils-fathers"],
      numberZacchaeus: true,
      vigilOnSunday: false,
      fastSeasons: true,
      saturdayFastStartsFriday: false,
      singleFastDays: true,
      // "In the Byzantine (Ruthenian) Metropolitan Church, all these may be kept
      // voluntarily by the faithful, but are not obligatory" (MCI, Fasting).
      voluntaryFasts: ["apostles-fast", "dormition-fast", "nativity-fast"],
      movesDisplaced: true,
      names: { "nativity-fast": "Saint Philip's Fast (the Nativity Fast)" },
    },
    from: "2005-01-01",
    to: "2027-12-31",
    source: mciYear,
    countries: ["US"],
  },
  // Syro-Malabar Church (East Syriac): its Commission for Liturgy's calendar 2025-2026,
  // checked Sunday by Sunday (east-syriac.ts), and the year 2026-2027 by the same book's
  // rules and its table of Easter dates; to the eve of the First Sunday of Annunciation 2027.
  "syro-malabar": {
    day: syroMalabarDay,
    from: "2025-11-30",
    to: "2027-11-27",
    source: once(SOURCES.syroMalabar),
    countries: null,
  },
  // Maronite Church, Eparchy of Saint Maron of Brooklyn (USA): the dates its Ordo
  // 2026-2027 prints (1 Nov 2026 - 8 Jan 2028; its 62 Sundays checked against these
  // names), with the Statutes' holy days, fasts and Friday abstinence.
  maronite: {
    day: maroniteDay,
    from: "2026-11-01",
    to: "2028-01-08",
    source: once(SOURCES.maroniteOrdo),
    countries: ["US"],
  },
};

/** The official calendar a "not yet in Via Fidei" answer points to, where one is online. */
const OFFICIAL_CALENDARS: Partial<
  Record<ChurchId, { source: CalendarSource; countries: readonly string[] | null }>
> = {
  ruthenian: { source: SOURCES.mciPittsburgh, countries: ["US"] },
  hungarian: { source: SOURCES.hajdudorogOrdo, countries: ["HU"] },
  maronite: { source: SOURCES.maroniteOrdo, countries: ["US"] },
  romanian: { source: SOURCES.bruCalendar, countries: ["RO"] },
  "syro-malabar": { source: SOURCES.syroMalabar, countries: null },
  "syro-malankara": { source: SOURCES.syroMalankara, countries: null },
};

export type UnavailableReason =
  /** "byzantine" is a family: the person is asked which Church. */
  | "choose-church"
  /** The Catholic Church there keeps Easter on the Orthodox date in some or all places. */
  | "orthodox-easter-region"
  /** This Church's calendar is not yet in Via Fidei. */
  | "not-yet";

/**
 * The Latin Church's computed calendars (liturgical-calendar.ts `LiturgicalCalendarId`,
 * repeated here so this folder imports nothing else; a test keeps the two the same).
 */
export const ROMAN_ENGINES = [
  "roman-general",
  "roman-us",
  "roman-ca",
  "roman-gb-eng",
  "roman-gb-wls",
  "roman-ie",
  "roman-au",
  "roman-nz",
  "roman-ph",
] as const;
export type RomanEngine = (typeof ROMAN_ENGINES)[number];

/**
 * The countries (and, for the United Kingdom, the nations: ISO 3166-2 GB-ENG, GB-WLS,
 * GB-SCT, GB-NIR) whose bishops' conference's own calendar Via Fidei computes, with its
 * source. "GB" alone (a time zone names only the country) is England's calendar, the
 * nation where most of the United Kingdom lives; the page says the others differ.
 * Northern Ireland belongs to the Irish Bishops' Conference. Scotland's calendar is not
 * yet in Via Fidei: it gets the General Roman Calendar, said so.
 */
const NATIONAL_ENGINES: Readonly<Record<string, { engine: RomanEngine; source: CalendarSource }>> =
  {
    CA: { engine: "roman-ca", source: SOURCES.cccbOrdo },
    GB: { engine: "roman-gb-eng", source: SOURCES.cbcewEngland },
    "GB-ENG": { engine: "roman-gb-eng", source: SOURCES.cbcewEngland },
    // The Isle of Man (Archdiocese of Liverpool), Jersey and Guernsey (Diocese of
    // Portsmouth) belong to English dioceses.
    IM: { engine: "roman-gb-eng", source: SOURCES.cbcewEngland },
    JE: { engine: "roman-gb-eng", source: SOURCES.cbcewEngland },
    GG: { engine: "roman-gb-eng", source: SOURCES.cbcewEngland },
    "GB-WLS": { engine: "roman-gb-wls", source: SOURCES.cbcewWales },
    "GB-NIR": { engine: "roman-ie", source: SOURCES.icbcProper },
    IE: { engine: "roman-ie", source: SOURCES.icbcProper },
    AU: { engine: "roman-au", source: SOURCES.australia },
    NZ: { engine: "roman-nz", source: SOURCES.nzcbc },
    PH: { engine: "roman-ph", source: SOURCES.cbcpNorms },
  };

export interface CalendarResolution {
  church: ChurchChoice;
  country: string | null;
  /** The Roman engine calendar that answers the whole day, or null. */
  engine: RomanEngine | null;
  levels: CalendarLevel[];
  reason: UnavailableReason | null;
  /** The Church's own official calendar, when the answer is incomplete and one is online. */
  officialCalendar: CalendarSource | null;
  /** Where the paschal level comes from (null without it). */
  paschalSource: CalendarSource | null;
}

function appliesTo(
  countries: readonly string[] | null,
  country: string | null,
  unknownRegion: boolean,
): boolean {
  if (countries) return country !== null && countries.includes(country);
  // A whole-Church rule holds everywhere except the Orthodox-Easter places, so an
  // unknown region (which might be one of them) does not get it.
  if (unknownRegion) return false;
  return country === null || !ORTHODOX_EASTER_COUNTRIES.has(country);
}

/**
 * Countries whose Latin dioceses keep the calendar of the United States Conference of
 * Catholic Bishops. Puerto Rico has its own conference, and Guam, the Northern Mariana
 * Islands and American Samoa belong to the Episcopal Conference of the Pacific, so
 * they are not here.
 */
const USCCB_COUNTRIES: ReadonlySet<string> = new Set(US_CALENDAR_COUNTRIES);

/** Resolve a Church (any stored spelling already normalized) and an ISO country code. */
export function resolveCalendarSpec(
  church: ChurchChoice,
  country: string | null,
  opts: { unknownRegion?: boolean } = {},
): CalendarResolution {
  const unknownRegion = opts.unknownRegion === true && !country;
  const cc = country ? country.toUpperCase() : null;
  const base = { church, country: cc, officialCalendar: null, paschalSource: null };

  if (church === "byzantine") {
    return { ...base, engine: null, levels: [], reason: "choose-church" };
  }

  if (church === "roman") {
    if (cc && ORTHODOX_EASTER_COUNTRIES.has(cc)) {
      return { ...base, engine: null, levels: [], reason: "orthodox-easter-region" };
    }
    if ((!cc && !unknownRegion) || (cc && USCCB_COUNTRIES.has(cc))) {
      return {
        ...base,
        country: cc ?? "US",
        engine: "roman-us",
        levels: ["day", "readings", "paschal"],
        reason: null,
        officialCalendar: null,
        paschalSource: SOURCES.usccb,
      };
    }
    const national = cc ? NATIONAL_ENGINES[cc] : undefined;
    if (national) {
      return {
        ...base,
        engine: national.engine,
        levels: ["day", "readings", "paschal"],
        reason: null,
        // The conference's own calendar, named on the page and in the API.
        officialCalendar: national.source,
        paschalSource: national.source,
      };
    }
    return {
      ...base,
      engine: "roman-general",
      levels: ["day", "readings", "paschal"],
      reason: null,
      paschalSource: null,
    };
  }

  const rule = PASCHAL_RULES[church];
  const paschal = rule && appliesTo(rule.countries, cc, unknownRegion);
  const frameRule = FRAME_RULES[church];
  const frame = frameRule && appliesTo(frameRule.countries, cc, unknownRegion);
  const official = OFFICIAL_CALENDARS[church];
  const levels: CalendarLevel[] = [];
  if (frame) levels.push("frame");
  if (paschal) levels.push("paschal");
  // A whole-Church calendar withheld because the Catholic Church there keeps the Orthodox
  // Easter says so, rather than "not yet".
  const withheldForEaster =
    cc !== null &&
    ORTHODOX_EASTER_COUNTRIES.has(cc) &&
    ((rule && rule.countries === null) || (frameRule && frameRule.countries === null));
  return {
    ...base,
    engine: null,
    levels,
    reason: withheldForEaster ? "orthodox-easter-region" : "not-yet",
    officialCalendar:
      official && appliesTo(official.countries, cc, unknownRegion) ? official.source : null,
    paschalSource: paschal ? rule.source : null,
  };
}

export interface PaschalAnswer {
  /** "2026-04-12" */
  date: string;
  paschalion: Paschalion;
  source: CalendarSource | null;
}

/**
 * Pascha (Easter) of a civil year for a resolved calendar, or null when that year is not
 * confirmed by the Church's source (or the calendar has no paschal level).
 */
export function paschaOf(resolution: CalendarResolution, year: number): PaschalAnswer | null {
  if (!resolution.levels.includes("paschal")) return null;
  if (resolution.church === "roman") {
    return {
      date: paschaFor(year, "gregorian").toISOString().slice(0, 10),
      paschalion: "gregorian",
      source: resolution.paschalSource,
    };
  }
  const rule = PASCHAL_RULES[resolution.church as ChurchId];
  if (!rule || year < rule.from || year > rule.to) return null;
  return {
    date: paschaFor(year, rule.paschalion).toISOString().slice(0, 10),
    paschalion: rule.paschalion,
    source: rule.source,
  };
}

export interface FrameAnswer {
  day: FrameDay;
  source: CalendarSource;
}

/**
 * The Byzantine frame of a civil date for a resolved calendar, or null when the Church
 * has no frame level there or its own calendars do not confirm that year.
 */
export function frameOf(resolution: CalendarResolution, date: Date): FrameAnswer | null {
  if (!resolution.levels.includes("frame")) return null;
  const rule = FRAME_RULES[resolution.church as ChurchId];
  const iso = date.toISOString().slice(0, 10);
  if (!rule || iso < rule.from || iso > rule.to) return null;
  const day = rule.day ? rule.day(date) : rule.rules ? byzantineDay(date, rule.rules) : null;
  return day ? { day, source: rule.source(iso) } : null;
}

/** A Byzantine Church's usage rules, as its frame uses them (for tests and tools). */
export function byzantineRulesOf(church: ChurchId): ByzantineRules | null {
  return FRAME_RULES[church]?.rules ?? null;
}
