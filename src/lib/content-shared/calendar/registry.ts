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
 * - "paschal": the date of Pascha (Easter) by the Church's own Paschalion, for the
 *   years its official source confirms.
 *
 * Pure data, no imports beyond the calendar folder.
 */
import { type ChurchChoice, type ChurchId } from "./churches";
import { paschaFor, type Paschalion } from "./paschalion";

export type CalendarLevel = "day" | "readings" | "paschal";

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
  mciPittsburgh: {
    publisher: "Metropolitan Cantor Institute, Byzantine Catholic Archeparchy of Pittsburgh",
    title: "Liturgical Calendar for the Year of Grace 2026",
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
 * - Ruthenian (Byzantine Catholic Metropolia of Pittsburgh, USA): Pascha 5 April 2026.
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
  ruthenian: {
    paschalion: "gregorian",
    from: 2026,
    to: 2026,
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

/** The official calendar a "not yet in Via Fidei" answer points to, where one is online. */
const OFFICIAL_CALENDARS: Partial<
  Record<ChurchId, { source: CalendarSource; countries: readonly string[] | null }>
> = {
  ruthenian: { source: SOURCES.mciPittsburgh, countries: ["US"] },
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
  const official = OFFICIAL_CALENDARS[church];
  return {
    ...base,
    engine: null,
    levels: paschal ? ["paschal"] : [],
    reason: "not-yet",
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
