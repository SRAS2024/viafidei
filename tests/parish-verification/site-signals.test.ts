/**
 * The signals besides the address (site-signals.ts), each on its own.
 */
import { describe, expect, it } from "vitest";

import {
  botChallenge,
  coordinatesOnPage,
  deadSiteReason,
  dioceseOnPage,
  emailAtSiteDomain,
  headingsText,
  MAP_RADIUS_M,
  mergedOrClosed,
  nameInHeadings,
  nearestMapPoint,
  phoneKey,
  phoneOnPage,
} from "@/lib/parish-verification/site-signals";

describe("phone", () => {
  it("matches the number however it is written, with or without a country code", () => {
    expect(phoneKey("(508) 865-5763")).toBe("088655763");
    expect(phoneOnPage("Office: 508.865.5763", "(508) 865-5763")).toBe(true);
    expect(phoneOnPage("Tel. +1 508 865 5763", "508-865-5763")).toBe(true);
    expect(phoneOnPage("tel. 75 742 32 79", "+48 75 742 32 79")).toBe(true);
    expect(phoneOnPage("Office: 508-865-5764", "(508) 865-5763")).toBe(false);
    expect(phoneOnPage("anything", null)).toBe(false);
    expect(phoneOnPage("123 4567", "123")).toBe(false);
  });
});

describe("name in the title or headings", () => {
  it("reads <title>, h1–h3 and og:site_name, not the body", () => {
    const html = `<title>Home | St. Brigid Parish</title><p>Saint Mary's school next door</p>`;
    expect(headingsText(html)).toContain("St. Brigid Parish");
    expect(nameInHeadings(html, "Saint Brigid Church")).toBe(true);
    expect(nameInHeadings("<p>St. Brigid</p><h1>Welcome</h1>", "Saint Brigid Church")).toBe(false);
    expect(
      nameInHeadings(
        `<meta property="og:site_name" content="Parafia św. Wojciecha">`,
        "Kościół pw. Świętego Wojciecha",
      ),
    ).toBe(true);
  });
});

describe("diocese", () => {
  it("needs the diocese's own name beside a word for diocese", () => {
    expect(dioceseOnPage("A parish of the Diocese of Orlando", "Diocese of Orlando")).toBe(true);
    expect(dioceseOnPage("Erzbistum München und Freising", "Erzbistum München und Freising")).toBe(
      true,
    );
    expect(dioceseOnPage("Orlando, Florida", "Diocese of Orlando")).toBe(false);
    expect(dioceseOnPage("Diocese of Orlando", null)).toBe(false);
  });
});

describe("map", () => {
  it("reads map links, embeds, JSON-LD geo and geo tags", () => {
    const html = `
      <a href="https://www.google.com/maps/@42.1934,-71.7612,17z">Map</a>
      <iframe src="https://www.google.com/maps/embed?pb=!1m18!2d-71.76!3d42.19!4f13"></iframe>
      <a href="https://www.openstreetmap.org/?mlat=42.1935&amp;mlon=-71.7610">OSM</a>
      <script type="application/ld+json">{"geo":{"latitude":"42.19340","longitude":"-71.76120"}}</script>
      <meta name="geo.position" content="42.1934;-71.7612">`;
    expect(coordinatesOnPage(html).length).toBeGreaterThanOrEqual(4);
    expect(nearestMapPoint(html, 42.1934, -71.7612)).toBeLessThan(50);
    expect(nearestMapPoint(html, 40.0, -70.0)).toBeGreaterThan(100_000);
    expect(nearestMapPoint(html, null, null)).toBeNull();
  });
});

describe("email at the site's domain", () => {
  it("counts the site's own domain or a subdomain, not a webmail address", () => {
    const url = "https://www.stbrigidparish.org/contact";
    expect(emailAtSiteDomain("office@stbrigidparish.org", url)).toBe(true);
    expect(emailAtSiteDomain("office@mail.stbrigidparish.org", url)).toBe(true);
    expect(emailAtSiteDomain("stbrigid@gmail.com", url)).toBe(false);
  });
});

describe("signs against", () => {
  it("spots parked domains and placeholder pages, not a parish's event that is coming soon", () => {
    expect(deadSiteReason("This domain is for sale! Buy this domain today.")).toBe("parked");
    expect(deadSiteReason("Welcome to nginx! If you see this page…")).toBe("placeholder");
    expect(deadSiteReason("Just another WordPress site")).toBe("placeholder");
    expect(
      deadSiteReason(
        `${"Mass times and news of the parish. ".repeat(60)} Coming soon: our fish fry`,
      ),
    ).toBeNull();
  });
});

describe("bot checks", () => {
  it("spots an anti-DDoS or CAPTCHA wall, not a parish page", () => {
    expect(
      botChallenge(
        "<title>Verification · www.diecezja.kielce.pl</title><p>Don't worry, we're just checking that you're not a robot.</p>",
      ),
    ).toBe(true);
    expect(botChallenge("<title>Just a moment...</title>")).toBe(true);
    expect(botChallenge("<h1>St. Brigid Parish</h1><p>Mass times</p>")).toBe(false);
  });
});

describe("review fixes (2026-12-05)", () => {
  it("does not count a hosting platform's own address for a site it hosts", () => {
    expect(emailAtSiteDomain("support@wixsite.com", "https://stmary.wixsite.com/parish")).toBe(
      false,
    );
    expect(emailAtSiteDomain("office@stmary.org", "https://www.stmary.org/")).toBe(true);
    expect(emailAtSiteDomain("office@parish.org", "https://stmary.parish.org/")).toBe(true);
  });

  it("finds the at sign without rescanning a long run of letters", () => {
    const t0 = Date.now();
    expect(emailAtSiteDomain("a".repeat(512_000), "https://stmary.org/")).toBe(false);
    expect(Date.now() - t0).toBeLessThan(200);
  });

  it("counts a map pin within 200 m only", () => {
    expect(MAP_RADIUS_M).toBe(200);
  });

  it("spots a taken-over domain and a parish that merged, near its own name only", () => {
    expect(deadSiteReason("Daftar situs slot gacor terpercaya")).toBe("hijacked");
    expect(mergedOrClosed("St. Brigid Parish has merged with St. Joseph Parish", ["brigid"])).toBe(
      true,
    );
    expect(mergedOrClosed("Holy Cross merged with St. Anne in 1998", ["brigid"])).toBe(false);
  });
});
