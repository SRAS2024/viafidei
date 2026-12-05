/**
 * Parishes near me: one unit for the whole list, decided once for the reader as the website
 * decides (src/lib/content-shared/distance.ts). Before, each row chose by its parish's country
 * code, so a row without one (the Cathedral of Saint Patrick, New York) said "0.4 km away"
 * between rows saying "0.3 mi away".
 */
import { parishDistance, usesMiles } from "@/screens/distance";

describe("usesMiles (the website's rule)", () => {
  it("English with a US region reads miles; kilometres everywhere else", () => {
    expect(usesMiles("en", ["en-US"])).toBe(true);
    expect(usesMiles("en", ["en-GB"])).toBe(false);
    expect(usesMiles("en", ["en-AU", "en-US"])).toBe(false);
    expect(usesMiles("en", ["en-LR"])).toBe(true);
  });

  it("the region comes from the phone's first language, not a fallback further down", () => {
    expect(usesMiles("en", ["ja-JP", "en-US"])).toBe(false);
    expect(usesMiles("en", ["en", "en-GB"])).toBe(false);
    expect(usesMiles("en", ["en_US"])).toBe(true);
    expect(usesMiles("en", ["zh-Hans-CN"])).toBe(false);
  });

  it("English without any region keeps English's likely region (miles)", () => {
    expect(usesMiles("en", [])).toBe(true);
    expect(usesMiles("en", ["en"])).toBe(true);
  });

  it("every other app language reads kilometres, even in the United States", () => {
    for (const l of ["es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"] as const) {
      expect(usesMiles(l, ["es-US"])).toBe(false);
    }
  });
});

describe("parishDistance", () => {
  const cathedral = { distanceKm: 0.4, distanceMiles: 0.2, countryCode: null };
  const malachy = { distanceKm: 0.5, distanceMiles: 0.3, countryCode: "US" };

  it("one list never mixes miles and kilometres, whatever each parish's country code", () => {
    expect([cathedral, malachy].map((p) => parishDistance(p, true)?.unit)).toEqual(["mi", "mi"]);
    expect([cathedral, malachy].map((p) => parishDistance(p, false)?.unit)).toEqual(["km", "km"]);
  });

  it("uses the API's own miles, else converts the kilometres", () => {
    expect(parishDistance(cathedral, true)).toEqual({ unit: "mi", n: 0.2 });
    expect(parishDistance({ distanceKm: 0.4 }, true)).toEqual({ unit: "mi", n: 0.2 });
    expect(parishDistance({ distanceKm: 12.5 }, true)).toEqual({ unit: "mi", n: 7.8 });
    expect(parishDistance(cathedral, false)).toEqual({ unit: "km", n: 0.4 });
  });

  it("no distance, no words", () => {
    expect(parishDistance({}, true)).toBeNull();
  });
});
