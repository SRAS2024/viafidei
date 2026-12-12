/**
 * The helpers that put a value into a sentence of the reader's language: its placeholders,
 * the Italian article before a number, and a day as that language writes it.
 */
import { describe, expect, it } from "vitest";

import { dayOfYear, isDayOfYear } from "@/lib/i18n/day-of-year";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { fill } from "@/lib/i18n/fill";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { dayInWords, weekdayAndDay } from "@/lib/i18n/months";
import { createTranslator } from "@/lib/i18n/translator";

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

describe("the Italian article before a number", () => {
  const t = createTranslator("it");
  const completedOn = (day: string) =>
    fill(
      DICTIONARIES.it["profile.goals.completedOn"]!,
      { date: dayInWords(new Date(`${day}T00:00:00Z`), "it", { timeZone: "UTC" }) },
      "it",
    );

  it("loses its vowel before otto, undici, ottanta… and ottocento…", () => {
    expect(completedOn("2026-12-08")).toBe("Raggiunto l’8 dicembre 2026");
    expect(completedOn("2026-12-11")).toBe("Raggiunto l’11 dicembre 2026");
    expect(t("label.saint.popeFromTo", { start: 858, end: 867 })).toBe("Papa dall’858 all’867");
    expect(t("label.saint.popeFromTo", { start: 795, end: 816 })).toBe("Papa dal 795 all’816");
    expect(t("label.saint.popeFromTo", { start: 88, end: 99 })).toBe("Papa dall’88 al 99");
    expect(t("history.era.spokenRange", { from: 800, to: 1054 })).toBe("dall’800 al 1054");
    expect(t("history.era.spokenToToday", { from: 867 })).toBe("dall’867 a oggi");
    expect(t("history.status.at", { year: 800, title: "X", sentence: "Y." })).toBe(
      "Nell’800: X. Y.",
    );
    expect(t("agreement.version", { version: "2", date: "8 dicembre 2026" })).toBe(
      "Versione 2. In vigore dall’8 dicembre 2026.",
    );
    expect(fill("sul {n}, del {n}, il {n}. Il {n}", { n: "8.000" }, "it")).toBe(
      "sull’8.000, dell’8.000, l’8.000. L’8.000",
    );
  });

  it("changes with the number in the plural and in the feminine too", () => {
    const shown = (count: number | string) => t("history.status.all", { count });
    expect(shown(8)).toBe("Tutti gli 8 eventi mostrati");
    expect(shown(11)).toBe("Tutti gli 11 eventi mostrati");
    expect(shown(84)).toBe("Tutti gli 84 eventi mostrati");
    expect(shown("8.015")).toBe("Tutti gli 8.015 eventi mostrati");
    expect(shown(18)).toBe("Tutti i 18 eventi mostrati");
    expect(shown("1.528")).toBe("Tutti i 1.528 eventi mostrati");
    const all = "I {n}, ai {n}, dei {n}, dai {n}, nei {n}, sui {n}; la {n}, Alla {n}, della {n}";
    expect(fill(all, { n: 80 }, "it")).toBe(
      "Gli 80, agli 80, degli 80, dagli 80, negli 80, sugli 80; l’80, All’80, dell’80",
    );
    expect(fill(all, { n: 13 }, "it")).toBe(
      "I 13, ai 13, dei 13, dai 13, nei 13, sui 13; la 13, Alla 13, della 13",
    );
    // The same letters in another language are not an article.
    expect(fill("i {n}, la {n}", { n: 8 }, "pl")).toBe("i 8, la 8");
  });

  it("stays whole before every other number, and before a name", () => {
    for (const [day, written] of [
      ["2026-12-01", "Raggiunto il 1º dicembre 2026"],
      ["2026-12-10", "Raggiunto il 10 dicembre 2026"],
      ["2026-12-18", "Raggiunto il 18 dicembre 2026"],
      ["2026-12-28", "Raggiunto il 28 dicembre 2026"],
    ] as const) {
      expect(completedOn(day)).toBe(written);
    }
    for (const n of ["1", "108", "180", "1108", "1118", "1858", "18.000", "110", "790", "900"]) {
      expect(fill("dal {n}", { n }, "it"), n).toBe(`dal ${n}`);
    }
    expect(fill("il {name}", { name: "Anna 8" }, "it")).toBe("il Anna 8");
    // "til {n}" and "Fal {n}" end in the letters of an article and are none.
    expect(fill("til {n}", { n: 8 }, "it")).toBe("til 8");
  });

  it("is Italian's alone: the same letters in another language are left as they are", () => {
    expect(fill("del {from} al {to}", { from: "8 de mayo", to: "11 de mayo" }, "es")).toBe(
      "del 8 de mayo al 11 de mayo",
    );
    expect(fill("dal {n}", { n: 8 })).toBe("dal 8");
    expect(createTranslator("es")("label.saint.popeFromTo", { start: 858, end: 867 })).toContain(
      "858",
    );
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

  it("writes the first of a month as each language says it", () => {
    const first = new Date("2026-12-01T00:00:00Z");
    const written = (locale: string) => dayInWords(first, locale, { timeZone: "UTC" });
    expect(written("fr")).toBe("1er décembre 2026");
    expect(written("it")).toBe("1º dicembre 2026");
    expect(written("pt")).toBe("1º de dezembro de 2026");
    expect(written("es")).toBe("1 de diciembre de 2026");
    expect(written("la")).toBe("1 Decembris 2026");
    expect(dayInWords(first, "fr", { style: "medium", timeZone: "UTC" })).toMatch(/^1er déc/);
    // The eleventh, the twenty-first and the year keep their figures.
    for (const day of ["2026-12-11", "2026-12-21", "2021-10-31"]) {
      expect(dayInWords(new Date(`${day}T00:00:00Z`), "fr", { timeZone: "UTC" })).not.toContain(
        "1er",
      );
    }
  });

  it("writes a date with its weekday, in Latin too", () => {
    const day = new Date("2027-05-09T00:00:00Z");
    expect(weekdayAndDay(day, "en")).toBe("Sunday, May 9, 2027");
    expect(weekdayAndDay(day, "fr")).toBe("dimanche 9 mai 2027");
    expect(weekdayAndDay(day, "la")).toBe("Dominica, 9 Maii 2027");
    expect(weekdayAndDay(day, "zh")).toBe("2027年5月9日星期日");
    expect(weekdayAndDay(new Date("2027-08-01T00:00:00Z"), "fr")).toBe("dimanche 1er août 2027");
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
