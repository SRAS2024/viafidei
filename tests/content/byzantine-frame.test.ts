import { describe, expect, it } from "vitest";

import {
  byzantineDay,
  fixedDateOf,
  ordinalWord,
  type ByzantineRules,
} from "@/lib/content-shared/calendar/byzantine";

import { frameOf, resolveCalendarSpec } from "@/lib/content-shared/calendar/registry";

import mci from "./fixtures/byzantine-mci-pittsburgh.json";
import hajdudorog from "./fixtures/byzantine-hajdudorog-2020-2027.json";
import romanian from "./fixtures/byzantine-romanian-2025-2026.json";
import ugcc2026 from "./fixtures/byzantine-ugcc-2026.json";

// Golden data: the Byzantine Catholic Metropolia of Pittsburgh's own calendar for every
// year 2005-2027, as its Metropolitan Cantor Institute prints it (fixture `source`). The
// fixture holds what each year's page prints: Pascha, Clean Monday, the Apostles' Fast,
// the tone and Matins Gospel of each Sunday, the numbered Sundays after Pentecost and the
// Royal Hours moved to a Friday. Where a page contradicts its own neighbouring Sundays
// (or itself in other years), the row is listed in `misprints` with the reason.

type Year = {
  pascha: string;
  cleanMonday: string | null;
  apostlesFast: [string, string] | null;
  sundays: [string, number | null, number | null][];
  numbered: [string, number][];
  royalHours: string[];
  namedSundays: [string, string][];
};
const YEARS = mci.years as unknown as Record<string, Year>;
const MISPRINTS = new Set(mci.misprints.map((m) => `${m.date}|${m.field}`));

const RUTHENIAN_US: ByzantineRules = {
  paschalion: "gregorian",
  fixedStyle: () => "new",
  zacchaeus: true,
  tones: true,
  matinsGospels: true,
  pentecostTone: false,
  zacchaeusYieldsToTheophany: true,
  fastSeasons: true,
  toneOnLordsFeasts: false,
  thomasSundayTone: true,
  numberSundays: true,
  greatFastEnd: -9,
  saturdayFastStartsFriday: false,
};
const D = (iso: string) => new Date(`${iso}T00:00:00Z`);
const day = (iso: string, rules: ByzantineRules = RUTHENIAN_US) => byzantineDay(D(iso), rules);
const keys = (iso: string, rules?: ByzantineRules) =>
  day(iso, rules).commemorations.map((c) => c.key);

describe("Byzantine frame against the Metropolia of Pittsburgh's calendars 2005-2027", () => {
  const years = Object.entries(YEARS);

  it("covers every year with its Pascha", () => {
    expect(years.map(([y]) => y)).toHaveLength(23);
    for (const [, y] of years) expect(keys(y.pascha)[0]).toBe("pascha");
  });

  it("starts the Great Fast on Clean Monday and the Apostles' Fast after All Saints", () => {
    for (const [, y] of years) {
      if (y.cleanMonday) {
        expect(keys(y.cleanMonday), y.cleanMonday).toContain("clean-monday");
        expect(day(y.cleanMonday).fast?.key).toBe("great-fast");
      }
      if (y.apostlesFast) {
        const [from, to] = y.apostlesFast;
        expect(day(from).fast?.key, from).toBe("apostles-fast");
        expect(day(to).fast?.key, to).toBe("apostles-fast");
        // The day before is the Sunday of All Saints, the day after Saints Peter and Paul.
        expect(keys(new Date(D(from).getTime() - 86_400_000).toISOString().slice(0, 10))).toContain(
          "all-saints-sunday",
        );
      }
    }
  });

  it("gives each Sunday the tone and Matins Gospel the calendar prints", () => {
    let checked = 0;
    for (const [, y] of years) {
      for (const [iso, tone, gospel] of y.sundays) {
        const b = day(iso);
        if (!MISPRINTS.has(`${iso}|tone`)) expect(b.tone, `${iso} tone`).toBe(tone);
        if (!MISPRINTS.has(`${iso}|matinsGospel`)) {
          expect(b.matinsGospel, `${iso} Gospel`).toBe(gospel);
        }
        checked += 1;
      }
    }
    expect(checked).toBe(1124);
  });

  it("numbers the Sundays after Pentecost as the calendar does", () => {
    for (const [, y] of years) {
      for (const [iso, n] of y.numbered) {
        if (MISPRINTS.has(`${iso}|numbered`)) continue;
        expect(keys(iso), iso).toContain(`after-pentecost-${n}`);
      }
    }
  });

  it("names every Sunday the calendar names (Triodion, Theophany, Exaltation, Councils, Nativity)", () => {
    let checked = 0;
    for (const [, y] of years) {
      for (const [iso, key] of y.namedSundays) {
        expect(keys(iso), iso).toContain(key);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it("moves the Royal Hours of a weekend vigil to the Friday", () => {
    for (const [, y] of years) {
      for (const iso of y.royalHours) {
        expect(
          keys(iso).some((k) => k.endsWith("-royal-hours")),
          iso,
        ).toBe(true);
      }
    }
  });

  it("lists few misprints, each with its reason", () => {
    expect(mci.misprints.length).toBeLessThanOrEqual(41);
    for (const m of mci.misprints) expect(m.reason.length).toBeGreaterThan(10);
  });
});

describe("Byzantine frame rules", () => {
  it("2026 in the Metropolia of Pittsburgh", () => {
    expect(day("2026-01-18").commemorations.map((c) => c.name)).toEqual([
      "Thirty-second Sunday after Pentecost",
      "Sunday of Zacchaeus",
    ]);
    expect(day("2026-02-16").seasonLabel).toBe("The Great Fast");
    expect(day("2026-03-27").fast?.key).toBe("great-fast");
    expect(day("2026-03-28").fast).toBeNull(); // Lazarus Saturday
    expect(day("2026-04-01").season).toBe("holy-week");
    expect(day("2026-04-08").season).toBe("bright-week");
    expect(keys("2026-05-14")).toEqual(["ascension"]);
    expect(day("2026-05-24").tone).toBeNull(); // Pentecost
    expect(day("2026-05-31")).toMatchObject({ tone: 8, matinsGospel: 1 });
    expect(day("2026-08-01").fast?.key).toBe("dormition-fast");
    expect(day("2026-11-15").fast?.key).toBe("nativity-fast");
    expect(day("2026-12-25").fast).toBeNull();
    expect(keys("2026-12-25")).toEqual(["nativity"]);
  });

  it("a great feast of the Lord on a Sunday takes the Resurrection tone and Gospel", () => {
    // Nativity on Sunday 25 December 2016; the Dormition (of the Mother of God) on Sunday
    // 15 August 2021 keeps the tone but has its own Gospel.
    expect(day("2016-12-25")).toMatchObject({ tone: null, matinsGospel: null });
    expect(day("2021-08-15").tone).not.toBeNull();
    expect(day("2021-08-15").matinsGospel).toBeNull();
  });

  it("Zacchaeus gives way to Theophany and the Sunday after it", () => {
    expect(keys("2008-01-06")).not.toContain("zacchaeus-sunday");
    expect(keys("2005-01-09")).toContain("after-theophany");
    expect(keys("2005-01-09")).not.toContain("zacchaeus-sunday");
    expect(keys("2024-01-14")).toContain("zacchaeus-sunday");
    // Beside another feast it is kept.
    expect(keys("2025-02-02")).toEqual(["after-pentecost-37", "zacchaeus-sunday", "meeting"]);
    expect(keys("2022-01-30")).toContain("zacchaeus-sunday");
    // The Sunday before the Exaltation can be 7 September.
    expect(keys("2025-09-07")).toContain("before-exaltation");
  });

  it("the Three Holy Hierarchs move to 29 January before the First All-Souls' Saturday", () => {
    expect(keys("2027-01-29")).toContain("three-hierarchs");
    expect(keys("2027-01-30")).toEqual(["all-souls-saturday-1"]);
    expect(keys("2026-01-30")).toEqual(["three-hierarchs"]);
  });

  it("a fixed great feast displaces a Saturday of the departed", () => {
    // 25 March 2006 was the Fourth All-Souls' Saturday.
    expect(keys("2006-03-25")).toEqual(["annunciation"]);
  });

  it("the old style keeps the fixed cycle thirteen days later", () => {
    const oldStyle: ByzantineRules = {
      paschalion: "julian",
      fixedStyle: () => "old",
      zacchaeus: true,
      tones: false,
      matinsGospels: false,
      pentecostTone: false,
      zacchaeusYieldsToTheophany: true,
      fastSeasons: true,
      toneOnLordsFeasts: false,
      thomasSundayTone: false,
      numberSundays: true,
      greatFastEnd: -9,
      saturdayFastStartsFriday: false,
    };
    expect(fixedDateOf(D("2027-01-07"), "old")).toEqual({ month: 12, day: 25 });
    expect(keys("2027-01-07", oldStyle)).toContain("nativity");
    expect(day("2026-11-28", oldStyle).fast?.key).toBe("nativity-fast");
    expect(day("2026-11-27", oldStyle).fast).toBeNull();
    // Julian Pascha 2026 is 12 April.
    expect(keys("2026-04-12", oldStyle)[0]).toBe("pascha");
    expect(day("2026-04-12", oldStyle).tone).toBeNull();
  });

  it("a late Pascha can leave no Apostles' Fast in the old style's paschalion with new-style fixed days", () => {
    // Julian Pascha 2 May 2027 → All Saints 27 June; the fast runs 28 June only.
    const mixed: ByzantineRules = {
      paschalion: "julian",
      fixedStyle: () => "new",
      zacchaeus: true,
      tones: false,
      matinsGospels: false,
      pentecostTone: false,
      zacchaeusYieldsToTheophany: true,
      fastSeasons: true,
      toneOnLordsFeasts: false,
      thomasSundayTone: false,
      numberSundays: true,
      greatFastEnd: -9,
      saturdayFastStartsFriday: false,
    };
    expect(day("2027-06-28", mixed).fast?.key).toBe("apostles-fast");
    expect(day("2027-06-27", mixed).fast).toBeNull();
    expect(day("2027-06-29", mixed).fast).toBeNull();
  });

  it("ordinal words", () => {
    expect(ordinalWord(21)).toBe("Twenty-first");
    expect(ordinalWord(30)).toBe("Thirtieth");
    expect(ordinalWord(37)).toBe("Thirty-seventh");
  });
});

describe("Byzantine frame against the UGCC's calendar for 2026 (Ukraine)", () => {
  const ugcc = ugcc2026 as unknown as {
    pascha: string;
    fastStarts: Record<string, string>;
    sundays: [string, number | null, number | null, number | null][];
  };
  const spec = resolveCalendarSpec("ukrainian", "UA");
  const frame = (iso: string) => frameOf(spec, D(iso))!.day;

  it("is the frame level in Ukraine only, for the decision's years", () => {
    expect(spec.levels).toEqual(["frame", "paschal"]);
    expect(resolveCalendarSpec("ukrainian", "US").levels).toEqual([]);
    expect(frameOf(spec, D("2031-01-01"))).toBeNull();
    expect(frameOf(spec, D("2026-04-12"))?.source.url).toContain("ugcc.ua");
  });

  it("keeps Pascha on 12 April and starts each fast on the day the calendar gives", () => {
    expect(frame(ugcc.pascha).commemorations[0].key).toBe("pascha");
    for (const [fast, iso] of Object.entries(ugcc.fastStarts)) {
      expect(frame(iso).fast?.key, iso).toBe(fast);
      const before = new Date(D(iso).getTime() - 86_400_000).toISOString().slice(0, 10);
      expect(frame(before).fast?.key, before).not.toBe(fast);
    }
  });

  it("gives all 52 Sundays the calendar's tone, Gospel and number after Pentecost", () => {
    expect(ugcc.sundays).toHaveLength(52);
    for (const [iso, tone, gospel, afterPentecost] of ugcc.sundays) {
      const b = frame(iso);
      expect(b.tone, `${iso} tone`).toBe(tone);
      expect(b.matinsGospel, `${iso} Gospel`).toBe(gospel);
      if (afterPentecost === 1)
        expect(b.commemorations.map((c) => c.key)).toContain("all-saints-sunday");
      else if (afterPentecost) {
        expect(
          b.commemorations.map((c) => c.key),
          iso,
        ).toContain(`after-pentecost-${afterPentecost}`);
      }
    }
  });

  it("kept the old style before 1 September 2023", () => {
    expect(frame("2023-01-07").commemorations.map((c) => c.key)).toContain("nativity");
    expect(frame("2023-12-25").commemorations.map((c) => c.key)).toContain("nativity");
    expect(frame("2023-08-31").fixedStyle).toBe("old");
  });
});

describe("Frame level in the registry", () => {
  it("the Metropolia of Pittsburgh's frame, 2005-2027, in the United States", () => {
    const us = resolveCalendarSpec("ruthenian", "US");
    expect(us.levels).toEqual(["frame", "paschal"]);
    expect(frameOf(us, D("2027-12-25"))?.day.commemorations[0].key).toBe("nativity");
    expect(frameOf(us, D("2028-01-01"))).toBeNull();
    expect(resolveCalendarSpec("ruthenian", "SK").levels).toEqual([]);
    expect(resolveCalendarSpec("ruthenian", null, { unknownRegion: true }).levels).toEqual([]);
    // Never a frame for the Latin Church or a Church without a checked calendar.
    expect(frameOf(resolveCalendarSpec("roman", "US"), D("2026-04-05"))).toBeNull();
    expect(frameOf(resolveCalendarSpec("melkite", "US"), D("2026-04-05"))).toBeNull();
  });
});

describe("Byzantine frame against the Romanian Church United with Rome's calendars 2025-2026", () => {
  type RoYear = {
    pascha: string;
    fasts: Record<string, [string, string]>;
    named: [string, string][];
  };
  const years = romanian.years as unknown as Record<string, RoYear>;
  const spec = resolveCalendarSpec("romanian", "RO");
  const frame = (iso: string) => frameOf(spec, D(iso))!.day;
  const shift = (iso: string, days: number) =>
    new Date(D(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10);

  it("is the frame level in Romania only, for the years its calendars give", () => {
    expect(spec.levels).toEqual(["frame", "paschal"]);
    expect(resolveCalendarSpec("romanian", "US").levels).toEqual([]);
    expect(frameOf(spec, D("2027-01-01"))).toBeNull();
    expect(frameOf(spec, D("2024-12-31"))).toBeNull();
  });

  it("keeps Pascha, and each fast from its first to its last day, as the calendar prints", () => {
    for (const [, y] of Object.entries(years)) {
      expect(frame(y.pascha).commemorations[0].key).toBe("pascha");
      expect(Object.keys(y.fasts).sort()).toEqual([
        "apostles-fast",
        "dormition-fast",
        "great-fast",
        "nativity-fast",
      ]);
      for (const [fast, [from, to]] of Object.entries(y.fasts)) {
        expect(frame(from).fast?.key, `${fast} ${from}`).toBe(fast);
        expect(frame(to).fast?.key, `${fast} ${to}`).toBe(fast);
        expect(frame(shift(from, -1)).fast?.key, `${fast} before ${from}`).not.toBe(fast);
        expect(frame(shift(to, 1)).fast?.key, `${fast} after ${to}`).not.toBe(fast);
      }
    }
  });

  it("names the Sundays the calendar names, and does not count the Sundays after Pentecost", () => {
    let checked = 0;
    for (const [, y] of Object.entries(years)) {
      for (const [iso, key] of y.named) {
        expect(
          frame(iso).commemorations.map((c) => c.key),
          iso,
        ).toContain(key);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(45);
    // 11 October 2026 is the 21st Sunday after Pentecost by the Gospel read (the count
    // would say the 20th): no number is given.
    expect(frame("2026-10-11").commemorations.map((c) => c.key)).toEqual([
      "seventh-council-fathers",
    ]);
    expect(frame("2026-10-11").tone).toBeNull();
  });
});

describe("Byzantine frame against the Hajdúdorog Metropolia's ordos 2020/21-2026/27", () => {
  const sundays = hajdudorog.sundays as unknown as [string, number | null, string[]][];
  const spec = resolveCalendarSpec("hungarian", "HU");
  const frame = (iso: string) => frameOf(spec, D(iso))!.day;

  it("is the frame level in Hungary, for the ordos' dates", () => {
    expect(spec.levels).toEqual(["frame", "paschal"]);
    expect(frameOf(spec, D("2020-08-31"))).toBeNull();
    expect(frameOf(spec, D("2027-09-01"))).toBeNull();
    expect(frameOf(spec, D("2027-08-31"))).not.toBeNull();
  });

  it("gives every Sunday the ordo's tone and names", () => {
    expect(sundays).toHaveLength(365);
    let tones = 0;
    for (const [iso, tone, named] of sundays) {
      const b = frame(iso);
      if (tone !== null) {
        expect(b.tone, `${iso} tone`).toBe(tone);
        tones += 1;
      }
      for (const key of named) {
        expect(
          b.commemorations.map((c) => c.key),
          iso,
        ).toContain(key);
      }
    }
    expect(tones).toBe(350);
  });

  it("gives no Matins Gospel, no count after Pentecost and no fasting season (not in the ordo)", () => {
    const b = frame("2026-12-06");
    expect(b.matinsGospel).toBeNull();
    expect(b.fast).toBeNull();
    expect(b.commemorations.some((c) => c.key.startsWith("after-pentecost-"))).toBe(false);
    // Zacchaeus kept beside the Sunday after Theophany (10 January 2027).
    expect(frame("2027-01-10").commemorations.map((c) => c.key)).toEqual([
      "zacchaeus-sunday",
      "after-theophany",
    ]);
    expect(frame("2026-05-24").tone).toBe(7); // Pentecost
  });
});
