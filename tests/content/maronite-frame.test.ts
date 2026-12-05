import { describe, expect, it } from "vitest";

import { maroniteDay } from "@/lib/content-shared/calendar/maronite";
import { frameOf, paschaOf, resolveCalendarSpec } from "@/lib/content-shared/calendar/registry";

import ordo from "./fixtures/maronite-us-2026-2027.json";

// Golden data: every Sunday of the Eparchy of Saint Maron's Ordo 2026-2027 (1 November
// 2026 to 2 January 2028), and its Statutes (2019) for the holy days and fasts.

const D = (iso: string) => new Date(`${iso}T00:00:00Z`);
const day = (iso: string) => maroniteDay(D(iso));
const keys = (iso: string) => day(iso).commemorations.map((c) => c.key);

/** The words that carry a title's meaning, without the saint in brackets. */
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/\[.*?\]|\(.*?\)/g, " ")
    .replace(/[^a-z ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !["sunday", "glorious", "saint", "lord", "mother"].includes(w));

describe("Maronite frame against the Eparchy of Saint Maron's Ordo 2026-2027", () => {
  it("names each of its 62 Sundays with the Ordo's words", () => {
    const sundays = ordo.sundays as [string, string][];
    expect(sundays).toHaveLength(62);
    for (const [iso, title] of sundays) {
      const ours = new Set(
        words(
          day(iso)
            .commemorations.map((c) => c.name)
            .join(" "),
        ),
      );
      const printed = words(title);
      const shared = printed.filter((w) => ours.has(w));
      expect(shared.length, `${iso}: "${title}"`).toBeGreaterThanOrEqual(
        Math.min(2, printed.length),
      );
    }
  });

  it("begins each year with the Sundays of the Church", () => {
    expect(keys("2026-11-01")).toEqual(["consecration", "all-saints"]);
    expect(keys("2026-11-08")).toEqual(["renewal"]);
    expect(keys("2026-11-15")).toEqual(["announcement-zechariah"]);
    // 2027: the Consecration on 7 November, then the Announcement (no Renewal).
    expect(keys("2027-11-07")).toEqual(["consecration"]);
    expect(keys("2027-11-14")).toEqual(["announcement-zechariah"]);
  });

  it("keeps Lent, Passion Week and the Resurrection on the Ordo's days", () => {
    expect(keys("2027-02-07")).toEqual(["cana-sunday"]);
    expect(keys("2027-02-08")).toEqual(["ash-monday"]);
    expect(keys("2027-02-09")).toEqual(["saint-maron"]);
    expect(keys("2027-03-25")).toEqual(["thursday-of-mysteries", "annunciation"]);
    expect(keys("2027-03-27")).toEqual(["great-saturday"]);
    expect(keys("2027-03-28")).toEqual(["resurrection"]);
    expect(keys("2027-05-06")).toEqual(["ascension"]);
    expect(keys("2027-05-16")).toEqual(["pentecost"]);
    expect(keys("2027-09-12")).toEqual(["exaltation-celebration"]);
    expect(keys("2027-09-14")).toEqual(["exaltation-cross"]);
    expect(keys("2027-09-19")).toEqual(["holy-cross-1-sunday"]);
    // Hosanna Sunday closes Great Lent; Pentecost closes the Resurrection (Ordo, p. 3-4).
    expect(day("2027-03-21").season).toBe("great-lent");
    expect(day("2027-03-22").season).toBe("passion-week");
    expect(day("2027-05-16").season).toBe("resurrection");
    expect(day("2027-05-23").commemorations[0].name).toBe(
      "Second Sunday of Pentecost (Sunday of the Most Holy Trinity)",
    );
    expect(day("2027-06-13").commemorations[0].name).toBe("Fifth Sunday of Pentecost");
  });

  it("marks the holy days of obligation (Statute 97)", () => {
    for (const iso of ["2026-11-01", "2026-12-08", "2026-12-25", "2027-01-01", "2027-02-09"]) {
      expect(
        day(iso).commemorations.some((c) => c.obligation),
        iso,
      ).toBe(true);
    }
    expect(day("2027-03-28").commemorations.some((c) => c.obligation)).toBe(false);
  });

  it("keeps the Statutes' fasts, never on a Sunday or a holy day", () => {
    expect(day("2027-02-08").fast?.key).toBe("great-lent");
    expect(day("2027-02-09").fast).toBeNull(); // Saint Maron, a holy day
    expect(day("2027-02-14").fast).toBeNull(); // a Sunday of Lent
    expect(day("2027-03-27").fast?.key).toBe("great-lent");
    expect(day("2027-03-28").fast).toBeNull();
    expect(day("2027-06-17").fast?.key).toBe("fast-of-the-apostles");
    expect(day("2027-06-28").fast?.key).toBe("fast-of-the-apostles");
    expect(day("2027-06-27").fast).toBeNull(); // Sunday
    expect(day("2027-08-07").fast?.key).toBe("fast-of-our-lady");
    expect(day("2027-08-08").fast).toBeNull(); // Sunday
    expect(day("2027-08-09").fast?.key).toBe("fast-of-our-lady");
    expect(day("2027-08-15").fast).toBeNull();
    expect(day("2027-12-16").fast?.key).toBe("christmas-fast");
    expect(day("2027-12-19").fast).toBeNull(); // Sunday
    expect(day("2027-12-25").fast).toBeNull();
    // Encouraged, not obligatory, but on Ash Monday and Great Friday (Statutes 100-104).
    expect(day("2027-02-08").fast?.voluntary).toBeUndefined();
    expect(day("2027-03-26").fast?.voluntary).toBeUndefined();
    expect(day("2027-02-10").fast?.voluntary).toBe(true);
    // Abstinence on every Friday of Lent is obligatory (Statutes 99, 101).
    expect(day("2027-02-12").fast?.voluntary).toBeUndefined();
    // Saint Joseph is not a Statute 97 holy day: a Friday of Lent like the others.
    expect(day("2027-03-19").fast).toMatchObject({ key: "great-lent" });
    expect(day("2027-03-19").fast?.voluntary).toBeUndefined();
    // Every other Friday: abstinence, encouraged (Statute 99), not at Christmastide, in the
    // Fifty Days or on a holy day.
    expect(day("2027-01-15").fast).toMatchObject({ key: "friday-abstinence", voluntary: true });
    expect(day("2027-04-02").fast).toBeNull();
    expect(day("2027-01-01").fast).toBeNull();
    expect(day("2027-12-16").fast?.voluntary).toBe(true);
  });
});

describe("Maronite frame in the registry", () => {
  it("is the Eparchy of Saint Maron's, for the Ordo's dates", () => {
    const us = resolveCalendarSpec("maronite", "US");
    expect(us.levels).toEqual(["frame", "paschal"]);
    expect(frameOf(us, D("2026-10-31"))).toBeNull();
    expect(frameOf(us, D("2028-01-09"))).toBeNull();
    expect(frameOf(us, D("2028-01-06"))?.day.commemorations[0].key).toBe("epiphany");
    expect(frameOf(us, D("2027-03-28"))?.day.commemorations[0].key).toBe("resurrection");
    expect(paschaOf(us, 2026)?.date).toBe("2026-04-05");
    expect(paschaOf(us, 2027)?.date).toBe("2027-03-28");
    expect(resolveCalendarSpec("maronite", "LB").levels).toEqual([]);
  });
});
