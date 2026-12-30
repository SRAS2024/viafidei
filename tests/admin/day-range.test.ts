/** The days an admin picks in a filter are days in the admin's own time zone. */
import { describe, expect, it } from "vitest";

import { dayRange, isDay, knownZone } from "@/lib/admin/day-range";

const iso = (range: { from?: Date; before?: Date }) => [
  range.from?.toISOString(),
  range.before?.toISOString(),
];
const HOUR = 60 * 60_000;

describe("dayRange", () => {
  it("runs from the beginning of the first day to the end of the last, in the zone", () => {
    expect(iso(dayRange("2026-12-24", "2026-12-25", "America/Denver"))).toEqual([
      "2026-12-24T07:00:00.000Z",
      "2026-12-26T07:00:00.000Z",
    ]);
    expect(iso(dayRange("2026-12-24", "2026-12-24", "Asia/Manila"))).toEqual([
      "2026-12-23T16:00:00.000Z",
      "2026-12-24T16:00:00.000Z",
    ]);
    expect(iso(dayRange("2026-12-31", "2026-12-31", "UTC"))).toEqual([
      "2026-12-31T00:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
    ]);
  });

  it("gives the days the clocks change their true length", () => {
    const hours = (day: string) => {
      const range = dayRange(day, day, "America/Denver");
      return (range.before!.getTime() - range.from!.getTime()) / HOUR;
    };
    expect(hours("2026-03-07")).toBe(24);
    expect(hours("2026-03-08")).toBe(23);
    expect(hours("2026-11-01")).toBe(25);
  });

  it("leaves out an end that was not given, or is no day", () => {
    expect(dayRange(undefined, undefined, "UTC")).toEqual({});
    expect(dayRange("yesterday", "2026-02-30", "UTC")).toEqual({});
    expect(iso(dayRange("2026-02-28", undefined, "UTC"))).toEqual([
      "2026-02-28T00:00:00.000Z",
      undefined,
    ]);
  });
});

describe("isDay and knownZone", () => {
  it("take real days and real zones only", () => {
    expect(["2026-02-28", "2028-02-29"].every(isDay)).toBe(true);
    expect(["2026-02-29", "2026-13-01", "26-1-1", "", "2026-12-24T00:00"].some(isDay)).toBe(false);
    expect(knownZone("America/New_York")).toBe("America/New_York");
    for (const other of [undefined, "", "Mars/Olympus", "<b>"]) {
      expect(knownZone(other)).toBe("UTC");
    }
  });
});
