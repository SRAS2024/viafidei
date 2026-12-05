import { describe, expect, it } from "vitest";

import { syroMalabarDay } from "@/lib/content-shared/calendar/east-syriac";
import { frameOf, resolveCalendarSpec } from "@/lib/content-shared/calendar/registry";

import book from "./fixtures/syro-malabar-2025-2026.json";

// Golden data: every Sunday of the Syro-Malabar Commission for Liturgy's calendar for
// 2025-2026 (fixture `source`), and the first days of its fasts.

const D = (iso: string) => new Date(`${iso}T00:00:00Z`);
const day = (iso: string) => syroMalabarDay(D(iso));
const names = (iso: string) => day(iso).commemorations.map((c) => c.name);

describe("Syro-Malabar frame against the Commission for Liturgy's calendar 2025-2026", () => {
  it("names every Sunday of the year as the calendar prints it", () => {
    const sundays = book.sundays as [string, string][];
    expect(sundays).toHaveLength(57);
    for (const [iso, title] of sundays) {
      const printed = title
        .replace(" - ", ": ")
        .replace("Sunday of Apostles", "Sunday of the Apostles");
      expect(names(iso), iso).toContain(printed);
    }
  });

  it("keeps the fasts on the calendar's days", () => {
    expect(day("2026-01-25").fast).toBeNull();
    expect(day("2026-01-26").fast?.key).toBe("three-days-fast");
    expect(day("2026-01-28").fast?.key).toBe("three-days-fast");
    expect(day("2026-01-29").fast).toBeNull();
    expect(day("2026-02-15").fast).toBeNull(); // Lent begins at midnight
    expect(day("2026-02-16").fast?.key).toBe("great-fast");
    expect(day("2026-04-04").fast?.key).toBe("great-fast");
    expect(day("2026-04-05").fast).toBeNull();
    expect(day("2026-07-31").fast).toBeNull();
    expect(day("2026-08-01").fast?.key).toBe("fifteen-days-fast");
    expect(day("2026-09-01").fast?.key).toBe("eight-days-fast");
    expect(day("2026-11-30").fast).toBeNull();
    expect(day("2026-12-01").fast?.key).toBe("twenty-five-days-fast");
    // "25 days of fasting from 1st to 25th December".
    expect(day("2026-12-25").fast?.key).toBe("twenty-five-days-fast");
    expect(day("2026-12-26").fast).toBeNull();
    // "Advisable" (note 9), but required on the Vibhoodi Monday and Passion Friday (note 14).
    expect(day("2026-02-16").fast?.voluntary).toBeUndefined();
    expect(day("2026-04-03").fast?.voluntary).toBeUndefined();
    expect(day("2026-02-17").fast?.voluntary).toBe(true);
    expect(day("2026-08-01").fast?.voluntary).toBe(true);
  });

  it("gives the seasons and the feasts of the year", () => {
    expect(day("2025-11-29").season).toBe("dedication");
    expect(day("2025-12-25").commemorations[0].key).toBe("nativity");
    expect(day("2026-01-06")).toMatchObject({ season: "denha" });
    expect(day("2026-01-06").commemorations.map((c) => c.key)).toEqual(["denha"]);
    expect(names("2026-04-02")).toEqual(["Pesaha (Holy Thursday)"]);
    expect(names("2026-05-14")).toEqual(["Ascension of Our Lord"]);
    expect(day("2026-07-03").commemorations[0].key).toBe("dukhrana-st-thomas");
    expect(day("2026-09-14").season).toBe("elijah-cross-moses");
    // A weekday has its season only.
    expect(day("2026-09-08").commemorations).toEqual([]);
    expect(day("2026-09-08").tone).toBeNull();
  });

  it("follows the book's rules into 2026-2027 (Easter 28 March 2027, its table)", () => {
    expect(names("2026-11-29")).toEqual(["First Sunday of Annunciation"]);
    expect(names("2027-01-03")).toEqual(["Second Sunday of Nativity"]);
    // 6 January 2027 is a Wednesday: the next Sunday is the Second of Denha.
    expect(names("2027-01-10")).toEqual(["Second Sunday of Denha"]);
    expect(names("2027-02-07")).toEqual(["First Sunday of the Great Fast"]);
    expect(day("2027-01-18").fast?.key).toBe("three-days-fast");
    expect(day("2027-03-28").commemorations[0].key).toBe("easter");
    expect(names("2027-05-16")).toEqual(["First Sunday of the Apostles: The Feast of Pentecost"]);
    expect(names("2027-11-21")).toEqual([
      "Fourth Sunday of Dedication of the Church",
      "Feast of Christ, the King",
    ]);
  });
});

describe("Syro-Malabar feasts: the Table of Feasts and the days of obligation", () => {
  const ranked = (iso: string) =>
    day(iso).commemorations.map((c) => [c.key, c.rank, c.obligation === true]);

  it("ranks the Feasts of Our Lord above the Important Feasts (Appendix II)", () => {
    expect(ranked("2026-09-14")).toEqual([["exaltation-cross", "great-feast", false]]);
    expect(ranked("2026-04-02")).toContainEqual(["pesaha", "great-feast", false]);
    expect(ranked("2026-01-01")).toContainEqual(["holy-name", "great-feast", false]);
    expect(ranked("2026-02-02")).toContainEqual(["presentation", "great-feast", false]);
    expect(ranked("2026-08-06")).toContainEqual(["transfiguration", "great-feast", false]);
    expect(names("2026-05-31")).toContain("Feast of the Holy Trinity");
    expect(names("2026-06-04")).toEqual(["The Body and Blood of Christ"]);
    expect(names("2026-06-12")).toEqual(["Feast of the Sacred Heart of Jesus"]);
    expect(names("2026-11-22")).toContain("Feast of Christ, the King");
    expect(ranked("2026-08-15")).toEqual([["assumption", "feast", true]]);
  });

  it("marks the days of obligation (note 16)", () => {
    for (const iso of ["2025-12-25", "2026-01-06", "2026-05-14", "2026-06-29", "2026-07-03"]) {
      expect(
        day(iso).commemorations.some((c) => c.obligation),
        iso,
      ).toBe(true);
    }
    expect(day("2026-09-14").commemorations.some((c) => c.obligation)).toBe(false);
  });

  it("keeps an Important Feast that falls on a Sunday on the Saturday before (Appendix I)", () => {
    // 15 August 2027 is a Sunday: the Assumption, a day of obligation, on Saturday 14.
    expect(ranked("2027-08-14")).toEqual([["assumption", "feast", true]]);
    expect(day("2027-08-15").commemorations.map((c) => c.key)).toEqual(["kaitha-7-sunday"]);
    // Feasts of Our Lord stay on the Sunday.
    expect(day("2025-09-14").commemorations.map((c) => c.key)).toContain("exaltation-cross");
  });
});

describe("Syro-Malabar frame in the registry", () => {
  it("is the whole Church's, for the years its calendar and rules give", () => {
    const india = resolveCalendarSpec("syro-malabar", "IN");
    expect(india.levels).toEqual(["frame", "paschal"]);
    expect(frameOf(india, D("2025-11-29"))).toBeNull();
    expect(frameOf(india, D("2027-11-28"))).toBeNull();
    expect(frameOf(india, D("2026-12-25"))?.day.commemorations[0].key).toBe("nativity");
    expect(resolveCalendarSpec("syro-malabar", "US").levels).toContain("frame");
    // Never where the Catholic Church keeps the Orthodox Easter, nor an unknown region.
    expect(resolveCalendarSpec("syro-malabar", "EG")).toMatchObject({
      levels: [],
      reason: "orthodox-easter-region",
    });
    expect(resolveCalendarSpec("syro-malabar", null, { unknownRegion: true }).levels).toEqual([]);
  });
});

describe("Syro-Malabar frame range", () => {
  it("is not widened past the years its books were checked for", () => {
    // Earlier books number Kaitha and the Nativity Sundays differently (see the module).
    const india = resolveCalendarSpec("syro-malabar", "IN");
    expect(frameOf(india, D("2025-11-29"))).toBeNull();
    expect(frameOf(india, D("2027-11-28"))).toBeNull();
  });
});
