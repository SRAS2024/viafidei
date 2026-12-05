/**
 * The frame of a Byzantine liturgical day: where it stands in the paschal (movable)
 * cycle, the great feasts of the fixed cycle that fall on it, the fasting season it is
 * in, and (on Sundays) the tone of the week and the Matins Gospel.
 *
 * It is the frame only. The saints of each day (the Menaion), the readings and each
 * Church's own commemorations are not here; a page that shows a frame says so.
 *
 * The structure is the Byzantine Typikon's, as the Metropolitan Cantor Institute of the
 * Byzantine Catholic Archeparchy of Pittsburgh prints it each year
 * (https://mci.archpitt.org/LiturgicalCalendar.html, every year 2005-2027): the names
 * below are that calendar's. Two things differ by Church and region, and come from the
 * calendar registry, never from here:
 * - the Paschalion (Gregorian or Julian), which places the whole movable cycle;
 * - the style of the fixed cycle: the new style keeps 25 December on 25 December, the
 *   old (Julian) style keeps it on the civil 7 January (from 1900 to 2099).
 *
 * Pure, no imports beyond the calendar folder. Dates are civil dates at UTC midnight.
 */
import { julianToJdn, jdnToDate, paschaFor, type Paschalion } from "./paschalion";

export type FixedStyle = "new" | "old";

export interface ByzantineRules {
  paschalion: Paschalion;
  /** The style of the fixed cycle on a civil date (it may change on a given day). */
  fixedStyle: (date: Date) => FixedStyle;
  /** The usage that names the Sunday before the Publican and the Pharisee for Zacchaeus. */
  zacchaeus: boolean;
  /**
   * Whether the Sunday of Zacchaeus gives way to Theophany and the Sundays before and after
   * it (the Metropolia of Pittsburgh), or is kept beside them (the Hungarian ordo).
   */
  zacchaeusYieldsToTheophany: boolean;
  /**
   * Years (of Pascha) in which the calendar keeps Zacchaeus a week earlier and reads the
   * Canaanite Woman on the Sunday before the Publican (the Romanian calendar of 2025).
   */
  canaaniteBeforePublican?: readonly number[];
  /** Whether the tone of the week is given on Sundays (checked for this usage). */
  tones: boolean;
  /** Whether the Resurrection Gospel at Matins is given on Sundays (checked for this usage). */
  matinsGospels: boolean;
  /** Whether Pentecost is printed in the tone of its week (Tone 7: the Hungarian ordo). */
  pentecostTone: boolean;
  /**
   * Whether Thomas Sunday is printed in Tone 1 (the Metropolia of Pittsburgh) or, as
   * Antipascha, with its Gospel only (the UGCC's calendar).
   */
  thomasSundayTone: boolean;
  /**
   * The great feasts of the Lord that keep the tone of the week when they fall on a Sunday
   * (the Hungarian ordo: the Nativity and the Transfiguration, not the Exaltation; the
   * UGCC: all). The Metropolia of Pittsburgh: none.
   */
  toneOnLordsFeasts: readonly string[];
  /**
   * Whether a great feast on a Sunday keeps the Resurrection Gospel at Matins (the UGCC
   * prints it: the Meeting 2025, Gospel 10; the Exaltation 2025, Gospel 3).
   */
  resurrectionGospelOnFeasts: boolean;
  /**
   * Whether the Sundays after Pentecost are named by their count ("Twenty-seventh Sunday
   * after Pentecost"). A usage that names them by the Gospel read (the Romanian
   * calendar's, with the jumps of the Gospel of Luke) is not counted, so none is given.
   */
  numberSundays: boolean;
  /**
   * The Sundays of the fixed cycle beside which the count after Pentecost is still given.
   * The Metropolia of Pittsburgh gives it only beside the Fathers of the first six
   * Councils; the UGCC beside the Exaltation's, the Forefathers' and the Holy Fathers'.
   * A great feast of the Lord on a Sunday takes the count away unless listed here too.
   */
  numberBeside: readonly string[];
  /**
   * The last Sunday after Pentecost the calendar counts (the UGCC: the 31st; the Sunday of
   * Zacchaeus is the lectionary's 32nd and later ones carry no number), or none.
   */
  lastNumberedSunday?: number;
  /** Whether the count is given beside the Sunday of Zacchaeus (MCI: "Thirty-second ..."). */
  numberZacchaeus: boolean;
  /** Whether a vigil (of Theophany, of the Nativity) on a Sunday is named beside it (UGCC). */
  vigilOnSunday: boolean;
  /** Whether the fasting seasons are given (the calendar names them). */
  fastSeasons: boolean;
  /**
   * Whether the Dormition and Nativity Fasts begin on the Friday when their first day
   * (1 August, 15 November) is a Saturday, as the Romanian calendar prints them (2025:
   * 14 November; 2026: 31 July).
   */
  saturdayFastStartsFriday: boolean;
  /**
   * The single days of fast and abstinence outside the seasons (the Metropolia of
   * Pittsburgh: 14 September and 5 January, on the Friday when the vigil falls at the
   * weekend; 24 December is within the Nativity Fast).
   */
  singleFastDays: boolean;
  /** The fasts the Church keeps voluntarily, not as an obligation. */
  voluntaryFasts: readonly ByzantineFast["key"][];
  /**
   * Whether commemorations a feast displaces are moved as the Metropolia of Pittsburgh's
   * calendar moves them: the First All-Souls' Saturday to the Saturday before (2013), the
   * Great Canon to the Tuesday when the Annunciation falls on the Wednesday or Thursday of
   * the fifth week (2009, 2020). The UGCC kept the Canon on its Thursday in 2026.
   */
  movesDisplaced: boolean;
  /** English names this usage gives differently, by commemoration key. */
  names?: Readonly<Record<string, string>>;
}

export type ByzantineRank = "pascha" | "great-feast" | "feast" | "sunday" | "day";

export interface ByzantineCommemoration {
  key: string;
  name: string;
  rank: ByzantineRank;
  cycle: "movable" | "fixed";
}

export type ByzantineSeason =
  | "triodion"
  | "great-fast"
  | "lazarus-palm"
  | "holy-week"
  | "bright-week"
  | "pentecostarion"
  | "after-pentecost";

export interface ByzantineFast {
  key: "great-fast" | "apostles-fast" | "dormition-fast" | "nativity-fast" | "fast-day";
  name: string;
  /** Kept voluntarily in this Church, not as an obligation. */
  voluntary?: boolean;
}

export interface ByzantineDay {
  /** "2026-04-05" */
  date: string;
  /** The Pascha whose cycle this day belongs to. */
  pascha: string;
  season: ByzantineSeason;
  seasonLabel: string;
  /** Movable commemorations first, then the fixed cycle's; the highest rank first in each. */
  commemorations: ByzantineCommemoration[];
  fast: ByzantineFast | null;
  /** Sundays only: the tone of the week (1-8), where the usage gives it. */
  tone: number | null;
  /** Sundays only: the Resurrection Gospel at Matins (1-11), where the usage gives it. */
  matinsGospel: number | null;
  fixedStyle: FixedStyle;
  /** The fixed-cycle date in that style: "25 December" kept on the civil 7 January. */
  fixedDate: { month: number; day: number };
}

const DAY = 86_400_000;

function utc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / DAY);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The fixed-cycle date a civil date is in the given style. */
export function fixedDateOf(date: Date, style: FixedStyle): { month: number; day: number } {
  if (style === "new") return { month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  // Civil date → JDN → Julian calendar date.
  const jdn = Math.round(date.getTime() / DAY) + 2440588;
  const c = jdn + 32082;
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return { month: m + 3 - 12 * Math.floor(m / 10), day: e - Math.floor((153 * m + 2) / 5) + 1 };
}

/** The civil date of a fixed-cycle date of a year, in the given style. */
export function civilOfFixed(year: number, month: number, day: number, style: FixedStyle): Date {
  return style === "new" ? utc(year, month, day) : jdnToDate(julianToJdn(year, month, day));
}

// ── The movable cycle, by days from Pascha ─────────────────────────────────────

const MOVABLE: Readonly<Record<number, { key: string; name: string; rank: ByzantineRank }>> = {
  [-70]: {
    key: "publican-pharisee",
    name: "Sunday of the Publican and the Pharisee",
    rank: "sunday",
  },
  [-63]: { key: "prodigal-son", name: "Sunday of the Prodigal Son", rank: "sunday" },
  [-57]: {
    key: "all-souls-saturday-1",
    name: "First All-Souls' Saturday (commemoration of the departed)",
    rank: "day",
  },
  [-56]: { key: "meatfare-sunday", name: "Meatfare Sunday", rank: "sunday" },
  [-50]: {
    key: "cheesefare-saturday",
    name: "Cheesefare Saturday (commemoration of all holy ascetics)",
    rank: "day",
  },
  [-49]: { key: "cheesefare-sunday", name: "Cheesefare Sunday", rank: "sunday" },
  [-48]: {
    key: "clean-monday",
    name: "First Day of the Great Fast (Clean Monday)",
    rank: "day",
  },
  [-43]: {
    key: "saint-theodore-saturday",
    name: "Commemoration of the miracle of Saint Theodore",
    rank: "day",
  },
  [-42]: {
    key: "great-fast-1-sunday",
    name: "First Sunday of the Great Fast (Sunday of Orthodoxy)",
    rank: "sunday",
  },
  [-36]: {
    key: "all-souls-saturday-2",
    name: "Second All-Souls' Saturday (commemoration of the departed)",
    rank: "day",
  },
  [-35]: {
    key: "great-fast-2-sunday",
    name: "Second Sunday of the Great Fast (Saint Gregory Palamas)",
    rank: "sunday",
  },
  [-29]: {
    key: "all-souls-saturday-3",
    name: "Third All-Souls' Saturday (commemoration of the departed)",
    rank: "day",
  },
  [-28]: {
    key: "great-fast-3-sunday",
    name: "Third Sunday of the Great Fast (Veneration of the Holy Cross)",
    rank: "sunday",
  },
  [-25]: { key: "mid-lent", name: "Mid-Lent", rank: "day" },
  [-22]: {
    key: "all-souls-saturday-4",
    name: "Fourth All-Souls' Saturday (commemoration of the departed)",
    rank: "day",
  },
  [-21]: {
    key: "great-fast-4-sunday",
    name: "Fourth Sunday of the Great Fast (Saint John Climacus)",
    rank: "sunday",
  },
  [-17]: {
    key: "great-canon",
    name: "Matins of the Great Canon of Repentance of Saint Andrew of Crete",
    rank: "day",
  },
  [-15]: { key: "akathistos-saturday", name: "Akathistos Saturday", rank: "day" },
  [-14]: {
    key: "great-fast-5-sunday",
    name: "Fifth Sunday of the Great Fast (Saint Mary of Egypt)",
    rank: "sunday",
  },
  [-8]: { key: "lazarus-saturday", name: "Lazarus Saturday", rank: "day" },
  [-7]: { key: "palm-sunday", name: "Palm (Flowery) Sunday", rank: "great-feast" },
  [-6]: { key: "great-monday", name: "Holy and Great Monday", rank: "day" },
  [-5]: { key: "great-tuesday", name: "Holy and Great Tuesday", rank: "day" },
  [-4]: { key: "great-wednesday", name: "Holy and Great Wednesday", rank: "day" },
  [-3]: { key: "great-thursday", name: "Holy and Great Thursday", rank: "day" },
  [-2]: { key: "great-friday", name: "Holy and Great Friday", rank: "day" },
  [-1]: { key: "great-saturday", name: "Holy and Great Saturday", rank: "day" },
  [0]: {
    key: "pascha",
    name: "Pascha: The Resurrection of our Lord, God and Savior, Jesus Christ",
    rank: "pascha",
  },
  [1]: { key: "bright-monday", name: "Bright Monday", rank: "day" },
  [2]: { key: "bright-tuesday", name: "Bright Tuesday", rank: "day" },
  [3]: { key: "bright-wednesday", name: "Bright Wednesday", rank: "day" },
  [4]: { key: "bright-thursday", name: "Bright Thursday", rank: "day" },
  [5]: { key: "bright-friday", name: "Bright Friday", rank: "day" },
  [6]: { key: "bright-saturday", name: "Bright Saturday", rank: "day" },
  [7]: { key: "thomas-sunday", name: "Thomas Sunday", rank: "sunday" },
  [14]: {
    key: "myrrh-bearers-sunday",
    name: "Sunday of the Myrrh-bearing Women",
    rank: "sunday",
  },
  [21]: { key: "paralytic-sunday", name: "Sunday of the Paralytic", rank: "sunday" },
  [24]: { key: "mid-pentecost", name: "Mid-Pentecost", rank: "day" },
  [28]: {
    key: "samaritan-woman-sunday",
    name: "Sunday of the Samaritan Woman",
    rank: "sunday",
  },
  [35]: { key: "blind-man-sunday", name: "Sunday of the Man Born Blind", rank: "sunday" },
  [38]: { key: "pascha-leave-taking", name: "Leave-taking of Pascha", rank: "day" },
  [39]: {
    key: "ascension",
    name: "The Ascension of our Lord, God and Savior Jesus Christ",
    rank: "great-feast",
  },
  [42]: {
    key: "nicaea-fathers-sunday",
    name: "Sunday of the Fathers of the First Ecumenical Council (Nicaea)",
    rank: "sunday",
  },
  [48]: {
    key: "all-souls-saturday-5",
    name: "Fifth All-Souls' Saturday (memory of all the faithful departed)",
    rank: "day",
  },
  [49]: { key: "pentecost", name: "Pentecost Sunday", rank: "great-feast" },
  [55]: { key: "pentecost-leave-taking", name: "Leave-taking of Pentecost", rank: "day" },
  [56]: { key: "all-saints-sunday", name: "Sunday of All Saints", rank: "sunday" },
};

const ORDINALS = [
  "",
  "First",
  "Second",
  "Third",
  "Fourth",
  "Fifth",
  "Sixth",
  "Seventh",
  "Eighth",
  "Ninth",
  "Tenth",
  "Eleventh",
  "Twelfth",
  "Thirteenth",
  "Fourteenth",
  "Fifteenth",
  "Sixteenth",
  "Seventeenth",
  "Eighteenth",
  "Nineteenth",
  "Twentieth",
];

/** "Twenty-third", up to the thirty-sevenths a late Pascha can reach. */
export function ordinalWord(n: number): string {
  if (n <= 20) return ORDINALS[n];
  const tens = Math.floor(n / 10);
  const unit = n % 10;
  const tensWord = ["", "", "Twenty", "Thirty", "Forty"][tens];
  if (unit === 0) return `${tensWord.slice(0, -1)}ieth`;
  return `${tensWord}-${ORDINALS[unit].toLowerCase()}`;
}

// ── The fixed cycle (dates in the Church's own style) ──────────────────────────

const FIXED: Readonly<
  Record<string, { key: string; name: string; rank: Exclude<ByzantineRank, "pascha" | "sunday"> }>
> = {
  "1-1": {
    key: "circumcision",
    name: "Circumcision of the Lord; Feast of Saint Basil the Great",
    rank: "feast",
  },
  "1-5": { key: "theophany-vigil", name: "Vigil of Theophany", rank: "day" },
  "1-6": { key: "theophany", name: "Theophany of Our Lord", rank: "great-feast" },
  "1-7": {
    key: "synaxis-forerunner",
    name: "Synaxis of the holy Forerunner, Prophet and Baptist John",
    rank: "day",
  },
  "1-30": {
    key: "three-hierarchs",
    name: "The Three Holy Hierarchs: Basil the Great, Gregory the Theologian and John Chrysostom",
    rank: "feast",
  },
  "2-2": {
    key: "meeting",
    name: "Meeting of Our Lord with Simeon and Anna",
    rank: "great-feast",
  },
  "3-25": {
    key: "annunciation",
    name: "Annunciation of the Theotokos and Ever-Virgin Mary",
    rank: "great-feast",
  },
  "6-24": {
    key: "nativity-forerunner",
    name: "Birth of the Holy Prophet, Forerunner and Baptist John",
    rank: "feast",
  },
  "6-29": {
    key: "peter-and-paul",
    name: "The Holy Apostles Saints Peter and Paul",
    rank: "feast",
  },
  "8-6": { key: "transfiguration", name: "The Transfiguration of the Lord", rank: "great-feast" },
  "8-15": {
    key: "dormition",
    name: "The Dormition of the Mother of God",
    rank: "great-feast",
  },
  "8-29": {
    key: "beheading-forerunner",
    name: "Beheading of Saint John the Baptist",
    rank: "feast",
  },
  "9-1": { key: "church-new-year", name: "Beginning of the Church Year", rank: "day" },
  "9-8": {
    key: "nativity-theotokos",
    name: "Nativity of the Mother of God",
    rank: "great-feast",
  },
  "9-14": {
    key: "exaltation-cross",
    name: "Exaltation of the Holy Cross",
    rank: "great-feast",
  },
  "10-1": { key: "protection", name: "Protection of the Mother of God", rank: "feast" },
  "11-21": {
    key: "entrance-theotokos",
    name: "Entrance of the Mother of God into the Temple",
    rank: "great-feast",
  },
  "12-6": {
    key: "saint-nicholas",
    name: "Holy Father Nicholas, Archbishop of Myra",
    rank: "feast",
  },
  "12-24": { key: "nativity-vigil", name: "Vigil of the Nativity", rank: "day" },
  "12-25": {
    key: "nativity",
    name: "Nativity of our Lord, God and Savior Jesus Christ",
    rank: "great-feast",
  },
  "12-26": { key: "synaxis-theotokos", name: "Synaxis of the Mother of God", rank: "day" },
};

/** The vigils whose Royal Hours move to the Friday when they fall at the weekend. */
const VIGIL_FEASTS: Readonly<Record<string, string>> = {
  "nativity-vigil": "the Nativity",
  "theophany-vigil": "Theophany",
};

/** Commemorations of the movable cycle a fixed great feast falling on them displaces. */
const DISPLACED_BY_GREAT_FEASTS: ReadonlySet<string> = new Set([
  "all-souls-saturday-1",
  "all-souls-saturday-2",
  "all-souls-saturday-3",
  "all-souls-saturday-4",
  "all-souls-saturday-5",
  "akathistos-saturday",
  "saint-theodore-saturday",
]);

/** Great feasts of the Lord, which replace the Sunday's Resurrection tone and Gospel. */
const LORDS_FEASTS: ReadonlySet<string> = new Set([
  "nativity",
  "theophany",
  "transfiguration",
  "exaltation-cross",
]);

/** Sundays the fixed cycle names, by the range of fixed-cycle dates they fall in. */
const FIXED_SUNDAYS: readonly {
  month: number;
  from: number;
  to: number;
  key: string;
  name: string;
}[] = [
  { month: 1, from: 1, to: 5, key: "before-theophany", name: "Sunday before Theophany" },
  { month: 1, from: 7, to: 13, key: "after-theophany", name: "Sunday after Theophany" },
  {
    month: 7,
    from: 13,
    to: 19,
    key: "six-councils-fathers",
    name: "Fathers of the first six Ecumenical Councils",
  },
  {
    month: 9,
    from: 7,
    to: 13,
    key: "before-exaltation",
    name: "Sunday before the Exaltation of the Holy Cross",
  },
  {
    month: 9,
    from: 15,
    to: 21,
    key: "after-exaltation",
    name: "Sunday after the Exaltation of the Holy Cross",
  },
  {
    month: 10,
    from: 11,
    to: 17,
    key: "seventh-council-fathers",
    name: "Sunday of the Fathers of the Seventh Ecumenical Council",
  },
  {
    month: 12,
    from: 11,
    to: 17,
    key: "forefathers",
    name: "Second Sunday before the Nativity (Sunday of the Forefathers)",
  },
  {
    month: 12,
    from: 18,
    to: 24,
    key: "before-nativity",
    name: "Sunday before the Nativity (Sunday of the Ancestors)",
  },
  { month: 12, from: 26, to: 31, key: "after-nativity", name: "Sunday after the Nativity" },
];

const SEASON_LABELS: Readonly<Record<ByzantineSeason, string>> = {
  triodion: "Preparation for the Great Fast",
  "great-fast": "The Great Fast",
  "lazarus-palm": "Lazarus Saturday and Palm Sunday",
  "holy-week": "Holy and Great Week",
  "bright-week": "Bright Week",
  pentecostarion: "The Fifty Days of Pascha",
  "after-pentecost": "After Pentecost",
};

const FAST_NAMES: Readonly<Record<ByzantineFast["key"], string>> = {
  "great-fast": "The Great Fast",
  "apostles-fast": "The Apostles' Fast",
  "dormition-fast": "The Dormition Fast",
  "nativity-fast": "The Nativity Fast",
  "fast-day": "Day of fast and abstinence",
};

/**
 * The Triodion begins with the Sunday of the Publican and the Pharisee (70 days before
 * Pascha) in every usage: the Sunday of Zacchaeus is still a Sunday after Pentecost.
 * Lazarus Saturday and Palm Sunday stand between the Great Fast and Holy Week.
 */
function seasonOf(offset: number): ByzantineSeason {
  if (offset < -48) return offset >= -70 ? "triodion" : "after-pentecost";
  if (offset <= -9) return "great-fast";
  if (offset <= -7) return "lazarus-palm";
  if (offset < 0) return "holy-week";
  if (offset <= 6) return "bright-week";
  if (offset <= 49) return "pentecostarion";
  return "after-pentecost";
}

const RANK_ORDER: Readonly<Record<ByzantineRank, number>> = {
  pascha: 0,
  "great-feast": 1,
  feast: 2,
  sunday: 3,
  day: 4,
};

const byRank = (a: ByzantineCommemoration, b: ByzantineCommemoration) =>
  RANK_ORDER[a.rank] - RANK_ORDER[b.rank];

/** The frame of a civil date under a Church's rules. */
export function byzantineDay(date: Date, rules: ByzantineRules): ByzantineDay {
  const style = rules.fixedStyle(date);
  const fixed = fixedDateOf(date, style);
  const isSunday = date.getUTCDay() === 0;
  const year = date.getUTCFullYear();
  const thisPascha = paschaFor(year, rules.paschalion);
  const lastPascha = paschaFor(year - 1, rules.paschalion);
  // The most recent of a paschal day: this year's once it has come, else last year's.
  const latest = (days: number) => {
    const now = addDays(thisPascha, days);
    return date.getTime() >= now.getTime() ? now : addDays(lastPascha, days);
  };
  const named = (row: { key: string; name: string }) => rules.names?.[row.key] ?? row.name;

  // The cycle a day belongs to runs from the week of Zacchaeus to the next one.
  const pascha = diffDays(date, thisPascha) >= -84 ? thisPascha : lastPascha;
  const offset = diffDays(date, pascha);
  const season = seasonOf(offset);

  const movable: ByzantineCommemoration[] = [];
  const push = (row: { key: string; name: string; rank: ByzantineRank }) =>
    movable.push({ ...row, name: named(row), cycle: "movable" });
  const own = MOVABLE[offset];
  if (own) push(own);

  const fixedRows: ByzantineCommemoration[] = [];
  const pushFixed = (row: { key: string; name: string; rank: ByzantineRank }) =>
    fixedRows.push({ ...row, name: named(row), cycle: "fixed" });
  // The Three Holy Hierarchs are kept the day before when 30 January is the First
  // All-Souls' Saturday (the Metropolia of Pittsburgh's calendars of 2016 and 2027).
  const hierarchsMoved =
    fixed.month === 1 &&
    (fixed.day === 29 || fixed.day === 30) &&
    offset === (fixed.day === 29 ? -58 : -57);
  const listed = hierarchsMoved
    ? fixed.day === 29
      ? FIXED["1-30"]
      : undefined
    : FIXED[`${fixed.month}-${fixed.day}`];
  // A vigil that falls on a Sunday gives way to the Sunday before the feast, unless the
  // usage names it beside the Sunday (the UGCC).
  const isVigil = Boolean(listed && VIGIL_FEASTS[listed.key]);
  const feast = listed && !(isSunday && isVigil && !rules.vigilOnSunday) ? listed : undefined;
  if (feast) pushFixed(feast);
  // The Royal Hours of a vigil that falls on a Saturday or a Sunday are said on the Friday.
  let vigilFriday = false;
  if (date.getUTCDay() === 5) {
    for (const ahead of [1, 2]) {
      const next = fixedDateOf(addDays(date, ahead), rules.fixedStyle(addDays(date, ahead)));
      const vigil = FIXED[`${next.month}-${next.day}`];
      const of = vigil ? VIGIL_FEASTS[vigil.key] : undefined;
      if (of) {
        vigilFriday = true;
        pushFixed({
          key: `${vigil!.key}-royal-hours`,
          name: `Royal Hours of ${of}, moved from the ${ahead === 1 ? "Saturday" : "Sunday"}`,
          rank: "day",
        });
      }
    }
  }
  // The fixed cycle names some Sundays after Pentecost, never one the Triodion or the
  // Fifty Days already name.
  if (isSunday && (season === "after-pentecost" || offset < -70) && offset !== 56) {
    for (const sunday of FIXED_SUNDAYS) {
      if (fixed.month === sunday.month && fixed.day >= sunday.from && fixed.day <= sunday.to) {
        pushFixed({ key: sunday.key, name: sunday.name, rank: "sunday" });
      }
    }
  }

  // Zacchaeus: the Sunday before the Publican (-77), or a week earlier where the calendar
  // reads the Canaanite Woman before the Publican that year.
  const canaaniteYear = rules.canaaniteBeforePublican?.includes(pascha.getUTCFullYear()) ?? false;
  const zacchaeusAt = canaaniteYear ? -84 : -77;
  if (isSunday && canaaniteYear && offset === -77) {
    push({ key: "canaanite-woman-sunday", name: "Sunday of the Canaanite Woman", rank: "sunday" });
  }
  const theophanyDays = new Set(["theophany", "before-theophany", "after-theophany"]);
  if (
    isSunday &&
    rules.zacchaeus &&
    offset === zacchaeusAt &&
    !(rules.zacchaeusYieldsToTheophany && fixedRows.some((r) => theophanyDays.has(r.key)))
  ) {
    push({ key: "zacchaeus-sunday", name: "Sunday of Zacchaeus", rank: "sunday" });
  }

  // The Sundays after Pentecost (the First is All Saints) run to the Triodion. Beside a
  // Sunday of the fixed cycle or a great feast of the Lord the count is left out, unless
  // the usage gives it there.
  const pentecost = latest(49);
  const weeks = diffDays(date, pentecost) / 7;
  const beforeTriodion =
    pentecost.getTime() > thisPascha.getTime() || diffDays(date, thisPascha) < -70;
  const lordsFeast = Boolean(feast && LORDS_FEASTS.has(feast.key));
  const besideFixed = fixedRows.some(
    (r) =>
      (r.rank === "sunday" || (lordsFeast && r.key === feast?.key)) &&
      !rules.numberBeside.includes(r.key),
  );
  const isZacchaeus = movable.some((r) => r.key === "zacchaeus-sunday");
  if (
    rules.numberSundays &&
    isSunday &&
    weeks >= 2 &&
    beforeTriodion &&
    !besideFixed &&
    (rules.numberZacchaeus || !isZacchaeus) &&
    weeks <= (rules.lastNumberedSunday ?? Infinity)
  ) {
    // Printed first: "Thirty-second Sunday after Pentecost; Sunday of Zacchaeus".
    movable.unshift({
      key: `after-pentecost-${weeks}`,
      name: `${ordinalWord(weeks)} Sunday after Pentecost`,
      rank: "sunday",
      cycle: "movable",
    });
  }

  // A great feast of the fixed cycle takes the place of a Saturday of the departed or the
  // Akathistos Saturday that falls on it. Where the usage moves them, the First All-Souls'
  // Saturday goes to the Saturday before (the Metropolia of Pittsburgh, 2013).
  if (feast?.rank === "great-feast") {
    for (let i = movable.length - 1; i >= 0; i -= 1) {
      if (DISPLACED_BY_GREAT_FEASTS.has(movable[i].key)) movable.splice(i, 1);
    }
  }
  if (rules.movesDisplaced && offset === -64) {
    const meatfareSaturday = fixedDateOf(addDays(date, 7), rules.fixedStyle(addDays(date, 7)));
    if (FIXED[`${meatfareSaturday.month}-${meatfareSaturday.day}`]?.rank === "great-feast") {
      push({
        key: "all-souls-saturday-1",
        name: "First All-Souls' Saturday (commemoration of the departed), moved from the Saturday after",
        rank: "day",
      });
    }
  }
  // The Great Canon moves to the Tuesday when the Annunciation falls on the Wednesday or
  // Thursday of the fifth week (the Metropolia of Pittsburgh, 2009 and 2020).
  if (rules.movesDisplaced) {
    const annunciationAt = (off: number) => {
      const d = fixedDateOf(addDays(pascha, off), rules.fixedStyle(addDays(pascha, off)));
      return d.month === 3 && d.day === 25;
    };
    const canonMoved = annunciationAt(-18) || annunciationAt(-17);
    if (canonMoved && offset === -17) {
      const i = movable.findIndex((r) => r.key === "great-canon");
      if (i >= 0) movable.splice(i, 1);
    }
    if (canonMoved && offset === -19) {
      push({
        key: "great-canon",
        name: "Matins of the Great Canon of Repentance of Saint Andrew of Crete, moved because of the Annunciation",
        rank: "day",
      });
    }
  }

  // The tone of the week starts again at Thomas Sunday (Tone 1), and the eleven
  // Resurrection Gospels of Matins at the Sunday of All Saints; the Sundays of the Fifty
  // Days have their own. Pascha and Palm Sunday have neither. A great feast of the Lord on
  // a Sunday takes the tone unless the usage keeps it; a great feast has its own Gospel at
  // Matins unless the usage keeps the Resurrection Gospel.
  let tone: number | null = null;
  let matinsGospel: number | null = null;
  const festal = feast?.rank === "great-feast";
  const keepsTone = !lordsFeast || rules.toneOnLordsFeasts.includes(feast!.key);
  if (
    rules.tones &&
    isSunday &&
    offset !== -7 &&
    offset !== 0 &&
    (offset !== 49 || rules.pentecostTone) &&
    keepsTone
  ) {
    tone =
      offset === 7 && !rules.thomasSundayTone ? null : ((diffDays(date, latest(7)) / 7) % 8) + 1;
  }
  if (
    rules.matinsGospels &&
    isSunday &&
    offset !== -7 &&
    offset !== 0 &&
    offset !== 49 &&
    (!festal || rules.resurrectionGospelOnFeasts) &&
    (!lordsFeast || rules.resurrectionGospelOnFeasts)
  ) {
    matinsGospel = PASCHAL_GOSPELS[offset] ?? ((diffDays(date, latest(56)) / 7) % 11) + 1;
  }

  return {
    date: iso(date),
    pascha: iso(pascha),
    season,
    seasonLabel: SEASON_LABELS[season],
    commemorations: [...movable.sort(byRank), ...fixedRows.sort(byRank)],
    fast: fastOf(date, offset, thisPascha, fixed, style, year, rules, vigilFriday),
    tone,
    matinsGospel,
    fixedStyle: style,
    fixedDate: fixed,
  };
}

/** The Resurrection Gospels of the Sundays of the Fifty Days, which do not follow the cycle. */
const PASCHAL_GOSPELS: Readonly<Record<number, number>> = {
  7: 1,
  14: 3,
  21: 4,
  28: 7,
  35: 8,
  42: 10,
};

function fastOf(
  date: Date,
  offset: number,
  thisPascha: Date,
  fixed: { month: number; day: number },
  style: FixedStyle,
  year: number,
  rules: ByzantineRules,
  vigilFriday: boolean,
): ByzantineFast | null {
  if (!rules.fastSeasons) return null;
  let key = fastKey(date, offset, thisPascha, fixed, style, year, rules);
  // The single days of fast and abstinence: the Exaltation and the vigil of Theophany, on
  // the Friday when the vigil falls on a Saturday or a Sunday.
  if (!key && rules.singleFastDays) {
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
    const vigilOfTheophany = fixed.month === 1 && fixed.day === 5;
    if ((fixed.month === 9 && fixed.day === 14) || (vigilOfTheophany && !weekend)) {
      key = "fast-day";
    } else if (vigilFriday && !(fixed.month === 12)) {
      key = "fast-day";
    }
  }
  if (!key) return null;
  const voluntary = rules.voluntaryFasts.includes(key);
  return {
    key,
    name: rules.names?.[key] ?? FAST_NAMES[key],
    ...(voluntary ? { voluntary: true } : {}),
  };
}

function fastKey(
  date: Date,
  offset: number,
  thisPascha: Date,
  fixed: { month: number; day: number },
  style: FixedStyle,
  year: number,
  rules: ByzantineRules,
): ByzantineFast["key"] | null {
  // From Clean Monday through Holy Week to Great and Holy Saturday ("Fasting during Great
  // and Holy Week continues the pattern of the Great Fast": MCI).
  if (offset >= -48 && offset <= -1) return "great-fast";
  // The Apostles' Fast: the Monday after All Saints to 28 June (in the fixed style); none
  // in a year when that Monday is later.
  const apostlesEnd = civilOfFixed(year, 6, 28, style);
  const apostlesStart = addDays(thisPascha, 57);
  if (date.getTime() >= apostlesStart.getTime() && date.getTime() <= apostlesEnd.getTime()) {
    return "apostles-fast";
  }
  if (fixed.month === 8 && fixed.day <= 14) return "dormition-fast";
  if ((fixed.month === 11 && fixed.day >= 15) || (fixed.month === 12 && fixed.day <= 24)) {
    return "nativity-fast";
  }
  if (rules.saturdayFastStartsFriday && date.getUTCDay() === 5) {
    const tomorrow = fixedDateOf(addDays(date, 1), style);
    if (tomorrow.month === 8 && tomorrow.day === 1) return "dormition-fast";
    if (tomorrow.month === 11 && tomorrow.day === 15) return "nativity-fast";
  }
  return null;
}
