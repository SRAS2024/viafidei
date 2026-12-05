import { describe, expect, it } from "vitest";

// The suite runs in one time zone whatever the machine's (vitest.config.ts): UTC, or the
// zone VITEST_TZ names. A test that passed in the Mac's America/New_York and failed in
// CI's UTC (2026-12-05: the calendar took its region from the machine) cannot come back.

const EXPECTED = process.env.VITEST_TZ || "UTC";

describe("the test run's time zone", () => {
  it("is the pinned one, not the machine's", () => {
    expect(process.env.TZ).toBe(EXPECTED);
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
      new Intl.DateTimeFormat("en", { timeZone: EXPECTED }).resolvedOptions().timeZone,
    );
  });

  it("is what local dates are read in", () => {
    const local = new Date(2026, 0, 15, 12, 0);
    const inZone = new Intl.DateTimeFormat("en-CA", {
      timeZone: EXPECTED,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(local);
    expect(inZone).toBe("2026-01-15, 12:00");
    if (EXPECTED === "UTC") expect(local.getTimezoneOffset()).toBe(0);
  });
});
