/** The dates a request may name: the ones the calendar covers, whatever form they come in. */
import { describe, expect, it } from "vitest";

import { calendarDate, calendarDateTime } from "@/lib/data/calendar-date";

describe("a calendar date", () => {
  it.each(["1970-01-01", "2026-12-12", "2028-02-29", "2099-12-31"])("takes %s", (day) => {
    const midnight = new Date(`${day}T00:00:00.000Z`);
    expect(calendarDate.parse(day)).toEqual(midnight);
    expect(calendarDateTime.parse(midnight.toISOString())).toEqual(midnight);
  });

  it.each(["1969-12-31", "2100-01-01", "0001-01-01", "9999-12-31", "2026-02-29", "2026-13-01"])(
    "refuses %s",
    (day) => {
      expect(calendarDate.safeParse(day).success).toBe(false);
      expect(calendarDateTime.safeParse(`${day}T00:00:00.000Z`).success).toBe(false);
    },
  );

  it("refuses what is no date at all", () => {
    for (const value of ["", "today", "2026-12-12T00:00:00Z", null, 20261212, {}]) {
      expect(calendarDate.safeParse(value).success).toBe(false);
    }
    for (const value of ["", "today", "2026-12-12", null, 0]) {
      expect(calendarDateTime.safeParse(value).success).toBe(false);
    }
  });
});
