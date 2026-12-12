/**
 * One parish's website checked against its address (website-check.ts), with a fake
 * fetcher: what confirms, and every way it does not.
 */
import { describe, expect, it } from "vitest";

import type { FetchResult } from "@/lib/parish-verification/safe-fetch";
import {
  checkParishWebsite,
  checkWebsiteHealth,
  isNotAParishSite,
  type ParishForCheck,
} from "@/lib/parish-verification/website-check";

function fakeFetcher(pages: Record<string, string | FetchResult>) {
  const asked: string[] = [];
  return {
    asked,
    async fetchHtml(url: string): Promise<FetchResult> {
      asked.push(url);
      const page = pages[url];
      if (page === undefined) {
        return { ok: false, reason: "http-error", status: 404, detail: "HTTP 404", url };
      }
      if (typeof page !== "string") return page;
      return { ok: true, url, status: 200, html: page, truncated: false };
    },
  };
}

const parish: ParishForCheck = {
  name: "Saint Brigid Church",
  website: "https://www.stbrigidparish.org/",
  address: "59 Main Street",
  city: "Millbury",
  postalCode: "01527",
};

const HOME = `<html><body><h1>Saint Brigid Parish</h1>
  <a href="/contact-us">Contact Us</a> <a href="/give">Give</a></body></html>`;
const CONTACT =
  "<html><body><p>St. Brigid Parish</p><p>59 Main St.<br>Millbury, MA 01527</p></body></html>";

describe("checkParishWebsite", () => {
  it("confirms when a contact page shows the house number, street and town", async () => {
    const f = fakeFetcher({
      [parish.website]: HOME,
      "https://www.stbrigidparish.org/contact-us": CONTACT,
    });
    const check = await checkParishWebsite(parish, f, { sharedHost: false });
    expect(check).toMatchObject({
      outcome: "confirmed",
      page: "https://www.stbrigidparish.org/contact-us",
      nameFound: true,
      exactNumber: true,
      pagesRead: 2,
    });
    expect(check.excerpt).toContain("59 Main St");
    expect(f.asked).not.toContain("https://www.stbrigidparish.org/give");
  });

  it("stops reading once the home page shows the address", async () => {
    const f = fakeFetcher({ [parish.website]: HOME.replace("</body>", `${CONTACT}</body>`) });
    const check = await checkParishWebsite(parish, f, { sharedHost: false });
    expect(check.outcome).toBe("confirmed");
    expect(f.asked).toEqual([parish.website]);
  });

  it("needs the parish's name on a site other listings share", async () => {
    const diocese = "https://diocese.example.org/parishes/7";
    const page = "<p>Parish office: 59 Main St., Millbury, MA 01527</p>";
    const shared = { ...parish, website: diocese };
    expect(
      (await checkParishWebsite(shared, fakeFetcher({ [diocese]: page }), { sharedHost: true }))
        .outcome,
    ).toBe("name-missing");
    expect(
      (
        await checkParishWebsite(shared, fakeFetcher({ [diocese]: `<h1>St. Brigid</h1>${page}` }), {
          sharedHost: true,
        })
      ).outcome,
    ).toBe("confirmed");
  });

  it("does not take a diocese's list of many parishes as one parish's page", async () => {
    const list = Array.from(
      { length: 12 },
      (_, i) => `<p>St. Brigid ${i}: ${50 + i} Main St., Town, MA 0152${i % 10}</p>`,
    ).join("");
    const url = "https://diocese.example.org/parishes";
    const check = await checkParishWebsite(
      { ...parish, website: url },
      fakeFetcher({ [url]: list.replace("51 Main", "59 Main").replace("MA 01521", "MA 01527") }),
      { sharedHost: true },
    );
    expect(check.outcome).toBe("directory-page");
  });

  it("reports a site that gives another number on our street, without confirming", async () => {
    const f = fakeFetcher({
      [parish.website]: "<h1>St. Brigid</h1><p>61 Main St, Millbury MA 01527</p>",
    });
    const check = await checkParishWebsite(parish, f, { sharedHost: false });
    expect(check).toMatchObject({ outcome: "address-differs" });
    expect(check.detail).toContain("61");
    // Without anything that says the site is this parish's, it is no lead at all.
    const plain = fakeFetcher({ [parish.website]: "<p>61 Main St, Millbury MA 01527</p>" });
    expect((await checkParishWebsite(parish, plain, { sharedHost: false })).outcome).toBe(
      "no-address-match",
    );
  });

  it("does not confirm a site that signals a community not in communion", async () => {
    const f = fakeFetcher({
      [parish.website]: `<p>Society of Saint Pius X chapel. 59 Main St, Millbury MA 01527. SSPX priests.</p>`,
    });
    expect((await checkParishWebsite(parish, f, { sharedHost: false })).outcome).toBe(
      "communion-doubt",
    );
  });

  it("never reads directory, map, travel or social-media sites", async () => {
    for (const url of [
      "https://www.facebook.com/stbrigid",
      "https://m.facebook.com/x",
      "https://www.dokostola.sk/kostol/1",
      "https://masstimes.org/church/1",
      "https://laportelatine.org/lieux/x",
    ]) {
      expect(isNotAParishSite(url), url).toBe(true);
      const f = fakeFetcher({});
      expect(
        (await checkParishWebsite({ ...parish, website: url }, f, { sharedHost: false })).outcome,
      ).toBe("denied-host");
      expect(f.asked).toEqual([]);
    }
    expect(isNotAParishSite("https://www.stbrigidparish.org/")).toBe(false);
  });

  it("needs a numbered street on file before reading anything", async () => {
    const f = fakeFetcher({});
    const check = await checkParishWebsite({ ...parish, address: "Main Street" }, f, {
      sharedHost: false,
    });
    expect(check.outcome).toBe("no-street-on-file");
    expect(f.asked).toEqual([]);
  });

  it("maps a failed read to its reason", async () => {
    const fail = (reason: Extract<FetchResult, { ok: false }>["reason"], status?: number) =>
      fakeFetcher({
        [parish.website]: { ok: false, reason, status, detail: reason, url: parish.website },
      });
    const outcome = async (f: ReturnType<typeof fakeFetcher>) =>
      (await checkParishWebsite(parish, f, { sharedHost: false })).outcome;
    expect(await outcome(fail("timeout"))).toBe("unreachable");
    expect(await outcome(fail("unreachable"))).toBe("unreachable");
    expect(await outcome(fail("http-error", 403))).toBe("http-error");
    expect(await outcome(fail("robots-disallowed"))).toBe("robots-disallowed");
    expect(await outcome(fail("blocked-address"))).toBe("blocked-address");
    expect(await outcome(fail("giving-redirect"))).toBe("giving-redirect");
    expect(await outcome(fail("not-html"))).toBe("not-html");
  });

  it("says when a site is built in the browser", async () => {
    const f = fakeFetcher({
      [parish.website]: '<div id="root"></div><script src="/app.js"></script>',
    });
    expect((await checkParishWebsite(parish, f, { sharedHost: false })).outcome).toBe(
      "needs-browser",
    );
  });

  it("calls a redirect to another site that does not name the parish moved away", async () => {
    const f = {
      async fetchHtml(url: string): Promise<FetchResult> {
        return {
          ok: true,
          url: "https://newdomain.example.com/",
          status: 200,
          html: url ? "<p>59 Main St, Millbury MA 01527</p>" : "",
          truncated: false,
        };
      },
    };
    expect((await checkParishWebsite(parish, f, { sharedHost: false })).outcome).toBe("moved-away");
  });
});

describe("several signals, scored together", () => {
  const withSignal = (signal: string) =>
    fakeFetcher({
      [parish.website]: `<p>Welcome</p><p>59 Main St., Millbury, MA 01527</p>${signal}`,
    });

  it("does not confirm on the address alone", async () => {
    const check = await checkParishWebsite(parish, withSignal(""), { sharedHost: false });
    expect(check).toMatchObject({ outcome: "single-signal", supporting: 0 });
    expect(check.signals.address).toBe("text");
  });

  const p = {
    ...parish,
    phone: "(508) 865-5763",
    diocese: "Diocese of Worcester",
    latitude: 42.1934,
    longitude: -71.7612,
  };

  it("confirms the address with one signal that tells this parish from others", async () => {
    const cases: Array<
      [string, keyof import("@/lib/parish-verification/website-check").WebsiteSignals]
    > = [
      ["<p>Call 508.865.5763</p>", "phone"],
      ["<h2>St. Brigid</h2>", "nameInHeadings"],
      ['<a href="https://maps.google.com/?q=42.1935,-71.7611">map</a>', "mapMetres"],
    ];
    for (const [html, key] of cases) {
      const check = await checkParishWebsite(p, withSignal(html), { sharedHost: false });
      expect(check.outcome, key).toBe("confirmed");
      expect(check.strong, key).toBe(1);
      expect(Boolean(check.signals[key]), key).toBe(true);
      expect(check.detail).toContain("also");
    }
  });

  it("never confirms on the diocese or an email at the site's domain alone (they are kept as evidence)", async () => {
    // A different chapel at the cathedral's address, given the cathedral's site.
    const html =
      '<p>A parish of the Diocese of Worcester</p><a href="mailto:office@stbrigidparish.org">Email</a>';
    const check = await checkParishWebsite(p, withSignal(html), { sharedHost: false });
    expect(check).toMatchObject({ outcome: "single-signal", strong: 0, supporting: 2 });
    expect(check.signals).toMatchObject({ diocese: true, emailDomain: true });
  });

  it("counts a map pin only within 200 m and only on a site no other listing shares", async () => {
    const far = '<a href="https://maps.google.com/?q=42.1968,-71.7612">map</a>'; // ~380 m
    expect((await checkParishWebsite(p, withSignal(far), { sharedHost: false })).outcome).toBe(
      "single-signal",
    );
    const near =
      '<a href="https://maps.google.com/?q=42.1935,-71.7611">map</a><h3>St. Brigid parish office</h3>';
    const shared = await checkParishWebsite(p, withSignal(near.replace(/<h3>.*<\/h3>/, "")), {
      sharedHost: true,
    });
    expect(shared.outcome).not.toBe("confirmed");
  });

  it("reads the address from structured data and says so", async () => {
    const html = `<h1>St. Brigid</h1><script type="application/ld+json">{"@type":"Church","address":{"streetAddress":"59 Main Street","addressLocality":"Millbury","postalCode":"01527"}}</script>`;
    const check = await checkParishWebsite(parish, fakeFetcher({ [parish.website]: html }), {
      sharedHost: false,
    });
    expect(check).toMatchObject({ outcome: "confirmed" });
    expect(check.signals.address).toBe("structured-data");
  });

  it("never confirms a parked domain, a placeholder, or a deep link now landing on a shared home", async () => {
    const parked = fakeFetcher({
      [parish.website]: "<h1>stbrigidparish.org</h1><p>This domain is for sale!</p>",
    });
    expect((await checkParishWebsite(parish, parked, { sharedHost: false })).outcome).toBe(
      "parked",
    );
    const placeholder = fakeFetcher({ [parish.website]: "<h1>Welcome to nginx!</h1>" });
    expect((await checkParishWebsite(parish, placeholder, { sharedHost: false })).outcome).toBe(
      "placeholder",
    );
    const deep = "https://diocese.example.org/parishes/st-brigid";
    const generic = {
      async fetchHtml(): Promise<FetchResult> {
        return {
          ok: true,
          url: "https://diocese.example.org/",
          status: 200,
          html: "<h1>Diocese</h1><p>St. Brigid, 59 Main St, Millbury MA 01527</p>",
          truncated: false,
        };
      },
    };
    expect(
      (await checkParishWebsite({ ...parish, website: deep }, generic, { sharedHost: true }))
        .outcome,
    ).toBe("generic-page");
  });

  it("re-checks a confirmation with one conditional request when the page is unchanged", async () => {
    const asked: Array<{ url: string; etag?: string | null }> = [];
    const f = {
      async fetchHtml(url: string, conditional?: { etag?: string | null }): Promise<FetchResult> {
        asked.push({ url, etag: conditional?.etag });
        return conditional?.etag === '"v1"'
          ? {
              ok: true,
              url,
              status: 304,
              html: "",
              truncated: false,
              notModified: true,
              etag: '"v1"',
            }
          : { ok: true, url, status: 200, html: HOME, truncated: false };
      },
    };
    const previous = {
      page: "https://www.stbrigidparish.org/contact-us",
      etag: '"v1"',
      lastModified: null,
      signals: {
        address: "text" as const,
        phone: false,
        nameInHeadings: true,
        diocese: false,
        mapMetres: null,
        emailDomain: false,
      },
    };
    const check = await checkParishWebsite(parish, f, { sharedHost: false, previous });
    expect(check).toMatchObject({
      outcome: "confirmed",
      unchanged: true,
      pagesRead: 1,
      supporting: 1,
    });
    expect(asked).toEqual([{ url: previous.page, etag: '"v1"' }]);
  });
});

describe("bot checks", () => {
  it("never tries to pass a bot check, and says so", async () => {
    const f = fakeFetcher({
      [parish.website]: "<title>Just a moment...</title><p>Checking your browser</p>",
    });
    const check = await checkParishWebsite(parish, f, { sharedHost: false });
    expect(check.outcome).toBe("bot-challenge");
    expect(f.asked).toEqual([parish.website]);
  });
});

describe("pages that list many places, on any site", () => {
  it("refuses a diocese's list of parishes even when no other listing shares the host", async () => {
    const list = Array.from(
      { length: 18 },
      (_, i) =>
        `<h3>Parafia ${i === 7 ? "św. Brygidy" : `nr ${i}`}</h3><p>ul. Lipowa ${10 + i}, 32-0${10 + i} Wieś${i}</p>`,
    ).join("");
    const url = "https://diecezja.example.pl/parafie/";
    const krakow = {
      name: "Parafia Świętej Brygidy",
      website: url,
      address: "Lipowa 17",
      city: "Wieś7",
      postalCode: "32-017",
    };
    const check = await checkParishWebsite(krakow, fakeFetcher({ [url]: list }), {
      sharedHost: false,
    });
    expect(check.outcome).toBe("directory-page");
  });
});

describe("more signs against", () => {
  it("refuses a taken-over domain full of spam, at any length", async () => {
    const spam = `<h1>St. Brigid</h1><p>59 Main St, Millbury MA 01527</p>${"<p>Daftar slot gacor hari ini</p>".repeat(100)}`;
    const check = await checkParishWebsite(parish, fakeFetcher({ [parish.website]: spam }), {
      sharedHost: false,
    });
    expect(check.outcome).toBe("hijacked");
  });

  it("refuses a site that says this parish merged or closed", async () => {
    const page =
      "<h1>St. Brigid</h1><p>59 Main St, Millbury MA 01527</p><p>St. Brigid Parish has merged with St. Joseph Parish.</p>";
    const check = await checkParishWebsite(parish, fakeFetcher({ [parish.website]: page }), {
      sharedHost: false,
    });
    expect(check.outcome).toBe("merged");
  });

  it("reads a parish's free Google site, still refuses Google itself", async () => {
    const g = "https://sites.google.com/view/stbrigid";
    expect(isNotAParishSite(g)).toBe(false);
    expect(isNotAParishSite("https://www.google.com/maps/place/x")).toBe(true);
  });
});

describe("hostile pages stay fast", () => {
  const big = (unit: string) => unit.repeat(Math.ceil(512_000 / unit.length)).slice(0, 512_000);
  for (const [label, html] of [
    ["letters only", big("a")],
    ["unclosed h1", big("<h1>")],
    ["unclosed meta", big("<meta property=x ")],
    ["unclosed links", big("<a href='/contact'>")],
    ["unclosed scripts", big("<script>")],
    ["open brackets", big("<")],
    ["at signs", big("a@")],
  ] as const) {
    it(`reads 512 KB of ${label} in well under 2 s`, async () => {
      const t0 = Date.now();
      await checkParishWebsite(parish, fakeFetcher({ [parish.website]: html }), {
        sharedHost: false,
      });
      expect(Date.now() - t0).toBeLessThan(2000);
    });
  }
});

describe("a confirmed website's health (any confirmation)", () => {
  const holyRosary = {
    name: "Holy Rosary Catholic Church",
    website: "http://holyrosarypl.org/en/",
  };
  const redirectTo = (url: string, html: string) => ({
    async fetchHtml(): Promise<FetchResult> {
      return { ok: true, url, status: 200, html, truncated: false };
    },
  });

  it("finds the taken-over Holy Rosary domain (Indonesian slot spam behind a redirect)", async () => {
    const spam =
      "<title>Dewi11 Sajikan Visual Berbeda Lewat Tema Eksotis Dan Desain Interaktif Yang Khas</title><p>Main sekarang</p>";
    const health = await checkWebsiteHealth(
      holyRosary,
      redirectTo("https://www.vita-shock.com/sarm/", spam),
    );
    expect(health.status).toBe("hijacked");
  });

  it("calls a redirect to a site that does not name the parish moved away", async () => {
    const health = await checkWebsiteHealth(
      holyRosary,
      redirectTo("https://shop.example.com/", "<h1>Best supplements</h1><p>Free shipping</p>"),
    );
    expect(health).toMatchObject({ status: "moved-away" });
  });

  it("keeps a parish that moved to a new domain under its own name, and a parked one is parked", async () => {
    expect(
      (
        await checkWebsiteHealth(
          holyRosary,
          redirectTo("https://holyrosarybaltimore.org/", "<h1>Holy Rosary Parish</h1>"),
        )
      ).status,
    ).toBe("healthy");
    expect(
      (
        await checkWebsiteHealth(
          holyRosary,
          redirectTo("http://holyrosarypl.org/en/", "<p>This domain is for sale!</p>"),
        )
      ).status,
    ).toBe("parked");
  });

  it("never hides a site that is only down, walled off or a placeholder", async () => {
    const down = {
      async fetchHtml(url: string): Promise<FetchResult> {
        return { ok: false, reason: "unreachable", detail: "down", url };
      },
    };
    expect((await checkWebsiteHealth(holyRosary, down)).status).toBe("unknown");
    expect(
      (
        await checkWebsiteHealth(
          holyRosary,
          redirectTo(holyRosary.website, "<title>Just a moment...</title>"),
        )
      ).status,
    ).toBe("unknown");
    expect(
      (
        await checkWebsiteHealth(
          holyRosary,
          redirectTo(holyRosary.website, "<h1>Welcome to nginx!</h1>"),
        )
      ).status,
    ).toBe("unknown");
  });

  it("refuses to confirm a website that now leads to a site not naming the parish", async () => {
    const f = {
      async fetchHtml(): Promise<FetchResult> {
        return {
          ok: true,
          url: "https://other-parish.example.org/",
          status: 200,
          html: "<h1>St. Joseph Parish</h1><p>59 Main St, Millbury MA 01527</p>",
          truncated: false,
        };
      },
    };
    expect((await checkParishWebsite(parish, f, { sharedHost: false })).outcome).toBe("moved-away");
  });
});
