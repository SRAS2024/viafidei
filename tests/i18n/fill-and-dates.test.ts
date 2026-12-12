/**
 * The two helpers that put a value into a sentence of the reader's language: its
 * placeholders, and a day as that language writes it.
 */
import { describe, expect, it } from "vitest";

import { dayOfYear, isDayOfYear } from "@/lib/i18n/day-of-year";
import { fill } from "@/lib/i18n/fill";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { dayInWords } from "@/lib/i18n/months";

describe("fill", () => {
  it("puts each value in its place, as often as it has one", () => {
    expect(fill("{a} and {b}, then {a}", { a: "x", b: 2 })).toBe("x and 2, then x");
  });

  it("takes what a reader typed as it is, and leaves a placeholder it has no value for", () => {
    expect(fill("“{name}” has been deleted.", { name: "$& {name} $1" })).toBe(
      "“$& {name} $1” has been deleted.",
    );
    expect(fill("{name}: {other}", { name: "x" })).toBe("x: {other}");
  });
});

describe("dayInWords", () => {
  const day = new Date("2026-12-10T00:00:00Z");

  it("writes a day as each language does, Latin too, which Intl does not know", () => {
    const written = Object.fromEntries(
      SUPPORTED_LOCALES.map((l) => [l, dayInWords(day, l, { timeZone: "UTC" })]),
    );
    expect(written).toEqual({
      en: "December 10, 2026",
      es: "10 de diciembre de 2026",
      fr: "10 décembre 2026",
      it: "10 dicembre 2026",
      de: "10. Dezember 2026",
      pt: "10 de dezembro de 2026",
      pl: "10 grudnia 2026",
      la: "10 Decembris 2026",
      tl: "Disyembre 10, 2026",
      vi: "10 tháng 12, 2026",
      ko: "2026년 12월 10일",
      zh: "2026年12月10日",
    });
  });

  it("says which day a moment is by the zone it is asked for", () => {
    const moment = new Date("2026-03-01T03:30:00Z");
    for (const locale of ["en", "la"]) {
      expect(dayInWords(moment, locale, { timeZone: "UTC" })).toMatch(/\b1\b/);
      expect(dayInWords(moment, locale, { timeZone: "America/New_York" })).toMatch(/\b28\b/);
    }
    expect(dayInWords(moment, "la", { timeZone: "America/New_York" })).toBe("28 Februarii 2026");
  });

  it("can be short", () => {
    expect(dayInWords(day, "en", { style: "medium", timeZone: "UTC" })).toBe("Dec 10, 2026");
  });
});

describe("dayOfYear", () => {
  it("writes a day without its year, and leaves the year's place where each language has it", () => {
    const written = Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, dayOfYear(12, 10, l)]));
    expect(written).toEqual({
      en: { day: "December 10", withYear: "December 10, {year}" },
      es: { day: "10 de diciembre", withYear: "10 de diciembre de {year}" },
      fr: { day: "10 décembre", withYear: "10 décembre {year}" },
      it: { day: "10 dicembre", withYear: "10 dicembre {year}" },
      de: { day: "10. Dezember", withYear: "10. Dezember {year}" },
      pt: { day: "10 de dezembro", withYear: "10 de dezembro de {year}" },
      pl: { day: "10 grudnia", withYear: "10 grudnia {year}" },
      la: { day: "10 Decembris", withYear: "10 Decembris {year}" },
      tl: { day: "Disyembre 10", withYear: "Disyembre 10, {year}" },
      vi: { day: "10 tháng 12", withYear: "10 tháng 12, {year}" },
      ko: { day: "12월 10일", withYear: "{year}년 12월 10일" },
      zh: { day: "12月10日", withYear: "{year}年12月10日" },
    });
  });

  it("knows the days a year can have, the leap day among them", () => {
    expect(isDayOfYear(2, 29)).toBe(true);
    expect(isDayOfYear(12, 31)).toBe(true);
    for (const [month, day] of [
      [2, 30],
      [4, 31],
      [0, 1],
      [13, 1],
      [1, 0],
      [1, 32],
      [1.5, 1],
      [NaN, 1],
      [1, NaN],
    ] as const) {
      expect(isDayOfYear(month, day), `${month}-${day}`).toBe(false);
    }
  });

  it("agrees, with a year in it, with the same day written whole", () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const iso of ["2028-01-01", "2028-02-29", "2028-07-31", "2028-11-02"]) {
        const [year, month, day] = iso.split("-").map(Number) as [number, number, number];
        expect(dayOfYear(month, day, locale).withYear.replace("{year}", String(year))).toBe(
          dayInWords(new Date(`${iso}T00:00:00Z`), locale, { timeZone: "UTC" }),
        );
      }
    }
  });
});
