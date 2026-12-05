import { describe, expect, it } from "vitest";

import { ROMAN_ENGINES } from "@/lib/content-shared/calendar/registry";
import {
  keyMapEntry,
  lectionaryEntry,
  lookupLectionary,
  type SundayCycle,
  type WeekdayCycle,
} from "@/lib/content-shared/lectionary/index";
import { resolveLiturgicalDay } from "@/lib/content-shared/liturgical-calendar";

// Every day of every Latin calendar from 1970 to 2099 must get the readings of its own
// Lectionary formulary for its own year, or (on a national celebration whose readings
// these tables do not hold) the deliberate national-readings note. Never another
// year's or another day's readings, and never nothing.

type Problem = string;

function sweep(calendar: (typeof ROMAN_ENGINES)[number]): { days: number; problems: Problem[] } {
  const problems: Problem[] = [];
  const seen = new Set<string>();
  const report = (id: string, iso: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    problems.push(`${id} (first on ${iso})`);
  };
  let days = 0;
  const cursor = new Date(Date.UTC(1970, 0, 1));
  while (cursor.getUTCFullYear() <= 2099) {
    days += 1;
    const iso = cursor.toISOString().slice(0, 10);
    const day = resolveLiturgicalDay(cursor, { calendar });
    const mode = day.sanctoral?.readings;
    if (mode !== "national") {
      const cycles = {
        sundayCycle: day.sundayCycle as SundayCycle,
        weekdayCycle: day.weekdayCycle as WeekdayCycle,
      };
      const keys = new Set([day.lectionaryKey]);
      // A memorial that owns half its Mass reads the weekday for the other half.
      if (mode === "proper-gospel" || mode === "proper-first") keys.add(day.temporalKey);
      for (const key of keys) {
        const row = keyMapEntry(key, cycles.sundayCycle);
        const found = lookupLectionary(key, cycles);
        if (!row || !found || found.sections.length === 0) {
          report(`${key}: no readings`, iso);
          continue;
        }
        // The fallback in keyMapEntry must never hand a day another year's row.
        if (row.cycle !== null && row.cycle !== cycles.sundayCycle) {
          report(`${key}: Year ${cycles.sundayCycle} mapped to the Year ${row.cycle} row`, iso);
        }
        if (found.cycle !== null && found.cycle !== cycles.sundayCycle) {
          report(
            `${key}: Year ${cycles.sundayCycle} reads #${found.number} (Year ${found.cycle})`,
            iso,
          );
        }
        // Every other Mass the day offers (vigil, night, dawn, procession...) resolves too.
        for (const mass of found.masses) {
          if (mass.variant === null) continue;
          const other = lookupLectionary(key, { ...cycles, variant: mass.variant });
          if (!other || other.sections.length === 0)
            report(`${key}/${mass.variant}: no readings`, iso);
        }
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { days, problems };
}

describe("Lectionary sweep 1970-2099", () => {
  it.each(ROMAN_ENGINES.map((c) => [c]))(
    "%s: every day has its own year's readings",
    (calendar) => {
      const { days, problems } = sweep(calendar);
      expect(days).toBe(47482);
      expect(problems).toEqual([]);
    },
  );

  it("each Sunday in Ordinary Time reads its own formulary in Years A, B and C", () => {
    // The Lectionary numbers the 2nd-33rd Sundays three to a Sunday: #64 is the 2nd
    // Sunday, Year A. Several of these once fell back to another year's readings.
    for (let week = 2; week <= 33; week += 1) {
      (["A", "B", "C"] as const).forEach((cycle, i) => {
        const number = String(64 + 3 * (week - 2) + i);
        const found = lookupLectionary(`ordinary-${week}-sunday`, { sundayCycle: cycle });
        expect(found?.number, `ordinary-${week}-sunday ${cycle}`).toBe(number);
        expect(lectionaryEntry(number)?.label).toMatch(
          new RegExp(`^${week}(st|nd|rd|th) Sunday in Ordinary Time - ${cycle}\\b`),
        );
      });
    }
  });

  it.each([
    ["2028-06-18", "roman-general", "93"],
    ["2028-07-02", "roman-us", "99"],
    ["2028-11-12", "roman-us", "156"],
    ["2029-06-10", "roman-us", "88"],
    ["2030-02-24", "roman-us", "80"],
    ["2030-03-03", "roman-general", "83"],
  ] as const)("%s (%s) reads #%s", (iso, calendar, number) => {
    const day = resolveLiturgicalDay(new Date(`${iso}T00:00:00Z`), { calendar });
    const found = lookupLectionary(day.lectionaryKey, {
      sundayCycle: day.sundayCycle as SundayCycle,
      weekdayCycle: day.weekdayCycle as WeekdayCycle,
    });
    expect(found?.number).toBe(number);
  });
});
