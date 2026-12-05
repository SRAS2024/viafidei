/**
 * The frame of a Maronite liturgical day (Antiochene Syriac Maronite Church), as the
 * Eparchy of Saint Maron of Brooklyn (USA) prints it from the calendar of the Patriarchal
 * Liturgical Commission: "Order for the Prayer of the Faithful according to the Rite of
 * the Syriac Maronite Church 2026-2027" (its "Structure of the Liturgical Calendar" gives
 * the names below) and the Eparchy's Statutes (2019), nos. 97-104, for the holy days and
 * the fasts. The registry gives this frame only for the dates that ordo prints (1 November
 * 2026 to 8 January 2028): its year-start Sundays have no general rule stated.
 *
 * - Sundays of the Church: Consecration (the first Sunday of November) and Renewal (the
 *   next, when one comes before the Announcement: 2026, not 2027).
 * - Announcement and the Glorious Birth: the six Sundays before Christmas; Christmas; the
 *   two Sundays after it.
 * - Glorious Epiphany: 6 January; the First Sunday after it; the Commemorations of the
 *   Priests, the Righteous and Just, and the Faithful Departed (the three Sundays before
 *   Lent).
 * - Great Lent: the Sunday of the Entrance into Lent (Cana), Ash Monday, the Second to
 *   Sixth Sundays, Lazarus Saturday, Hosanna Sunday; Passion Week to the Great Saturday
 *   of the Light.
 * - Glorious Resurrection: seven Sundays; the Ascension (40th day); Pentecost.
 * - After Pentecost: the Sundays "of Pentecost" (Pentecost the first) to the Holy Cross.
 * - Holy Cross: the Exaltation (14 September; in 2027 celebrated on Sunday 12
 *   September), then the Sundays after Holy Cross to the Consecration.
 *
 * Pure, no imports beyond the folder.
 */
import type { FrameCommemoration, FrameDay } from "./frame";
import { gregorianEaster } from "./paschalion";

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY);
const diffDays = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / DAY);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const nextSundayOnOrAfter = (d: Date) => addDays(d, (7 - d.getUTCDay()) % 7);

const ORD = [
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

type Season =
  | "church"
  | "announcement-birth"
  | "epiphany"
  | "great-lent"
  | "passion-week"
  | "resurrection"
  | "after-pentecost"
  | "holy-cross";

const SEASON_LABELS: Readonly<Record<Season, string>> = {
  church: "Sundays of the Church",
  "announcement-birth": "Season of Announcement and the Glorious Birth of Our Lord",
  epiphany: "Season of the Glorious Epiphany",
  "great-lent": "Season of Great Lent",
  "passion-week": "Passion Week",
  resurrection: "Season of the Glorious Resurrection",
  "after-pentecost": "Season after Pentecost",
  "holy-cross": "Season of the Holy Cross",
};

const ANNOUNCEMENT = [
  ["announcement-zechariah", "Announcement to Zechariah: First Sunday of Announcement"],
  ["announcement-mary", "Announcement to Mary, Mother of God: Second Sunday of Announcement"],
  ["visitation", "The Visitation of the Virgin to Elizabeth: Third Sunday of Announcement"],
  ["birth-john-baptist", "The Birth of John the Baptist: Fourth Sunday of Announcement"],
  ["revelation-joseph", "The Revelation to Joseph: Fifth Sunday of Announcement"],
  ["genealogy", "The Genealogy of Jesus: Sixth Sunday of Announcement"],
] as const;

const LENT_SUNDAYS: Readonly<Record<number, [string, string]>> = {
  [-49]: ["cana-sunday", "Sunday of the Entrance into Lent: The Miracle at Cana of Galilee"],
  [-42]: ["leper-sunday", "The Healing of the Leper: Second Sunday of Lent"],
  [-35]: [
    "hemorrhaging-woman-sunday",
    "The Healing of the Hemorrhaging Woman: Third Sunday of Lent",
  ],
  [-28]: ["prodigal-son-sunday", "The Parable of the Prodigal Son: Fourth Sunday of Lent"],
  [-21]: ["paralytic-sunday", "The Healing of the Paralytic: Fifth Sunday of Lent"],
  [-14]: ["blind-man-sunday", "The Healing of the Blind Man: Sixth Sunday of Lent"],
};

const MOVABLE_DAYS: Readonly<Record<number, [string, string, FrameCommemoration["rank"]]>> = {
  [-48]: ["ash-monday", "Ash Monday", "day"],
  [-8]: ["lazarus-saturday", "Lazarus Saturday", "day"],
  [-7]: ["hosanna-sunday", "Hosanna Sunday", "great-feast"],
  [-6]: ["passion-monday", "Monday of Passion Week", "day"],
  [-5]: ["passion-tuesday", "Tuesday of Passion Week", "day"],
  [-4]: ["passion-wednesday", "Wednesday of Passion Week", "day"],
  [-3]: ["thursday-of-mysteries", "Thursday of the Mysteries", "day"],
  [-2]: ["great-friday", "Great Friday of the Crucifixion", "day"],
  [-1]: ["great-saturday", "Great Saturday of the Light", "day"],
  [0]: ["resurrection", "The Glorious Resurrection", "pascha"],
  [7]: ["new-sunday", "New Sunday: Second Sunday of the Resurrection", "sunday"],
  [35]: ["our-lady-of-lebanon", "Sixth Sunday of the Resurrection: Our Lady of Lebanon", "sunday"],
  [39]: ["ascension", "Ascension of Our Lord", "great-feast"],
  [49]: ["pentecost", "Pentecost Sunday", "great-feast"],
};

const FIXED: Readonly<Record<string, [string, string, FrameCommemoration["rank"]]>> = {
  "1-1": ["circumcision", "Circumcision of Our Lord", "feast"],
  "1-6": ["epiphany", "The Glorious Epiphany of the Lord", "great-feast"],
  "2-2": ["presentation", "Presentation of Christ in the Temple", "feast"],
  "2-9": ["saint-maron", "Saint Maron, Father of the Maronite Church", "great-feast"],
  "3-25": ["annunciation", "The Annunciation to Mary, Mother of God", "feast"],
  "6-29": ["peter-and-paul", "Saints Peter and Paul", "feast"],
  "8-6": ["transfiguration", "The Transfiguration of Our Lord", "feast"],
  "8-15": ["assumption", "The Assumption of Mary, Mother of God", "great-feast"],
  "9-14": ["exaltation-cross", "Exaltation of the Holy Cross", "great-feast"],
  "11-1": ["all-saints", "All Saints", "feast"],
  "12-8": ["immaculate-conception", "The Immaculate Conception", "feast"],
  "12-25": ["birth-of-our-lord", "The Glorious Birth of Our Lord", "great-feast"],
};

/** The Eparchy's holy days of obligation (Statute 97), by commemoration key. */
export const MARONITE_US_HOLY_DAYS: ReadonlySet<string> = new Set([
  "birth-of-our-lord",
  "circumcision",
  "epiphany",
  "saint-maron",
  "ascension",
  "assumption",
  "all-saints",
  "immaculate-conception",
]);

/** The Sunday of the Consecration: the first Sunday of November. */
const consecration = (year: number) => nextSundayOnOrAfter(utc(year, 11, 1));

/** The First Sunday of Announcement: six Sundays before Christmas. */
function announcementStart(year: number): Date {
  const christmas = utc(year, 12, 25);
  const dow = christmas.getUTCDay();
  return addDays(christmas, -(dow === 0 ? 7 : dow) - 35);
}

export function maroniteDay(date: Date): FrameDay {
  const y = date.getUTCFullYear();
  const isSunday = date.getUTCDay() === 0;
  // The liturgical year begins with the Consecration of the Church.
  const yearStart = date.getTime() >= consecration(y).getTime() ? y : y - 1;
  const christmas = utc(yearStart, 12, 25);
  const announce = announcementStart(yearStart);
  const easter = gregorianEaster(yearStart + 1);
  const jan6 = utc(yearStart + 1, 1, 6);
  const fromEaster = diffDays(date, easter);
  const sep14 = utc(yearStart + 1, 9, 14);
  const crossFirstSunday = addDays(sep14, 7 - sep14.getUTCDay());
  // In 2027 the Exaltation, a Tuesday, was celebrated on the Sunday before it.
  const crossCelebration = addDays(sep14, -sep14.getUTCDay());

  const rows: FrameCommemoration[] = [];
  const add = (
    key: string,
    name: string,
    rank: FrameCommemoration["rank"],
    cycle: "movable" | "fixed" = "movable",
  ) => rows.push({ key, name, rank, cycle });

  let season: Season;
  if (date.getTime() < announce.getTime()) {
    season = "church";
    if (isSunday) {
      const weeks = diffDays(date, consecration(yearStart)) / 7;
      if (weeks === 0) add("consecration", "Consecration of the Church", "sunday");
      else if (weeks === 1) add("renewal", "Renewal of the Church", "sunday");
    }
  } else if (date.getTime() < jan6.getTime()) {
    season = "announcement-birth";
    if (isSunday && date.getTime() < christmas.getTime()) {
      const [key, name] = ANNOUNCEMENT[diffDays(date, announce) / 7];
      add(key, name, "sunday");
    } else if (isSunday) {
      const n = Math.floor(diffDays(date, christmas) / 7) + 1;
      if (n === 1) {
        add(
          "birth-1-sunday",
          "First Sunday after the Glorious Birth of Our Lord: The Word Incarnate",
          "sunday",
        );
      } else if (n === 2) {
        add(
          "birth-2-sunday",
          "Second Sunday after the Glorious Birth of Our Lord: The Finding in the Temple",
          "sunday",
        );
      }
    }
  } else if (fromEaster < -49) {
    season = "epiphany";
    if (isSunday) {
      const toLent = (fromEaster + 49) / 7; // -1, -2, -3: the Commemorations
      if (toLent === -1)
        add("faithful-departed", "Commemoration of the Faithful Departed", "sunday");
      else if (toLent === -2)
        add("righteous-and-just", "Commemoration of the Righteous & Just", "sunday");
      else if (toLent === -3) add("priests", "Commemoration of the Priests", "sunday");
      else {
        const n = Math.floor(diffDays(date, jan6) / 7) + 1;
        add(`after-epiphany-${n}`, `${ORD[n]} Sunday after Epiphany`, "sunday");
      }
    }
  } else if (fromEaster <= -7) {
    // Hosanna Sunday closes Great Lent; Passion Week opens on its Monday (Ordo, p. 3-4).
    season = "great-lent";
  } else if (fromEaster < 0) {
    season = "passion-week";
  } else if (fromEaster <= 49) {
    // Pentecost Sunday closes the Season of the Glorious Resurrection (Ordo, p. 4).
    season = "resurrection";
  } else if (date.getTime() < crossCelebration.getTime()) {
    season = "after-pentecost";
    if (isSunday && fromEaster > 49) {
      const n = (fromEaster - 49) / 7 + 1;
      add(
        `pentecost-${n}-sunday`,
        n === 2
          ? "Second Sunday of Pentecost (Sunday of the Most Holy Trinity)"
          : `${ORD[n]} Sunday of Pentecost`,
        "sunday",
      );
    }
  } else {
    season = "holy-cross";
    if (isSunday && date.getTime() === crossCelebration.getTime()) {
      add(
        "exaltation-celebration",
        "Celebration of the Exaltation of the Holy Cross",
        "great-feast",
      );
    } else if (isSunday && date.getTime() >= crossFirstSunday.getTime()) {
      const n = diffDays(date, crossFirstSunday) / 7 + 1;
      add(`holy-cross-${n}-sunday`, `${ORD[n]} Sunday after Holy Cross`, "sunday");
    }
  }

  const lent = LENT_SUNDAYS[fromEaster];
  if (lent) add(lent[0], lent[1], "sunday");
  const movable = MOVABLE_DAYS[fromEaster];
  if (movable) add(movable[0], movable[1], movable[2]);
  if (isSunday && fromEaster > 7 && fromEaster < 49 && !movable) {
    const n = fromEaster / 7 + 1;
    add(`resurrection-${n}-sunday`, `${ORD[n]} Sunday of the Resurrection`, "sunday");
  }
  const fixed = FIXED[`${date.getUTCMonth() + 1}-${date.getUTCDate()}`];
  if (fixed) add(fixed[0], fixed[1], fixed[2], "fixed");
  // The Eparchy's holy days of obligation (Statute 97).
  for (const row of rows) if (MARONITE_US_HOLY_DAYS.has(row.key)) row.obligation = true;

  return {
    date: iso(date),
    pascha: iso(easter),
    season,
    seasonLabel: SEASON_LABELS[season],
    commemorations: rows,
    fast: fastOf(
      date,
      fromEaster,
      rows.some((r) => MARONITE_US_HOLY_DAYS.has(r.key)),
    ),
    tone: null,
    matinsGospel: null,
    fixedStyle: "new",
    fixedDate: { month: date.getUTCMonth() + 1, day: date.getUTCDate() },
  };
}

/**
 * The Eparchy's fasts (Statutes 100-104): each day of them a day of fasting and abstinence,
 * except Sundays (and, in Lent and the Fast of the Apostles, holy days); encouraged, not
 * obligatory, but for the fast of Ash Monday and Great Friday and abstinence on Ash Monday
 * and the Fridays of Lent.
 */
function fastOf(date: Date, fromEaster: number, holyDay: boolean): FrameDay["fast"] {
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  if (date.getUTCDay() === 0) return null;
  if (fromEaster >= -48 && fromEaster <= -1 && !holyDay) {
    // Obligatory: the fast of Ash Monday and Great Friday (Statute 100) and abstinence on
    // Ash Monday and every Friday of Lent (Statutes 99, 101).
    const required = fromEaster === -48 || date.getUTCDay() === 5;
    return {
      key: "great-lent",
      name: "Great Lent and Passion Week",
      ...(required ? {} : { voluntary: true }),
    };
  }
  if (m === 12 && d >= 16 && d <= 24) {
    return { key: "christmas-fast", name: "The Christmas Fast", voluntary: true };
  }
  if (m === 8 && d >= 7 && d <= 14) {
    return { key: "fast-of-our-lady", name: "The Fast of Our Lady", voluntary: true };
  }
  if (m === 6 && d >= 17 && d <= 28 && !holyDay) {
    return { key: "fast-of-the-apostles", name: "The Fast of the Apostles", voluntary: true };
  }
  // Every other Friday: abstinence from meat and dairy, encouraged, not obligatory, but
  // not on a holy day, from Christmas to the Epiphany, or from the Resurrection to
  // Pentecost (Statute 99).
  const christmasToEpiphany = (m === 12 && d >= 25) || (m === 1 && d <= 6);
  const paschal = fromEaster > 0 && fromEaster <= 49;
  if (date.getUTCDay() === 5 && !holyDay && !christmasToEpiphany && !paschal) {
    return { key: "friday-abstinence", name: "Friday of abstinence", voluntary: true };
  }
  return null;
}
