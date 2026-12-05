/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";

// The component tests run in jsdom: the same pinned zone holds there (vitest.config.ts).

describe("the test run's time zone, in jsdom", () => {
  it("is the pinned one, not the machine's", () => {
    const expected = process.env.VITEST_TZ || "UTC";
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
      new Intl.DateTimeFormat("en", { timeZone: expected }).resolvedOptions().timeZone,
    );
  });
});
