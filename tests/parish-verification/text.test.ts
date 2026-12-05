import { describe, expect, it } from "vitest";

import { cleanPhone, decodeHtmlEntities, isAggregatorSite } from "@/lib/parish-verification/text";

describe("decodeHtmlEntities", () => {
  it("decodes named, numeric and double-encoded entities", () => {
    expect(decodeHtmlEntities("(302) 652&ndash;0743")).toBe("(302) 652–0743");
    expect(decodeHtmlEntities("St. Mary&rsquo;s&nbsp;Church")).toBe("St. Mary’s Church");
    expect(decodeHtmlEntities("A &amp;mdash; B &#8211; C &#x2014; D")).toBe("A — B – C — D");
    expect(decodeHtmlEntities("&unknown; stays")).toBe("&unknown; stays");
  });
});

describe("cleanPhone", () => {
  it("writes dashes as hyphens and refuses what is no number", () => {
    expect(cleanPhone("(302) 652&ndash;0743")).toBe("(302) 652-0743");
    expect(cleanPhone("call us")).toBeNull();
    expect(cleanPhone(null)).toBeNull();
  });
});

describe("isAggregatorSite", () => {
  it("knows directories that are not a parish's own site", () => {
    expect(isAggregatorSite("https://www.catholicmasses.org/church/x")).toBe(true);
    expect(isAggregatorSite("https://masstimes.org/x")).toBe(true);
    expect(isAggregatorSite("https://www.stmaryparish.org/")).toBe(false);
    expect(isAggregatorSite("not a url")).toBe(false);
  });
});

describe("street rules", () => {
  it("knows a street from a name, a post-office box or an intersection", async () => {
    const { isStreetAddress } = await import("@/lib/parish-verification/text");
    expect(isStreetAddress("4103 Prices Distillery Road")).toBe(true);
    expect(isStreetAddress("S-4737 Lake Shore Rd")).toBe(true);
    expect(isStreetAddress("PO Box 186")).toBe(false);
    expect(isStreetAddress("St. Ignatius Loyola (Ijamsville)")).toBe(false);
    expect(isStreetAddress("100th & Coastal Hwy.")).toBe(false);
    expect(isStreetAddress("6th and West Streets")).toBe(false);
  });

  it("replaces a numbered street we hold only with the same street", async () => {
    const { mayReplaceStreet } = await import("@/lib/parish-verification/text");
    expect(mayReplaceStreet("3165 Paulskirk Drive", "3175 Paulskirk Drive")).toBe(true);
    expect(mayReplaceStreet("108 South 1st Street", "106 So. First Street")).toBe(true);
    expect(mayReplaceStreet("928 Turkey Point Road", "928 Turkey Pt Rd.")).toBe(true);
    expect(mayReplaceStreet("18601 U.S. 169", "18601 US-169")).toBe(true);
    expect(mayReplaceStreet("3901 M 65", "3900 M-65")).toBe(true);
    expect(mayReplaceStreet("1061 Castle Hill Avenue", "2158 Watson Avenue")).toBe(false);
    expect(mayReplaceStreet("805 Wayne Avenue", "824 Pershing Drive")).toBe(false);
    // A street we hold without a number is a guess, and may be replaced.
    expect(mayReplaceStreet("Bennett Road", "6320 Bennett Road")).toBe(true);
    // A guessed street is replaced only by the same street (one listing naming another is not enough).
    expect(mayReplaceStreet("2nd Street", "207 Nichols")).toBe(false);
    expect(mayReplaceStreet("Avenue S", "1950 Batchelder Street")).toBe(false);
    // East/West and the street's type count.
    expect(mayReplaceStreet("223 East Summit Avenue", "223 West Summit Avenue")).toBe(false);
    expect(mayReplaceStreet("2188 West Nicholson Hill Road", "2188 W Nicholson Hill")).toBe(true);
    expect(mayReplaceStreet(null, "PO Box 186")).toBe(false);
  });

  it("knows another house number on the street we hold (review 2026-12-05)", async () => {
    const { houseNumberChanged } = await import("@/lib/parish-verification/text");
    expect(houseNumberChanged("35 New Road", "33 New Rd.")).toBe(true);
    expect(houseNumberChanged("11301 Academy Road", "11321 Academy Road Phila.")).toBe(true);
    expect(houseNumberChanged("45-05 245th Street", "45-14 245th Street")).toBe(true);
    expect(houseNumberChanged("1500 Marian Road", "1500 Marian Rd.")).toBe(false);
    expect(houseNumberChanged("12A Main Street", "12a Main St.")).toBe(false);
    // A street we held without a number gains one: no change of number.
    expect(houseNumberChanged("Exeter Street", "215 Exeter Street")).toBe(false);
    expect(houseNumberChanged("2nd Street", "12 2nd Street")).toBe(false);
    expect(houseNumberChanged(null, "12 Main Street")).toBe(false);
  });

  it("keeps our fuller street when the official line shortens it", async () => {
    const { storedStreetLine } = await import("@/lib/parish-verification/text");
    expect(storedStreetLine("1114 Willow Street", "1114 Willow")).toBe("1114 Willow Street");
    expect(storedStreetLine("8510 South Zarzamora Street", "8510 S. Zarzamora")).toBe(
      "8510 South Zarzamora Street",
    );
    expect(storedStreetLine("31-30 61st Street", "31-30 61 Street")).toBe("31-30 61st Street");
    // A street we held without a number takes the official number.
    expect(storedStreetLine("South Flores Street", "4415 S. Flores")).toBe(
      "4415 South Flores Street",
    );
    // The official line when it says as much or more, or when we hold nothing.
    expect(storedStreetLine("1500 Marian Road", "1500 Marian Rd.")).toBe("1500 Marian Rd.");
    expect(storedStreetLine("Broad Street", "100 Broad St.")).toBe("100 Broad St.");
    expect(storedStreetLine(null, "12 Main St.")).toBe("12 Main St.");
    expect(storedStreetLine("12 Main", "12 Main Street")).toBe("12 Main Street");
  });

  it("names a parish only when every word of its name is on the page", async () => {
    const { pageNamesParish } = await import("@/lib/parish-verification/text");
    const page = "<title>Saint Michael the Archangel Church &#8211; Levittown</title>";
    expect(pageNamesParish(page, "The Church of Saint Michael the Archangel")).toBe(true);
    expect(pageNamesParish(page, "Saint Michael")).toBe(true);
    // One shared word is not enough.
    expect(pageNamesParish(page, "Saint Michael Catholic Church of the Holy Spirit")).toBe(false);
    expect(pageNamesParish("<h1>Señor Santo Niño de Cebú</h1>", "Senor Santo Nino de Cebu")).toBe(
      true,
    );
    expect(pageNamesParish(page, "St. Jo")).toBe(false);
    expect(pageNamesParish("<p>Rosemary Lane Chapel</p>", "Saint Mary")).toBe(false);
  });
});
