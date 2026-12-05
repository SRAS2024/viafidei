/**
 * The frame of an Eastern Church's liturgical day, as the API and the calendar page
 * show it, whatever the tradition: where the day stands in the Church's seasons, the
 * commemorations of its movable and fixed cycles, the fasting season, and (Byzantine
 * Sundays, where the Church's calendar gives them) the tone and the Matins Gospel.
 *
 * Each tradition computes it in its own module (byzantine.ts, east-syriac.ts); the
 * calendar registry says which Church and region get which, for which dates.
 */

export type FrameRank = "pascha" | "great-feast" | "feast" | "sunday" | "day";

export interface FrameCommemoration {
  key: string;
  name: string;
  rank: FrameRank;
  cycle: "movable" | "fixed";
  /** A day of obligation in this Church (its own calendar or law says so). */
  obligation?: boolean;
}

export interface FrameDay {
  /** "2026-04-05" */
  date: string;
  /** The Pascha (Easter) whose cycle the day belongs to. */
  pascha: string;
  /** The season's key in its tradition ("great-fast", "denha", ...). */
  season: string;
  seasonLabel: string;
  commemorations: FrameCommemoration[];
  /** The fasting season or day; `voluntary` where the Church keeps it as no obligation. */
  fast: { key: string; name: string; voluntary?: boolean } | null;
  tone: number | null;
  matinsGospel: number | null;
  /** "old": the fixed cycle kept by the Julian calendar (13 days after the civil date). */
  fixedStyle: "new" | "old";
  fixedDate: { month: number; day: number };
}

/** Every season key a frame can carry (the page and the API translate these). */
export const FRAME_SEASON_KEYS = [
  "triodion",
  "great-fast",
  "lazarus-palm",
  "holy-week",
  "bright-week",
  "pentecostarion",
  "after-pentecost",
  "annunciation",
  "nativity",
  "denha",
  "resurrection",
  "apostles",
  "kaitha",
  "elijah-cross-moses",
  "dedication",
  "church",
  "announcement-birth",
  "epiphany",
  "great-lent",
  "passion-week",
  "holy-cross",
] as const;

/** Every fast key a frame can carry. */
export const FRAME_FAST_KEYS = [
  "great-fast",
  "apostles-fast",
  "dormition-fast",
  "nativity-fast",
  "fast-day",
  "three-days-fast",
  "fifteen-days-fast",
  "eight-days-fast",
  "twenty-five-days-fast",
  "great-lent",
  "christmas-fast",
  "fast-of-our-lady",
  "fast-of-the-apostles",
  "friday-abstinence",
] as const;
