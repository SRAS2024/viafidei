import { describe, expect, it } from "vitest";

import {
  BYZANTINE_CHURCHES,
  byzantineChurchesFor,
  CHURCH_GROUPS,
  CHURCH_IDS,
  normalizeChurch,
} from "@/lib/content-shared/calendar/churches";
import { gregorianEaster, julianPascha } from "@/lib/content-shared/calendar/paschalion";
import { paschaOf, resolveCalendarSpec } from "@/lib/content-shared/calendar/registry";
import { easterSunday } from "@/lib/content-shared/liturgical-calendar";
import { CHURCHES } from "@/lib/api-v1/today";

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("Paschalia", () => {
  it("Gregorian Easter matches the engine every year it covers", () => {
    for (let y = 1970; y <= 2099; y++) {
      const { month, day } = easterSunday(y);
      expect(iso(gregorianEaster(y)), String(y)).toBe(iso(new Date(Date.UTC(y, month - 1, day))));
    }
  });

  it("matches the Syro-Malabar Commission for Liturgy's printed Easter table 2026-2030", () => {
    const printed = ["2026-04-05", "2027-03-28", "2028-04-16", "2029-04-01", "2030-04-21"];
    expect([2026, 2027, 2028, 2029, 2030].map((y) => iso(gregorianEaster(y)))).toEqual(printed);
  });

  it("gives the Julian Pascha on its Gregorian date", () => {
    expect(iso(julianPascha(2024))).toBe("2024-05-05");
    expect(iso(julianPascha(2025))).toBe("2025-04-20");
    expect(iso(julianPascha(2026))).toBe("2026-04-12"); // UGCC Pascha 2026
    expect(iso(julianPascha(2027))).toBe("2027-05-02");
    expect(iso(julianPascha(2028))).toBe("2028-04-16");
    expect(iso(julianPascha(2029))).toBe("2029-04-08");
    expect(iso(julianPascha(2030))).toBe("2030-04-28");
    expect(iso(julianPascha(2031))).toBe("2031-04-13");
  });
});

describe("Churches", () => {
  it("are exactly the API's accepted values, in every menu group once", () => {
    expect([...CHURCH_IDS].sort()).toEqual([...CHURCHES].sort());
    expect(CHURCH_GROUPS.flatMap((g) => g.churches).sort()).toEqual([...CHURCH_IDS].sort());
  });

  it("keeps all 12 old Rite menu values working", () => {
    const legacy = [
      "roman",
      "byzantine",
      "maronite",
      "chaldean",
      "coptic",
      "syroMalabar",
      "syroMalankara",
      "armenian",
      "ethiopic",
      "melkite",
      "ukrainian",
      "ruthenian",
    ];
    // Each keeps its own meaning: only "roman" becomes the Latin Church.
    for (const v of legacy) expect(normalizeChurch(v) === "roman", v).toBe(v === "roman");
    expect(normalizeChurch("syroMalabar")).toBe("syro-malabar");
    expect(normalizeChurch("syroMalankara")).toBe("syro-malankara");
    expect(normalizeChurch("nonsense")).toBe("roman");
    expect(normalizeChurch(null)).toBe("roman");
  });

  it("has 14 Byzantine Churches, ordered by country but never dropping one", () => {
    expect(BYZANTINE_CHURCHES).toHaveLength(14);
    const ua = byzantineChurchesFor("UA");
    expect(ua[0]).toBe("ukrainian");
    expect([...ua].sort()).toEqual([...BYZANTINE_CHURCHES].sort());
  });
});

describe("Calendar resolution: never Roman data under another Church's name", () => {
  it("answers no Roman day for any Church but the Latin Church", () => {
    for (const church of CHURCH_IDS) {
      if (church === "roman") continue;
      for (const country of [null, "US", "UA", "IN", "LB", "PH"]) {
        const r = resolveCalendarSpec(church, country);
        expect(r.engine, `${church} ${country}`).toBeNull();
        expect(r.levels, `${church} ${country}`).not.toContain("day");
        expect(r.levels, `${church} ${country}`).not.toContain("readings");
      }
    }
  });

  it("asks which Church when 'byzantine' is chosen", () => {
    expect(resolveCalendarSpec("byzantine", "US")).toMatchObject({
      reason: "choose-church",
      levels: [],
    });
  });

  it("answers the Latin Church: US, General Roman elsewhere, nothing where Easter follows the Orthodox date", () => {
    expect(resolveCalendarSpec("roman", null).engine).toBe("roman-us");
    expect(resolveCalendarSpec("roman", "us").engine).toBe("roman-us");
    expect(resolveCalendarSpec("roman", "NG").engine).toBe("roman-general");
    // The US Virgin Islands (Diocese of St. Thomas, listed by the USCCB among its dioceses).
    expect(resolveCalendarSpec("roman", "VI")).toMatchObject({ engine: "roman-us", country: "VI" });
    // Puerto Rico, Guam, the Northern Marianas and American Samoa have other conferences.
    for (const cc of ["PR", "GU", "MP", "AS"])
      expect(resolveCalendarSpec("roman", cc).engine).toBe("roman-general");
    // A time zone that names no country is never the United States.
    expect(resolveCalendarSpec("roman", null, { unknownRegion: true }).engine).toBe(
      "roman-general",
    );
    for (const cc of ["GR", "CY", "EG", "JO"]) {
      expect(resolveCalendarSpec("roman", cc)).toMatchObject({
        engine: null,
        reason: "orthodox-easter-region",
      });
    }
  });

  it("gives Pascha only where and when the Church's source confirms it", () => {
    const ua = resolveCalendarSpec("ukrainian", "UA");
    expect(paschaOf(ua, 2026)?.date).toBe("2026-04-12");
    expect(paschaOf(ua, 2031)).toBeNull();
    expect(paschaOf(resolveCalendarSpec("ukrainian", "US"), 2026)).toBeNull(); // varies by parish
    expect(paschaOf(resolveCalendarSpec("ruthenian", "US"), 2026)?.date).toBe("2026-04-05");
    // The Metropolia of Pittsburgh's own calendars 2005-2027 (2027 published Dec 2026).
    expect(paschaOf(resolveCalendarSpec("ruthenian", "US"), 2027)?.date).toBe("2027-03-28");
    expect(paschaOf(resolveCalendarSpec("ruthenian", "US"), 2028)).toBeNull();
    expect(paschaOf(resolveCalendarSpec("ruthenian", "US"), 2004)).toBeNull();
    expect(paschaOf(resolveCalendarSpec("syro-malabar", "IN"), 2027)?.date).toBe("2027-03-28");
    expect(paschaOf(resolveCalendarSpec("syro-malabar", "EG"), 2027)).toBeNull();
    expect(paschaOf(resolveCalendarSpec("maronite", "LB"), 2026)).toBeNull();
    // An unknown region might be an Orthodox-Easter place: no whole-Church Pascha there.
    expect(
      paschaOf(resolveCalendarSpec("syro-malabar", null, { unknownRegion: true }), 2027),
    ).toBeNull();
  });
});
