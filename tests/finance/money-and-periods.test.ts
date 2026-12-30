import { describe, expect, it } from "vitest";

import { counted, usd, usdPlain } from "@/lib/finance/money";
import {
  bankDay,
  calendarDay,
  dayRange,
  easternStamp,
  easternWhen,
  monthLabel,
  monthRange,
  parseDay,
  yearRange,
} from "@/lib/finance/periods";

const iso = (range: { from: Date | null; to: Date | null }) => [
  range.from?.toISOString() ?? null,
  range.to?.toISOString() ?? null,
];

describe("money", () => {
  it("is written from whole cents, never divided", () => {
    expect([0, 5, 99, 100, 123456, 100000000, -500].map(usd)).toEqual([
      "$0.00",
      "$0.05",
      "$0.99",
      "$1.00",
      "$1,234.56",
      "$1,000,000.00",
      "-$5.00",
    ]);
    // Past the size at which dividing by 100 starts to round.
    expect(usd(900719925474099)).toBe("$9,007,199,254,740.99");
    expect([123456, -7, 0].map(usdPlain)).toEqual(["1234.56", "-0.07", "0.00"]);
    expect(() => usd(12.5)).toThrow();
  });

  it("counts in words", () => {
    expect([
      counted(1, "donation"),
      counted(1204, "donation"),
      counted(0, "entry", "entries"),
    ]).toEqual(["1 donation", "1,204 donations", "0 entries"]);
  });
});

describe("Eastern days, months and years", () => {
  it("begin at midnight in New York, on both sides of a clock change", () => {
    expect(iso(monthRange(2026, 12))).toEqual([
      "2026-12-01T05:00:00.000Z",
      "2027-01-01T05:00:00.000Z",
    ]);
    // March 2026 begins in winter time and ends in summer time.
    expect(iso(monthRange(2026, 3))).toEqual([
      "2026-03-01T05:00:00.000Z",
      "2026-04-01T04:00:00.000Z",
    ]);
    expect(iso(monthRange(2026, 11))).toEqual([
      "2026-11-01T04:00:00.000Z",
      "2026-12-01T05:00:00.000Z",
    ]);
    expect(iso(yearRange(2026))).toEqual(["2026-01-01T05:00:00.000Z", "2027-01-01T05:00:00.000Z"]);
  });

  it("put a gift made late on the 31st in that month, though it is already the 1st in UTC", () => {
    const late = new Date("2027-01-01T03:30:00Z");
    expect(calendarDay(late)).toEqual({ year: 2026, month: 12, day: 31 });
    expect(easternStamp(late)).toBe("2026-12-31 22:30");
    expect(easternWhen(late, late)).toBe("Dec 31, 10:30 PM");
    expect(easternWhen(late, new Date("2027-01-02T00:00:00Z"))).toBe("Dec 31, 2026, 10:30 PM");
  });

  it("read a typed day, both ends included, and nothing that is not one", () => {
    expect(iso(dayRange(parseDay("2026-03-08"), parseDay("2026-03-08")))).toEqual([
      "2026-03-08T05:00:00.000Z",
      // The day the clocks go forward has 23 hours.
      "2026-03-09T04:00:00.000Z",
    ]);
    expect(iso(dayRange(null, parseDay("2026-12-31")))).toEqual([null, "2027-01-01T05:00:00.000Z"]);
    for (const wrong of ["", null, "2026-02-30", "2026-13-01", "12/03/2026", "1999-01-01", "x"]) {
      expect(parseDay(wrong)).toBeNull();
    }
  });

  it("name a month, and a deposit's day as Stripe names it", () => {
    expect(monthLabel(2026, 1)).toBe("January 2026");
    // Stripe writes the day a deposit is due as midnight UTC, still the day before in New York.
    const due = new Date("2026-12-05T00:00:00Z");
    expect(bankDay(due, due)).toBe("Dec 5");
  });
});
