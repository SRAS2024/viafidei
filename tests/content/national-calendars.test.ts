import { describe, expect, it } from "vitest";

import { buildReadingsView, calendarFromParam } from "@/app/liturgy/readings/readings-view";
import { resolveDayReadings } from "@/lib/content-shared/lectionary";
import { ROMAN_ENGINES } from "@/lib/content-shared/calendar/registry";
import {
  CALENDAR_PARAMS,
  eveningMass,
  NATIONAL_READINGS_NOTE,
  resolveLiturgicalDay,
  type LiturgicalCalendarId,
} from "@/lib/content-shared/liturgical-calendar";

// Each national calendar checked against the dates its own conference prints (sources
// in the comments of CALENDAR_RULES and NATIONAL_SANCTORAL, and in the calendars lane's
// discovery/latin-national-*.md notes).

const D = (iso: string) => new Date(`${iso}T00:00:00Z`);
const day = (calendar: LiturgicalCalendarId, iso: string) =>
  resolveLiturgicalDay(D(iso), { calendar });
const named = (calendar: LiturgicalCalendarId, iso: string) => day(calendar, iso).celebration;

describe("Canada (CCCB Ordo 2026-2027)", () => {
  const CA = "roman-ca";

  it("keeps the Epiphany, the Ascension and Corpus Christi on Sundays", () => {
    expect(named(CA, "2027-01-03")).toMatch(/Epiphany/);
    expect(named(CA, "2027-01-10")).toMatch(/Baptism/);
    expect(named(CA, "2027-05-09")).toMatch(/Ascension/);
    expect(named(CA, "2027-05-06")).toMatch(/François de Laval/);
    expect(named(CA, "2027-05-30")).toMatch(/Body and Blood/);
    // 2024: the Epiphany on Sunday 7 January, the Baptism on Monday 8 (Ordo 2023-2024).
    expect(named(CA, "2024-01-07")).toMatch(/Epiphany/);
    expect(named(CA, "2024-01-08")).toMatch(/Baptism/);
  });

  it("has its own saints, and the Sunday wins over a feast", () => {
    expect(named(CA, "2027-01-07")).toBe("Saint André Bessette, Religious");
    expect(day(CA, "2027-01-07").rank).toBe("MEMORIAL");
    expect(named(CA, "2027-04-17")).toBe("Saint Kateri Tekakwitha, Virgin");
    expect(named(CA, "2027-07-14")).not.toMatch(/Kateri/);
    expect(day(CA, "2027-07-26").rank).toBe("FEAST");
    expect(named(CA, "2027-10-16")).toBe("Saint Marguerite d'Youville, Religious");
    expect(named(CA, "2026-09-26")).toMatch(/Brébeuf/);
    expect(day(CA, "2027-09-26").isSunday).toBe(true);
    expect(named(CA, "2027-09-26")).not.toMatch(/Brébeuf/);
    // No United States propers.
    expect(named(CA, "2027-01-04")).not.toMatch(/Seton/);
  });

  it("has two weekday holy days of obligation", () => {
    expect(day(CA, "2027-01-01").isHolyDayOfObligation).toBe(true);
    expect(day(CA, "2026-12-25").isHolyDayOfObligation).toBe(true);
    expect(day(CA, "2027-12-08").isHolyDayOfObligation).toBe(false);
    expect(day(CA, "2026-08-15").isHolyDayOfObligation).toBe(false);
  });
});

describe("England and Wales (CBCEW)", () => {
  const EN = "roman-gb-eng";
  const WA = "roman-gb-wls";

  it("keeps the Epiphany on 6 January, or the Sunday next to a Saturday or Monday", () => {
    expect(named(EN, "2027-01-06")).toMatch(/Epiphany/);
    expect(named(EN, "2024-01-07")).toMatch(/Epiphany/); // 6 January 2024 was a Saturday
    expect(named(EN, "2025-01-05")).toMatch(/Epiphany/); // 6 January 2025 was a Monday
    expect(named(EN, "2025-01-06")).not.toMatch(/Epiphany of the Lord$/);
  });

  it("keeps the Ascension on Thursday and Corpus Christi on Sunday", () => {
    expect(named(EN, "2027-05-06")).toMatch(/Ascension/);
    expect(named(EN, "2027-05-30")).toMatch(/Body and Blood/);
    expect(named(EN, "2027-05-20")).toBe("Our Lord Jesus Christ, the Eternal High Priest");
  });

  it("moves Peter and Paul, the Assumption and All Saints off a Saturday or Monday", () => {
    expect(named(EN, "2026-06-28")).toMatch(/Peter and Paul/);
    expect(named(EN, "2026-08-16")).toMatch(/Assumption/);
    expect(named(EN, "2027-06-29")).toMatch(/Peter and Paul/);
    expect(named(EN, "2027-08-15")).toMatch(/Assumption/);
    expect(named(EN, "2027-10-31")).toMatch(/All Saints/);
    expect(named(EN, "2027-11-01")).not.toMatch(/All Saints/);
  });

  it("has England's and Wales's own saints", () => {
    expect(named(EN, "2027-04-23")).toBe("Saint George, Martyr, Patron of England");
    expect(day(EN, "2027-04-23").rank).toBe("SOLEMNITY");
    expect(day(EN, "2027-03-01").rank).toBe("FEAST");
    expect(day(WA, "2027-03-01").rank).toBe("SOLEMNITY");
    expect(named(WA, "2027-04-23")).not.toMatch(/George/);
    expect(named(EN, "2027-09-03")).toMatch(/Gregory the Great/);
    expect(day(EN, "2027-09-03").rank).toBe("FEAST");
    expect(named(WA, "2027-11-08")).toBe("All Saints of Wales");
    expect(named(EN, "2026-12-29")).toMatch(/Thomas Becket/);
  });

  it("has six holy days of obligation, the transferred ones on Sunday", () => {
    expect(day(EN, "2027-01-06").isHolyDayOfObligation).toBe(true);
    expect(day(EN, "2027-05-06").isHolyDayOfObligation).toBe(true);
    expect(day(EN, "2027-06-29").isHolyDayOfObligation).toBe(true);
    expect(day(EN, "2027-01-01").isHolyDayOfObligation).toBe(false);
    expect(day(EN, "2027-12-08").isHolyDayOfObligation).toBe(false);
  });

  it("reads no other day's readings for a national celebration", () => {
    expect(resolveDayReadings(day(EN, "2027-04-23"))).toBeNull();
    expect(resolveDayReadings(day(EN, "2027-04-22"))).not.toBeNull();
  });
});

describe("Ireland (ICBC National Proper, 2009)", () => {
  const IE = "roman-ie";

  it("keeps the Epiphany on 6 January and the Ascension and Corpus Christi on Sunday", () => {
    expect(named(IE, "2027-01-06")).toMatch(/Epiphany/);
    expect(named(IE, "2027-01-10")).toMatch(/Baptism/);
    expect(named(IE, "2027-05-09")).toMatch(/Ascension/);
    expect(named(IE, "2027-05-30")).toMatch(/Body and Blood/);
  });

  it("keeps Saint Patrick as a solemnity and holy day, and its own saints", () => {
    expect(named(IE, "2027-03-17")).toBe("Saint Patrick, Bishop, Principal Patron of Ireland");
    expect(day(IE, "2027-03-17").rank).toBe("SOLEMNITY");
    expect(day(IE, "2027-03-17").isHolyDayOfObligation).toBe(true);
    expect(day(IE, "2027-02-01").rank).toBe("FEAST");
    expect(named(IE, "2026-06-04")).toMatch(/Charles Lwanga/);
    // 2027: the Sacred Heart outranks it.
    expect(named(IE, "2027-06-04")).toMatch(/Sacred Heart/);
    expect(named(IE, "2027-06-03")).toBe("Saint Kevin, Abbot");
    expect(named(IE, "2026-11-06")).toBe("All the Saints of Ireland");
  });

  it("has its holy days of obligation", () => {
    expect(day(IE, "2027-01-06").isHolyDayOfObligation).toBe(true);
    expect(day(IE, "2027-12-08").isHolyDayOfObligation).toBe(true);
    expect(day(IE, "2027-11-01").isHolyDayOfObligation).toBe(true);
    expect(day(IE, "2027-01-01").isHolyDayOfObligation).toBe(false);
  });

  it("offers the evening Mass before Saint Patrick", () => {
    expect(eveningMass(D("2027-03-16"), { calendar: IE })?.next.celebration).toMatch(/Patrick/);
  });
});

describe("Australia (ACBC; Liturgy Brisbane 2026 and 2027)", () => {
  const AU = "roman-au";

  it("keeps the Epiphany, the Ascension and Corpus Christi on Sundays", () => {
    expect(named(AU, "2027-01-03")).toMatch(/Epiphany/);
    expect(named(AU, "2027-05-09")).toMatch(/Ascension/);
    expect(named(AU, "2027-05-30")).toMatch(/Body and Blood/);
  });

  it("has its own solemnities and saints", () => {
    expect(named(AU, "2027-05-24")).toBe("Our Lady, Help of Christians");
    expect(day(AU, "2027-05-24").rank).toBe("SOLEMNITY");
    // 24 May 2026 is Pentecost: Monday 25 May.
    expect(named(AU, "2026-05-25")).toBe("Our Lady, Help of Christians");
    // A Sunday in Ordinary Time gives way to Saint Mary of the Cross (2027).
    expect(named(AU, "2027-08-08")).toMatch(/Mary of the Cross/);
    expect(named(AU, "2027-04-26")).toBe("Saint Mark, Evangelist");
    expect(named(AU, "2027-04-28")).toBe("Saint Peter Chanel, Priest and Martyr");
    expect(named(AU, "2027-08-03")).toBe("Saint Dominic, Priest");
    expect(day(AU, "2027-03-17").rank).toBe("SOLEMNITY");
    expect(named(AU, "2027-01-26")).not.toMatch(/Timothy/);
  });

  it("has two weekday holy days of obligation", () => {
    expect(day(AU, "2026-08-15").isHolyDayOfObligation).toBe(true);
    expect(day(AU, "2026-12-25").isHolyDayOfObligation).toBe(true);
    expect(day(AU, "2027-01-01").isHolyDayOfObligation).toBe(false);
    expect(day(AU, "2027-11-01").isHolyDayOfObligation).toBe(false);
  });
});

describe("the Philippines (CBCP complementary norms)", () => {
  const PH = "roman-ph";

  it("keeps the Epiphany, the Ascension and Corpus Christi on Sundays", () => {
    expect(named(PH, "2027-01-03")).toMatch(/Epiphany/);
    expect(named(PH, "2027-05-09")).toMatch(/Ascension/);
    expect(named(PH, "2027-05-30")).toMatch(/Body and Blood/);
  });

  it("has three weekday holy days of obligation", () => {
    expect(day(PH, "2027-01-01").isHolyDayOfObligation).toBe(true);
    expect(day(PH, "2027-12-08").isHolyDayOfObligation).toBe(true);
    expect(day(PH, "2026-12-25").isHolyDayOfObligation).toBe(true);
    expect(day(PH, "2026-08-15").isHolyDayOfObligation).toBe(false);
  });
});

describe("readings in a national calendar", () => {
  it("shows no other day's readings for a national celebration, and says why", () => {
    const view = buildReadingsView(D("2027-04-23"), {
      calendar: calendarFromParam(undefined, "gb-eng"),
    });
    expect(view.title).toMatch(/Saint George/);
    expect(view.sections).toEqual([]);
    expect(view.massNote).toBe(NATIONAL_READINGS_NOTE);
    expect(view.hasText).toBe(false);
    // Stored US readings and USCCB's page belong to another day.
    expect(view.sourceUrl).toBe("");
  });

  it("keeps the calendar in every address it hands on", () => {
    const view = buildReadingsView(D("2027-03-16"), {
      calendar: calendarFromParam(undefined, "ie"),
    });
    expect(view.eveningHref).toContain("calendar=ie");
    expect(view.masses.every((m) => m.href.includes("calendar=ie"))).toBe(true);
    // A memorial keeps the weekday's readings.
    const kevin = buildReadingsView(D("2027-06-03"), {
      calendar: calendarFromParam(undefined, "ie"),
    });
    expect(kevin.title).toMatch(/Kevin/);
    expect(kevin.sections.length).toBeGreaterThan(0);
  });

  it("knows no calendar it does not compute", () => {
    expect(calendarFromParam(undefined, "xx")).toBeUndefined();
    expect(calendarFromParam(undefined, "us")).toBeUndefined();
  });
});

describe("the calendar ids", () => {
  it("are the same in the registry and the engine", () => {
    expect([...ROMAN_ENGINES].sort()).toEqual(Object.keys(CALENDAR_PARAMS).sort());
  });
});
