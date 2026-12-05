/**
 * The frame of a Syro-Malabar liturgical day (East Syriac tradition), from the rules the
 * Commission for Liturgy of the Syro-Malabar Major Archiepiscopal Curia prints in its
 * "Syro-Malabar Liturgical Calendar (Second Set) 2025-2026" (based on the Synod's
 * decisions of January 2021 and June 2023):
 *
 * - Annunciation (Suvara): the four Sundays before Christmas, which begin the year.
 * - Nativity (Yalda): from Christmas to Denha.
 * - Denha (Epiphany), 6 January: on a Sunday, that Sunday is its First Sunday; from Sunday
 *   to Thursday, the days from 6 January are its first week (the next Sunday is the
 *   Second); on a Friday, the following Sunday is the First Sunday. (Saturday is not
 *   stated: the registry gives no year in which it happens.)
 * - Great Fast (Sauma Ramba): the seven weeks before Easter; the Seventh Sunday is Palm
 *   Sunday. Lent begins at midnight after its First Sunday.
 * - Resurrection (Qyamtha): seven weeks from Easter. The Ascension is the Thursday after
 *   the Sixth Sunday of Easter.
 * - Apostles (Šleehe): seven weeks from Pentecost, its First Sunday.
 * - Kaitha: seven weeks ("Ordinarily": the registry gives only years the book confirms).
 *   Earlier books show the exceptions this module does not model: 2024-2025 (Easter 20
 *   April) gave Kaitha six Sundays, and 2023-2024 and 2024-2025 call a lone Sunday between
 *   Christmas and Denha the "Second Sunday of Nativity". Widening the registry's dates
 *   needs those years' books first (tests/content/east-syriac-frame.test.ts guards it).
 * - Elijah-Cross-Moses: from then to the Dedication.
 * - Dedication of the Church (Qudaš Edtha): the last four weeks of the year.
 *
 * Fasts: Three Days (the Rogation of the Ninevites, Monday to Wednesday three weeks
 * before the Great Fast: 26-28 January 2026), the Great Fast, Fifteen Days (from 1
 * August), Eight Days (from 1 September) and Twenty-five Days (from 1 December).
 *
 * Weekdays are given their season only: the book names them by sub-seasons (Elijah,
 * Cross, Moses) whose limits it does not state. Pure, no imports beyond the folder.
 */
import type { FrameCommemoration, FrameDay } from "./frame";
import { gregorianEaster } from "./paschalion";

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY);
const diffDays = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / DAY);
const iso = (d: Date) => d.toISOString().slice(0, 10);

const ORDINALS = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"];
const ordinal = (n: number) => ORDINALS[n] ?? `${n}th`;
// Elijah-Cross-Moses runs past seven Sundays.
const LONG_ORDINALS = [...ORDINALS, "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"];

type Season =
  | "annunciation"
  | "nativity"
  | "denha"
  | "great-fast"
  | "resurrection"
  | "apostles"
  | "kaitha"
  | "elijah-cross-moses"
  | "dedication";

const SEASON_LABELS: Readonly<Record<Season, string>> = {
  annunciation: "Annunciation (Suvara)",
  nativity: "Nativity (Yalda)",
  denha: "Denha (Epiphany)",
  "great-fast": "The Great Fast (Sauma Ramba)",
  resurrection: "Resurrection (Qyamtha)",
  apostles: "Apostles (Šleehe)",
  kaitha: "Kaitha (Summer)",
  "elijah-cross-moses": "Elijah-Cross-Moses",
  dedication: "Dedication of the Church (Qudaš Edtha)",
};

/** Sunday names, as the calendar prints them ("Fifth Sunday of Apostles" aside). */
const SUNDAY_OF: Readonly<Record<Season, string>> = {
  annunciation: "Annunciation",
  nativity: "Nativity",
  denha: "Denha",
  "great-fast": "the Great Fast",
  resurrection: "Resurrection",
  apostles: "the Apostles",
  kaitha: "Kaitha",
  "elijah-cross-moses": "Elijah-Cross-Moses",
  dedication: "Dedication of the Church",
};

/** The First Sunday of Annunciation of the year that holds Christmas of `year`. */
function yearStart(year: number): Date {
  const christmas = utc(year, 12, 25);
  const dow = christmas.getUTCDay();
  const lastSundayBefore = addDays(christmas, dow === 0 ? -7 : -dow);
  return addDays(lastSundayBefore, -21);
}

/** The first Sunday that belongs to Denha's numbering, and its number. */
function denhaFirst(jan6: Date): { sunday: Date; number: number } {
  const dow = jan6.getUTCDay();
  if (dow === 0) return { sunday: jan6, number: 1 };
  if (dow <= 4) return { sunday: addDays(jan6, 7 - dow), number: 2 };
  return { sunday: addDays(jan6, 7 - dow), number: 1 };
}

/**
 * The fixed feasts: the Feasts of Our Lord (Maranaya) of the book's Table of Feasts
 * (Appendix II) as great feasts, and the Important Feasts that are days of obligation.
 */
const FIXED: Readonly<Record<string, Omit<FrameCommemoration, "cycle">>> = {
  "12-25": {
    key: "nativity",
    name: "Christmas: The Nativity of Our Lord",
    rank: "great-feast",
  },
  "1-1": { key: "holy-name", name: "Holy Name of Our Lord", rank: "great-feast" },
  "1-6": { key: "denha", name: "The Feast of Denha (Epiphany)", rank: "great-feast" },
  "2-2": {
    key: "presentation",
    name: "The Presentation of Our Lord in the Temple",
    rank: "great-feast",
  },
  "6-29": { key: "peter-and-paul", name: "Saint Peter and Saint Paul, Apostles", rank: "feast" },
  "7-3": {
    key: "dukhrana-st-thomas",
    name: "Dukhrana of Saint Thomas, the Apostle",
    rank: "feast",
  },
  "8-6": { key: "transfiguration", name: "Transfiguration of Our Lord", rank: "great-feast" },
  "8-15": {
    key: "assumption",
    name: "Assumption of the Blessed Virgin Mary",
    rank: "feast",
  },
  "9-14": { key: "exaltation-cross", name: "The Exaltation of the Cross", rank: "great-feast" },
};

/**
 * The Important Feasts kept on the Saturday before when they fall on a Sunday: "feasts of
 * the saints are not celebrated on Sundays, which is the day of Our Lord" (Appendix I; Peter
 * and Paul on Saturday 28 June 2025, the Visitation on Saturday 30 May 2026).
 */
const OFF_SUNDAY: ReadonlySet<string> = new Set([
  "peter-and-paul",
  "dukhrana-st-thomas",
  "assumption",
]);

/** The days of obligation (the calendar's note 16), by commemoration key. */
export const SYRO_MALABAR_DAYS_OF_OBLIGATION: ReadonlySet<string> = new Set([
  "nativity",
  "denha",
  "peter-and-paul",
  "dukhrana-st-thomas",
  "ascension",
  "assumption",
]);

export function syroMalabarDay(date: Date): FrameDay {
  const year = date.getUTCFullYear();
  // The liturgical year: from the First Sunday of Annunciation.
  let start = yearStart(year);
  if (date.getTime() < start.getTime()) start = yearStart(year - 1);
  const christmas = utc(start.getUTCFullYear(), 12, 25);
  const nextYear = start.getUTCFullYear() + 1;
  const easter = gregorianEaster(nextYear);
  const jan6 = utc(nextYear, 1, 6);
  const fastFirstSunday = addDays(easter, -49);
  const dedication = addDays(yearStart(nextYear), -28);
  const isSunday = date.getUTCDay() === 0;
  const fromEaster = diffDays(date, easter);

  let season: Season;
  let sundayNumber: number | null = null;
  const weekOf = (first: Date, firstNumber = 1) =>
    Math.floor(diffDays(date, first) / 7) + firstNumber;
  if (date.getTime() < christmas.getTime()) {
    season = "annunciation";
    sundayNumber = weekOf(start);
  } else if (date.getTime() < jan6.getTime()) {
    season = "nativity";
    const firstSunday = addDays(christmas, 7 - christmas.getUTCDay());
    sundayNumber = weekOf(firstSunday);
  } else if (date.getTime() < fastFirstSunday.getTime()) {
    season = "denha";
    const { sunday, number } = denhaFirst(jan6);
    sundayNumber = date.getTime() >= sunday.getTime() ? weekOf(sunday, number) : null;
  } else if (fromEaster < 0) {
    season = "great-fast";
    sundayNumber = weekOf(fastFirstSunday);
  } else if (fromEaster < 49) {
    season = "resurrection";
    sundayNumber = weekOf(easter);
  } else if (fromEaster < 98) {
    season = "apostles";
    sundayNumber = weekOf(addDays(easter, 49));
  } else if (fromEaster < 147) {
    season = "kaitha";
    sundayNumber = weekOf(addDays(easter, 98));
  } else if (date.getTime() < dedication.getTime()) {
    season = "elijah-cross-moses";
    sundayNumber = weekOf(addDays(easter, 147));
  } else {
    season = "dedication";
    sundayNumber = weekOf(dedication);
  }

  const movable: FrameCommemoration[] = [];
  const add = (key: string, name: string, rank: FrameCommemoration["rank"]) =>
    movable.push({ key, name, rank, cycle: "movable" });
  if (fromEaster === 0) add("easter", "Easter Sunday (Resurrection of Our Lord)", "pascha");
  else if (fromEaster === -7) {
    add("palm-sunday", "Seventh Sunday of the Great Fast (Palm Sunday)", "great-feast");
  } else if (fromEaster === 49) {
    add("pentecost", "First Sunday of the Apostles: The Feast of Pentecost", "great-feast");
  } else if (isSunday && sundayNumber !== null && sundayNumber >= 1) {
    const words = season === "elijah-cross-moses" ? LONG_ORDINALS : ORDINALS;
    add(
      `${season}-${sundayNumber}-sunday`,
      `${words[sundayNumber] ?? ordinal(sundayNumber)} Sunday of ${SUNDAY_OF[season]}`,
      "sunday",
    );
  }
  if (fromEaster === -3) add("pesaha", "Pesaha (Holy Thursday)", "great-feast");
  if (fromEaster === -2) add("passion-friday", "Passion Friday", "great-feast");
  if (fromEaster === -1) add("great-saturday", "Great Saturday", "day");
  if (fromEaster === 39) add("ascension", "Ascension of Our Lord", "great-feast");
  // The other movable Feasts of Our Lord of the Table of Feasts.
  if (fromEaster === 56) add("holy-trinity", "Feast of the Holy Trinity", "great-feast");
  if (fromEaster === 60) add("body-and-blood", "The Body and Blood of Christ", "great-feast");
  if (fromEaster === 68) add("sacred-heart", "Feast of the Sacred Heart of Jesus", "great-feast");
  if (season === "dedication" && isSunday && sundayNumber === 4) {
    add("christ-the-king", "Feast of Christ, the King", "great-feast");
  }

  const fixed: FrameCommemoration[] = [];
  const fixedRow = FIXED[`${date.getUTCMonth() + 1}-${date.getUTCDate()}`];
  if (fixedRow && !(isSunday && OFF_SUNDAY.has(fixedRow.key))) {
    fixed.push({ ...fixedRow, cycle: "fixed" });
  }
  // An Important Feast that falls on the Sunday is kept on this Saturday.
  if (date.getUTCDay() === 6) {
    const tomorrow = addDays(date, 1);
    const moved = FIXED[`${tomorrow.getUTCMonth() + 1}-${tomorrow.getUTCDate()}`];
    if (moved && OFF_SUNDAY.has(moved.key)) fixed.push({ ...moved, cycle: "fixed" });
  }
  // Days of obligation (note 16), on the day they are kept.
  for (const row of [...movable, ...fixed]) {
    if (SYRO_MALABAR_DAYS_OF_OBLIGATION.has(row.key)) row.obligation = true;
  }

  return {
    date: iso(date),
    pascha: iso(easter),
    season,
    seasonLabel: SEASON_LABELS[season],
    commemorations: [...movable, ...fixed],
    fast: fastOf(date, fromEaster),
    tone: null,
    matinsGospel: null,
    fixedStyle: "new",
    fixedDate: { month: date.getUTCMonth() + 1, day: date.getUTCDate() },
  };
}

/**
 * The fasts, "advisable" (note 9) but for the Vibhoodi Monday and Passion Friday, when
 * "fasting and abstinence from meat should be observed" (note 14).
 */
function fastOf(date: Date, fromEaster: number): FrameDay["fast"] {
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const fast = (key: string, name: string, required = false): FrameDay["fast"] => ({
    key,
    name,
    ...(required ? {} : { voluntary: true }),
  });
  if (fromEaster >= -69 && fromEaster <= -67) {
    return fast("three-days-fast", "Three Days Fast (Rogation of the Ninevites)");
  }
  if (fromEaster >= -48 && fromEaster <= -1) {
    return fast(
      "great-fast",
      "The Great Fast (Fifty Days Fast)",
      fromEaster === -48 || fromEaster === -2,
    );
  }
  if (m === 8 && d <= 14)
    return fast("fifteen-days-fast", "Fifteen Days Fast (until the Assumption)");
  if (m === 9 && d <= 7) {
    return fast("eight-days-fast", "Eight Days Fast (until the Nativity of Mary)");
  }
  // "25 days of fasting from 1st to 25th December" (the book's introduction).
  if (m === 12 && d <= 25) {
    return fast("twenty-five-days-fast", "Twenty-five Days Fast (until Christmas)");
  }
  return null;
}
