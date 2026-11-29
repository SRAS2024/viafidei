import { describe, expect, it } from "vitest";

import { buildReadingsView, calendarFromParam } from "@/app/liturgy/readings/readings-view";
import {
  countryFromTimeZone,
  KNOWN_COUNTRIES,
  regionFor,
  TZDB_VERSION,
} from "@/lib/content-shared/calendar/region";
import { civilDate } from "@/lib/content-shared/liturgical-calendar";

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
    expect(countryFromTimeZone("Mars/Olympus")).toBeNull();
    expect(KNOWN_COUNTRIES.length).toBeGreaterThan(230);
  });

  it("lets a chosen country win, and says where the answer came from", () => {
    expect(regionFor("ph", "America/New_York")).toEqual({ country: "PH", source: "chosen" });
    expect(regionFor(null, "Europe/Athens")).toEqual({ country: "GR", source: "timeZone" });
    expect(regionFor("ZZ", "Etc/UTC")).toEqual({ country: null, source: "default" });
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

  it("offers no United States Thursday-provinces Mass", () => {
    const view = buildReadingsView(civilDate("2026-05-14"), {
      calendar: { calendar: "roman-general" },
    });
    expect(view.title).toMatch(/Ascension/);
    expect(view.masses.some((m) => m.variant === "ascension-thursday")).toBe(false);
  });
});
