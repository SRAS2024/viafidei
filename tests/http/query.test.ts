/** Whole numbers named in an address, as the database can use them. */
import { describe, expect, it } from "vitest";

import { wholeNumberParam } from "@/lib/http/query";

const page = (raw: string | null) => wholeNumberParam(raw, { fallback: 20, min: 1, max: 100 });

describe("a number in an address", () => {
  it.each([
    ["5", 5],
    ["5.9", 5],
    ["1e30", 100],
    ["Infinity", 100],
    ["-3", 1],
    ["-Infinity", 1],
    ["0", 20],
    ["0.4", 20],
    ["NaN", 20],
    ["many", 20],
    ["", 20],
    [null, 20],
  ])("%j is read as %d", (raw, n) => {
    expect(page(raw)).toBe(n);
  });
});
