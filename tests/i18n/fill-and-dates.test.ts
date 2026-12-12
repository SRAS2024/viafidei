/**
 * The two helpers that put a value into a sentence of the reader's language: its
 * placeholders, and a day as that language writes it.
 */
import { describe, expect, it } from "vitest";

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
