import { describe, expect, it } from "vitest";

import { judgePair, namesAgree } from "@/lib/parish-verification/duplicates";

const row = (over: Partial<Parameters<typeof judgePair>[0]> = {}) => ({
  id: "v",
  slug: "v",
  title: "Christ the King Catholic Church",
  designation: "parish",
  latitude: 30.3,
  longitude: -81.6,
  ...over,
});

describe("judgePair (report only; nothing is retired)", () => {
  it("calls the same name, kind and rite within 250 m likely the same church", () => {
    const j = judgePair(row(), row({ id: "o", title: "Christ the King", latitude: 30.3005 }));
    expect(j).toMatchObject({ verdict: "likely-same-church", reasons: [] });
  });

  it("keeps a chapel, an Eastern Catholic community, another name or a far row apart", () => {
    expect(judgePair(row(), row({ id: "o", designation: "chapel" })).verdict).toBe(
      "probably-different-church",
    );
    expect(
      judgePair(row(), row({ id: "o", title: "Saint Maron Maronite Catholic Church" })).reasons,
    ).toEqual(
      expect.arrayContaining(["different name", "different rite (Latin / Eastern Catholic)"]),
    );
    expect(judgePair(row(), row({ id: "o", title: "Holy Family" })).verdict).toBe(
      "probably-different-church",
    );
    expect(judgePair(row(), row({ id: "o", latitude: 30.31 })).reasons).toContain("1112 m apart");
    expect(judgePair(row(), row({ id: "o", latitude: null })).verdict).toBe(
      "probably-different-church",
    );
  });

  it("compares names folded and by their words", () => {
    expect(namesAgree("St. Mary's Church", "Saint Mary")).toBe(true);
    expect(namesAgree("St. Mary", "St. Mary Magdalene")).toBe(true);
    expect(namesAgree("St. Mary", "Holy Family")).toBe(false);
  });
});
