import { describe, expect, it } from "vitest";

import { buildReadingsView, calendarFromParam } from "@/app/liturgy/readings/readings-view";
import {
  countryFromTimeZone,
  isHawaiiTimeZone,
  KNOWN_COUNTRIES,
  regionFor,
  TZDB_VERSION,
} from "@/lib/content-shared/calendar/region";
import {
  civilDate,
  liturgicalObligationLabel,
  resolveLiturgicalDay,
} from "@/lib/content-shared/liturgical-calendar";

describe("region from the time zone", () => {
  it("knows each zone's country, older names included", () => {
    expect(TZDB_VERSION).toMatch(/^20\d\d[a-z]$/);
    expect(countryFromTimeZone("America/New_York")).toBe("US");
    expect(countryFromTimeZone("Europe/Athens")).toBe("GR");
    expect(countryFromTimeZone("Asia/Kolkata")).toBe("IN");
    expect(countryFromTimeZone("Asia/Calcutta")).toBe("IN");
    expect(countryFromTimeZone("Europe/Kiev")).toBe("UA");
    expect(countryFromTimeZone("Asia/Manila")).toBe("PH");
    expect(countryFromTimeZone("Etc/UTC")).toBeNull();
    // Names Chromium/ICU reports (shared link files, placed by tzdb's renames).
    expect(countryFromTimeZone("Africa/Asmera")).toBe("ER");
    expect(countryFromTimeZone("Asia/Rangoon")).toBe("MM");
    expect(countryFromTimeZone("Pacific/Truk")).toBe("FM");
    expect(countryFromTimeZone("Pacific/Ponape")).toBe("FM");
    expect(countryFromTimeZone("America/Coral_Harbour")).toBe("CA");
    // Names on Object.prototype are not zones.
    for (const z of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(countryFromTimeZone(z)).toBeNull();
    }
    expect(countryFromTimeZone("Mars/Olympus")).toBeNull();
    expect(KNOWN_COUNTRIES.length).toBeGreaterThan(230);
  });

  it("places every zone this platform's Intl knows", () => {
    const missing = Intl.supportedValuesOf("timeZone").filter(
      (z) => !countryFromTimeZone(z) && !/^(Etc|UTC|GMT)/.test(z) && z !== "Antarctica/Troll",
    );
    expect(missing).toEqual([]);
  });

  it("lets a chosen country win, and says where the answer came from", () => {
    expect(regionFor("ph", "America/New_York")).toEqual({ country: "PH", source: "chosen" });
    expect(regionFor(null, "Europe/Athens")).toEqual({ country: "GR", source: "timeZone" });
    expect(regionFor("ZZ", "Etc/UTC")).toEqual({ country: null, source: "unknown" });
    expect(regionFor(null, null)).toEqual({ country: null, source: "default" });
    expect(regionFor("xk", null)).toEqual({ country: "XK", source: "chosen" });
  });
});

describe("readings of the General Roman Calendar", () => {
  it("is asked for by ?calendar=general only", () => {
    expect(calendarFromParam(undefined, "general")).toEqual({ calendar: "roman-general" });
    expect(calendarFromParam("thursday")).toEqual({ ascensionOnThursday: true });
    expect(calendarFromParam(undefined, "nonsense")).toBeUndefined();
  });

  it("keeps its calendar in every address it hands on", () => {
    const general = buildReadingsView(civilDate("2026-01-04"), {
      calendar: { calendar: "roman-general" },
    });
    const us = buildReadingsView(civilDate("2026-01-04"));
    expect(us.title).toMatch(/Epiphany/);
    expect(general.title).not.toMatch(/Epiphany/);
    expect(general.href).toContain("calendar=general");
    for (const m of general.masses) expect(m.href).toContain("calendar=general");
    // USCCB's page for that date is the Epiphany: not offered as this day's source.
    expect(general.sourceUrl).toBe("");
    expect(
      buildReadingsView(civilDate("2026-11-29"), { calendar: { calendar: "roman-general" } })
        .sourceUrl,
    ).toContain("usccb.org");
  });

  it("takes its evening Masses and their names from the General Roman Calendar", () => {
    const general = (d: string) =>
      buildReadingsView(civilDate(d), { calendar: { calendar: "roman-general" } });
    // 3 Jan 2026: the US keeps the Epiphany next day; the General calendar a Sunday.
    expect(general("2026-01-03").masses.map((m) => m.label)).toEqual([
      "Saturday Mass",
      "Sunday Vigil (Saturday evening)",
    ]);
    // 5 Jan 2026: the General Epiphany is Tuesday 6 January, so Monday evening is its vigil.
    expect(general("2026-01-05").masses.map((m) => m.label)).toContain(
      "Epiphany Vigil (Monday evening)",
    );
    expect(general("2026-05-13").masses.map((m) => m.label)).toContain(
      "Ascension Vigil (Wednesday evening)",
    );
    expect(general("2026-06-06").masses.map((m) => m.label)).not.toContain(
      "Corpus Christi Vigil (Saturday evening)",
    );
  });

  it("carries no United States notes", () => {
    const general = (d: string) =>
      buildReadingsView(civilDate(d), { calendar: { calendar: "roman-general" } }).massNote;
    for (const d of [
      "2026-05-13",
      "2026-05-14",
      "2026-05-16",
      "2026-05-17",
      "2026-11-26",
      "2026-07-04",
    ]) {
      expect(general(d), d).toBeNull();
    }
    // The United States' own keep them.
    expect(buildReadingsView(civilDate("2026-05-14")).massNote).toMatch(/Boston, Hartford/);
    expect(buildReadingsView(civilDate("2026-11-26")).massNote).toMatch(/Thanksgiving/);
  });

  it("offers no United States Thursday-provinces Mass", () => {
    const view = buildReadingsView(civilDate("2026-05-14"), {
      calendar: { calendar: "roman-general" },
    });
    expect(view.title).toMatch(/Ascension/);
    expect(view.masses.some((m) => m.variant === "ascension-thursday")).toBe(false);
  });
});

describe("the Diocese of Honolulu's holy days (Hawaii)", () => {
  const day = (iso: string) => resolveLiturgicalDay(civilDate(iso));

  it("names the Diocese of Honolulu's exception on January 1, August 15 and November 1", () => {
    for (const iso of ["2027-01-01", "2025-08-15", "2028-11-01"]) {
      expect(liturgicalObligationLabel(day(iso)), iso).toBe(
        "Holy day of obligation (except in the Diocese of Honolulu)",
      );
    }
    // Christmas and the Immaculate Conception keep the plain label.
    expect(liturgicalObligationLabel(day("2026-12-08"))).toBe("Holy day of obligation");
  });

  it("keeps the Diocese of Honolulu's two holy days in Hawaii", () => {
    expect(isHawaiiTimeZone("Pacific/Honolulu")).toBe(true);
    expect(isHawaiiTimeZone("US/Hawaii")).toBe(true);
    // Names the platform knows another way: lower case, and the old abbreviation.
    expect(isHawaiiTimeZone("HST")).toBe(true);
    expect(isHawaiiTimeZone("pacific/honolulu")).toBe(true);
    expect(countryFromTimeZone("america/new_york")).toBe("US");
    expect(isHawaiiTimeZone("America/Los_Angeles")).toBe(false);
    const label = liturgicalObligationLabel(day("2027-01-01"), { hawaii: true });
    expect(label).toBe("Not a holy day of obligation in the Diocese of Honolulu");
    expect(liturgicalObligationLabel(day("2026-12-25"), { hawaii: true })).toBe(
      "Holy day of obligation",
    );
  });
});
