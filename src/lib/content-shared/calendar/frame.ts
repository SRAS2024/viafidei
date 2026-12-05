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
  fast: { key: string; name: string } | null;
  tone: number | null;
  matinsGospel: number | null;
  /** "old": the fixed cycle kept by the Julian calendar (13 days after the civil date). */
  fixedStyle: "new" | "old";
  fixedDate: { month: number; day: number };
}
