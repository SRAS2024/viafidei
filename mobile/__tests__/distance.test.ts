/**
 * Parishes near me: one unit for the whole list, decided once for the reader as the website
 * decides (src/lib/content-shared/distance.ts). Before, each row chose by its parish's country
 * code, so a row without one (the Cathedral of Saint Patrick, New York) said "0.4 km away"
 * between rows saying "0.3 mi away".
 */
import { SUPPORTED_LOCALES, translatorFor, type Locale } from "@/i18n";
import { distanceLabel, parishDistance, usesMiles, widenedLine } from "@/screens/distance";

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

describe('how far "Use my location" had to look (1.4: it said kilometres over a list in miles)', () => {
  const plain = (text: string | null) => text?.replace(/[\u00a0\u202f]/g, " ");
  const line = (locale: Locale, radiusKm: number | null, miles = false) =>
    plain(widenedLine(translatorFor(locale), { radiusKm, widened: true }, miles));

  it("is in the unit of the distances under it; miles are rounded as people say them", () => {
    expect(line("en", 240, true)).toBe("None were close by, so the search widened to 150 mi.");
    expect(line("en", 800, true)).toBe("None were close by, so the search widened to 500 mi.");
    expect(line("en", 240)).toBe("None were close by, so the search widened to 240 km.");
    expect(line("de", 240)).toBe(
      "In der Nähe war keine, daher wurde die Suche auf 240 km erweitert.",
    );
    expect(line("ko", 240)).toBe("가까운 곳에 없어 검색 범위를 240km로 넓혔습니다.");
    expect(line("zh", 240)).toBe("附近没有，因此搜索范围已扩大到 240 公里。");
  });

  it("past the widest circle it names that circle, and says these are the nearest anywhere", () => {
    expect(line("en", null, true)).toBe("None were within 500 mi; these are the nearest anywhere.");
    expect(line("fr", null)).toBe("Aucune à moins de 800 km ; voici les plus proches.");
  });

  it("says nothing when the search did not have to widen", () => {
    expect(widenedLine(translatorFor("en"), { radiusKm: 80, widened: false }, true)).toBeNull();
  });

  it.each(SUPPORTED_LOCALES)("%s: the figure and its unit are put in, held on one line", (l) => {
    const t = translatorFor(l);
    for (const radiusKm of [240, 800, null]) {
      const said = widenedLine(t, { radiusKm, widened: true }, false)!;
      expect(said).toContain(distanceLabel(t, { unit: "km", n: radiusKm ?? 800 }));
      expect(said).not.toMatch(/[{}]| (?:km|mi|公里)/u);
    }
  });
});
