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
