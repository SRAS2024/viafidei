import { describe, expect, it } from "vitest";

import {
  byzantineDay,
  fixedDateOf,
  ordinalWord,
  type ByzantineRules,
} from "@/lib/content-shared/calendar/byzantine";
import {
  byzantineRulesOf,
  frameOf,
  resolveCalendarSpec,
} from "@/lib/content-shared/calendar/registry";

import hajdudorog from "./fixtures/byzantine-hajdudorog-2020-2027.json";
import mci from "./fixtures/byzantine-mci-pittsburgh.json";
import romanian from "./fixtures/byzantine-romanian-2025-2026.json";
import ugcc from "./fixtures/byzantine-ugcc-2023-2026.json";

// Golden data, each Church's own calendars (each fixture's `source`):
// - the Metropolia of Pittsburgh (Ruthenian, US), every year 2005-2027 (MCI);
// - the UGCC in Ukraine, Sept-Dec 2023, 2024, 2025 and 2026;
// - the Hajdúdorog Metropolia (Hungary), its ordos 2020/21-2026/27;
// - the Romanian Church United with Rome, 2025 and 2026.
// Where a calendar contradicts itself (its neighbouring Sundays, its other years), the
// row is listed with the reason, and the engine's value for it is pinned here too.

const D = (iso: string) => new Date(`${iso}T00:00:00Z`);
const shift = (iso: string, days: number) =>
  new Date(D(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10);

const RUTHENIAN = byzantineRulesOf("ruthenian")!;
const UGCC = byzantineRulesOf("ukrainian")!;
const day = (iso: string, rules: ByzantineRules = RUTHENIAN) => byzantineDay(D(iso), rules);
const keys = (iso: string, rules?: ByzantineRules) =>
  day(iso, rules).commemorations.map((c) => c.key);

type MciYear = {
  pascha: string;
  cleanMonday: string | null;
  apostlesFast: [string, string] | null;
  sundays: [string, number | null, number | null][];
  numbered: [string, number][];
  royalHours: string[];
  namedSundays: [string, string][];
};
const MCI_YEARS = mci.years as unknown as Record<string, MciYear>;
type Misprint = { date: string; field: string; ours?: unknown; reason: string };
const MISPRINTS = mci.misprints as unknown as Misprint[];
const misprinted = new Set(MISPRINTS.map((m) => `${m.date}|${m.field}`));
/** Named Sundays MCI prints with the count beside them. */
const COUNTED_BESIDE = /six-councils|zacchaeus|fare|prodigal|publican|thomas|all-saints/;

describe("Ruthenian frame against the Metropolia of Pittsburgh's calendars 2005-2027", () => {
  const years = Object.entries(MCI_YEARS);

  it("covers every year with its Pascha", () => {
    expect(years).toHaveLength(23);
    for (const [, y] of years) expect(keys(y.pascha)[0]).toBe("pascha");
  });

  it("keeps the Great Fast from Clean Monday through Holy Week, and the Apostles' Fast", () => {
    for (const [, y] of years) {
      if (y.cleanMonday) {
        expect(keys(y.cleanMonday), y.cleanMonday).toContain("clean-monday");
        expect(day(y.cleanMonday).fast?.key).toBe("great-fast");
      }
      // Lazarus Saturday to Holy and Great Saturday: still the Great Fast.
      for (let off = -8; off <= -1; off += 1) {
        expect(day(shift(y.pascha, off)).fast?.key, `${y.pascha} ${off}`).toBe("great-fast");
      }
      expect(day(y.pascha).fast).toBeNull();
      if (y.apostlesFast) {
        const [from, to] = y.apostlesFast;
        expect(day(from).fast?.key, from).toBe("apostles-fast");
        expect(day(to).fast?.key, to).toBe("apostles-fast");
        expect(keys(shift(from, -1))).toContain("all-saints-sunday");
      }
    }
  });

  it("gives each Sunday the tone and Matins Gospel the calendar prints (its misprints pinned)", () => {
    let checked = 0;
    for (const [, y] of years) {
      for (const [iso, tone, gospel] of y.sundays) {
        const b = day(iso);
        if (!misprinted.has(`${iso}|tone`)) expect(b.tone, `${iso} tone`).toBe(tone);
        if (!misprinted.has(`${iso}|matinsGospel`)) {
          expect(b.matinsGospel, `${iso} Gospel`).toBe(gospel);
        }
        checked += 1;
      }
    }
    expect(checked).toBe(1124);
    for (const m of MISPRINTS) {
      if (m.field === "tone") expect(day(m.date).tone, m.date).toBe(m.ours);
      if (m.field === "matinsGospel") expect(day(m.date).matinsGospel, m.date).toBe(m.ours);
    }
  });

  it("numbers the Sundays after Pentecost as the calendar does", () => {
    for (const [, y] of years) {
      for (const [iso, n] of y.numbered) {
        if (misprinted.has(`${iso}|numbered`)) continue;
        expect(keys(iso), iso).toContain(`after-pentecost-${n}`);
      }
    }
  });

  it("names every Sunday the calendar names, with no count beside a fixed-cycle Sunday", () => {
    let checked = 0;
    for (const [, y] of years) {
      for (const [iso, key] of y.namedSundays) {
        const k = keys(iso);
        expect(k, iso).toContain(key);
        if (!COUNTED_BESIDE.test(key)) {
          expect(
            k.some((x) => x.startsWith("after-pentecost-")),
            `${iso} count`,
          ).toBe(false);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it("moves the Royal Hours of a weekend vigil to the Friday, and fasts there", () => {
    for (const [, y] of years) {
      for (const iso of y.royalHours) {
        expect(
          keys(iso).some((k) => k.endsWith("-royal-hours")),
          iso,
        ).toBe(true);
      }
    }
    // 5 January 2025 was a Sunday: the Royal Hours and the fast on Friday 3 January.
    expect(day("2025-01-03").fast?.key).toBe("fast-day");
    expect(day("2025-01-05").fast).toBeNull();
  });

  it("lists few misprints, each with its reason", () => {
    expect(MISPRINTS.length).toBeLessThanOrEqual(41);
    for (const m of MISPRINTS) expect(m.reason.length).toBeGreaterThan(10);
  });
});

describe("Ruthenian frame rules (MCI)", () => {
  it("2026", () => {
    expect(day("2026-01-18").commemorations.map((c) => c.name)).toEqual([
      "Thirty-second Sunday after Pentecost",
      "Sunday of Zacchaeus",
    ]);
    // Zacchaeus week is still after Pentecost; the Triodion opens with the Publican.
    expect(day("2026-01-18").season).toBe("after-pentecost");
    expect(day("2026-01-25").season).toBe("triodion");
    expect(day("2026-02-16").seasonLabel).toBe("The Great Fast");
    expect(day("2026-03-27").season).toBe("great-fast");
    expect(day("2026-03-28").season).toBe("lazarus-palm");
    expect(day("2026-03-29").season).toBe("lazarus-palm");
    expect(day("2026-03-30").season).toBe("holy-week");
    expect(day("2026-04-03").fast?.key).toBe("great-fast"); // Great and Holy Friday
    expect(day("2026-04-08").season).toBe("bright-week");
    expect(keys("2026-05-14")).toEqual(["ascension"]);
    expect(day("2026-05-24").tone).toBeNull(); // Pentecost
    expect(day("2026-05-31")).toMatchObject({ tone: 8, matinsGospel: 1 });
    expect(day("2026-12-25").fast).toBeNull();
    expect(keys("2026-12-25")).toEqual(["nativity"]);
  });

  it("the voluntary fasts and the single fast days", () => {
    expect(day("2026-08-01").fast).toMatchObject({ key: "dormition-fast", voluntary: true });
    expect(day("2026-11-15").fast).toMatchObject({
      key: "nativity-fast",
      name: "Saint Philip's Fast (the Nativity Fast)",
      voluntary: true,
    });
    expect(day("2026-02-20").fast?.voluntary).toBeUndefined();
    expect(day("2026-01-05").fast?.key).toBe("fast-day"); // vigil of Theophany
    expect(day("2026-09-14").fast?.key).toBe("fast-day"); // the Exaltation
    expect(day("2026-09-15").fast).toBeNull();
  });

  it("a great feast of the Lord on a Sunday takes the tone, the Gospel and the count", () => {
    expect(day("2016-12-25")).toMatchObject({ tone: null, matinsGospel: null });
    expect(keys("2008-01-06")).toEqual(["theophany"]);
    expect(day("2021-08-15").tone).not.toBeNull();
    expect(day("2021-08-15").matinsGospel).toBeNull();
  });

  it("Zacchaeus gives way to Theophany and its Sundays, and is kept beside other feasts", () => {
    expect(keys("2008-01-06")).not.toContain("zacchaeus-sunday");
    expect(keys("2005-01-09")).toEqual(["after-theophany"]);
    expect(keys("2027-01-10")).toEqual(["after-theophany"]);
    expect(keys("2024-01-14")).toContain("zacchaeus-sunday");
    expect(keys("2014-02-02")).toEqual(["after-pentecost-37", "zacchaeus-sunday", "meeting"]);
    expect(keys("2025-02-02")).toEqual(["after-pentecost-37", "zacchaeus-sunday", "meeting"]);
    expect(keys("2022-01-30")).toContain("zacchaeus-sunday");
  });

  it("the Sunday before the Exaltation can be 7 September", () => {
    expect(keys("2014-09-07")).toEqual(["before-exaltation"]);
    expect(keys("2025-09-07")).toEqual(["before-exaltation"]);
  });

  it("moves what a feast displaces as MCI does", () => {
    // 2013: the First All-Souls' Saturday would be the Meeting (2 Feb): 26 January.
    expect(keys("2013-02-02")).toEqual(["meeting"]);
    expect(keys("2013-01-26")).toContain("all-souls-saturday-1");
    // 2009 and 2020: the Annunciation on the Wednesday of the fifth week: the Great Canon
    // on the Tuesday.
    expect(keys("2009-03-24")).toContain("great-canon");
    expect(keys("2009-03-26")).not.toContain("great-canon");
    expect(keys("2020-03-24")).toContain("great-canon");
    // 2006: the Annunciation on the Fourth All-Souls' Saturday, which is dropped.
    expect(keys("2006-03-25")).toEqual(["annunciation"]);
  });

  it("the Three Holy Hierarchs move to 29 January before the First All-Souls' Saturday", () => {
    expect(keys("2027-01-29")).toContain("three-hierarchs");
    expect(keys("2027-01-30")).toEqual(["all-souls-saturday-1"]);
    expect(keys("2026-01-30")).toEqual(["three-hierarchs"]);
  });

  it("ordinal words and the old style", () => {
    expect(ordinalWord(21)).toBe("Twenty-first");
    expect(ordinalWord(30)).toBe("Thirtieth");
    expect(ordinalWord(37)).toBe("Thirty-seventh");
    expect(fixedDateOf(D("2027-01-07"), "old")).toEqual({ month: 12, day: 25 });
    const oldStyle: ByzantineRules = { ...UGCC, fixedStyle: () => "old" };
    expect(keys("2027-01-07", oldStyle)).toContain("nativity");
    expect(day("2026-11-28", oldStyle).fast?.key).toBe("nativity-fast");
    expect(day("2026-11-27", oldStyle).fast).toBeNull();
  });
});

describe("UGCC frame against its calendars, Sept 2023 - 2026 (Ukraine)", () => {
  const spec = resolveCalendarSpec("ukrainian", "UA");
  const frame = (iso: string) => frameOf(spec, D(iso))!.day;
  const sundays = ugcc.sundays as [string, number | null, number | null, number | null, string[]][];
  const misprints = new Set(ugcc.misprints.map((m) => m.date));
  const variances = new Set(ugcc.variances.map((v) => v.date));

  it("is the frame level in Ukraine only, for the decision's years, with each year's source", () => {
    expect(spec.levels).toEqual(["frame", "paschal"]);
    expect(resolveCalendarSpec("ukrainian", "US").levels).toEqual([]);
    expect(frameOf(spec, D("2031-01-01"))).toBeNull();
    expect(frameOf(spec, D("2025-09-14"))?.source.url).toContain("2025-rik-5931");
    expect(frameOf(spec, D("2024-02-18"))?.source.url).toContain("2024-rik-3911");
    expect(frameOf(spec, D("2023-10-01"))?.source.url).toContain("veresen-gruden-2023");
    expect(frameOf(spec, D("2027-03-01"))?.source.url).toContain("new-calendar-232");
  });

  it("gives all 174 Sundays the calendar's tone, Gospel, count and names", () => {
    expect(sundays).toHaveLength(174);
    for (const [iso, tone, gospel, count, flags] of sundays) {
      const b = frame(iso);
      const k = b.commemorations.map((c) => c.key);
      if (!misprints.has(iso)) {
        if (tone !== null) expect(b.tone, `${iso} tone`).toBe(tone);
        if (gospel !== null) expect(b.matinsGospel, `${iso} Gospel`).toBe(gospel);
      }
      if (count !== null && count > 1 && !variances.has(iso)) {
        expect(k, `${iso} count`).toContain(`after-pentecost-${count}`);
      }
      for (const f of flags) {
        if (f === "vigil")
          expect(
            k.some((x) => x.endsWith("-vigil")),
            `${iso} vigil`,
          ).toBe(true);
        else expect(k, `${iso} ${f}`).toContain(f);
      }
    }
    expect(frame("2025-12-28")).toMatchObject({ tone: 4, matinsGospel: 7 });
  });

  it("keeps the UGCC's own usage", () => {
    // The Exaltation on a Sunday keeps the tone, the Gospel and the count.
    expect(frame("2025-09-14")).toMatchObject({ tone: 5, matinsGospel: 3 });
    expect(frame("2025-09-14").commemorations.map((c) => c.key)).toContain("after-pentecost-14");
    // Zacchaeus beside the Encounter (2025) and the Three Hierarchs (2028), uncounted.
    expect(frame("2025-02-02").commemorations.map((c) => c.name)).toEqual([
      "Sunday of Zacchaeus",
      "Encounter of Our Lord with Simeon and Anna",
    ]);
    expect(frame("2025-02-02")).toMatchObject({ tone: 7, matinsGospel: 10 });
    expect(frame("2028-01-30").commemorations.map((c) => c.key)).toEqual([
      "zacchaeus-sunday",
      "three-hierarchs",
    ]);
    // The vigil named beside the Sunday (5 January 2025, 24 December 2023).
    expect(frame("2025-01-05").commemorations.map((c) => c.key)).toContain("theophany-vigil");
    expect(frame("2023-12-24").commemorations.map((c) => c.key)).toContain("nativity-vigil");
    // 2026: the Great Canon stays on its Thursday.
    expect(frame("2026-03-26").commemorations.map((c) => c.key)).toContain("great-canon");
    // Holy Week keeps the fast (c. 115: no meat in Holy Week, a strict fast on Good Friday).
    expect(frame("2026-04-10").fast?.key).toBe("great-fast");
  });

  it("starts each fast on the day the 2026 calendar gives", () => {
    expect(frame(ugcc.pascha2026).commemorations[0].key).toBe("pascha");
    for (const [fast, iso] of Object.entries(ugcc.fastStarts2026)) {
      expect(frame(iso).fast?.key, iso).toBe(fast);
      expect(frame(shift(iso, -1)).fast?.key, shift(iso, -1)).not.toBe(fast);
    }
  });

  it("kept the old style before 1 September 2023", () => {
    expect(frame("2023-01-07").commemorations.map((c) => c.key)).toContain("nativity");
    expect(frame("2023-08-31").fixedStyle).toBe("old");
    expect(frame("2023-12-25").commemorations.map((c) => c.key)).toContain("nativity");
  });
});

describe("Hungarian frame against the Hajdúdorog Metropolia's ordos 2020/21-2026/27", () => {
  const sundays = hajdudorog.sundays as unknown as [string, number | null, string[]][];
  const spec = resolveCalendarSpec("hungarian", "HU");
  const frame = (iso: string) => frameOf(spec, D(iso))!.day;

  it("is the frame level in Hungary, for the ordos' dates, each with its own ordo", () => {
    expect(spec.levels).toEqual(["frame", "paschal"]);
    expect(frameOf(spec, D("2020-08-31"))).toBeNull();
    expect(frameOf(spec, D("2027-09-01"))).toBeNull();
    expect(frameOf(spec, D("2020-10-11"))?.source.title).toBe("Liturgical ordo 2020/21");
    expect(frameOf(spec, D("2027-08-31"))?.source.title).toBe("Liturgical ordo 2026/27");
  });

  it("gives every Sunday the ordo's tone, or none where it prints none, and its names", () => {
    expect(sundays).toHaveLength(365);
    for (const [iso, tone, named] of sundays) {
      const b = frame(iso);
      expect(b.tone, `${iso} tone`).toBe(tone);
      for (const key of named) {
        expect(
          b.commemorations.map((c) => c.key),
          iso,
        ).toContain(key);
      }
    }
    expect(frame("2025-09-14").tone).toBeNull(); // the Exaltation
    expect(frame("2022-12-25").tone).toBe(4); // the Nativity keeps it
  });

  it("starts each penitential season where the ordo marks it", () => {
    for (const [iso, fast] of [
      ["2025-11-15", "nativity-fast"],
      ["2026-02-16", "great-fast"],
      ["2026-06-01", "apostles-fast"],
      ["2026-08-01", "dormition-fast"],
      ["2026-11-15", "nativity-fast"],
      ["2027-02-08", "great-fast"],
      ["2027-05-24", "apostles-fast"],
      ["2027-08-01", "dormition-fast"],
    ] as const) {
      expect(frame(iso).fast?.key, iso).toBe(fast);
      expect(frame(shift(iso, -1)).fast?.key, shift(iso, -1)).not.toBe(fast);
    }
    expect(frame("2026-04-03").fast?.key).toBe("great-fast"); // Great Friday
  });

  it("gives no Matins Gospel and no count, and keeps Zacchaeus beside Theophany's Sunday", () => {
    const b = frame("2026-12-06");
    expect(b.matinsGospel).toBeNull();
    expect(b.commemorations.some((c) => c.key.startsWith("after-pentecost-"))).toBe(false);
    expect(frame("2027-01-10").commemorations.map((c) => c.key)).toEqual([
      "zacchaeus-sunday",
      "after-theophany",
    ]);
    expect(frame("2027-01-10").season).toBe("after-pentecost");
    expect(frame("2026-05-24").tone).toBe(7); // Pentecost
  });
});

describe("Romanian frame against the Romanian Church United with Rome's calendars 2025-2026", () => {
  type RoYear = {
    pascha: string;
    fasts: Record<string, [string, string]>;
    named: [string, string][];
  };
  const years = romanian.years as unknown as Record<string, RoYear>;
  const spec = resolveCalendarSpec("romanian", "RO");
  const frame = (iso: string) => frameOf(spec, D(iso))!.day;

  it("is the frame level in Romania only, each year with its own calendar", () => {
    expect(spec.levels).toEqual(["frame", "paschal"]);
    expect(resolveCalendarSpec("romanian", "US").levels).toEqual([]);
    expect(frameOf(spec, D("2027-01-01"))).toBeNull();
    expect(frameOf(spec, D("2024-12-31"))).toBeNull();
    expect(frameOf(spec, D("2025-03-03"))?.source.url).toContain("calendar-liturgic-2025");
  });

  it("keeps Pascha, and each fast from its first to its last day, as the calendar prints", () => {
    for (const [, y] of Object.entries(years)) {
      expect(frame(y.pascha).commemorations[0].key).toBe("pascha");
      for (const [fast, [from, to]] of Object.entries(y.fasts)) {
        expect(frame(from).fast?.key, `${fast} ${from}`).toBe(fast);
        expect(frame(to).fast?.key, `${fast} ${to}`).toBe(fast);
        expect(frame(shift(from, -1)).fast?.key, `${fast} before ${from}`).not.toBe(fast);
        expect(frame(shift(to, 1)).fast?.key, `${fast} after ${to}`).not.toBe(fast);
      }
    }
  });

  it("names every Sunday the calendar names, and does not count", () => {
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
    expect(checked).toBe(58);
    // 2025: Zacchaeus on 26 January, the Canaanite Woman with the Meeting on 2 February.
    expect(frame("2025-01-26").commemorations.map((c) => c.key)).toEqual(["zacchaeus-sunday"]);
    expect(frame("2025-02-02").commemorations.map((c) => c.key)).toEqual([
      "canaanite-woman-sunday",
      "meeting",
    ]);
    expect(frame("2025-02-02").season).toBe("after-pentecost");
    expect(frame("2026-10-11").commemorations.map((c) => c.key)).toEqual([
      "seventh-council-fathers",
    ]);
    expect(frame("2025-11-14").fast?.name).toBe("The Nativity Fast");
  });
});
