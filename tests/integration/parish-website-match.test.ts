// Integration: the website address-match lane against a real Postgres, with a fake fetcher.
// A website is confirmed only when its page shows the parish's address; the confirmation
// is snapshotted, moves the row's version and updatedAt, keeps the parish's other confirmed
// fields, and records its evidence internally. An official confirmation is never touched,
// a failed re-check never hides anything, and a stale confirmation opens one review item.
// A website whose site is taken over, parked or moved away is hidden only when a second
// check at least a day after the first finds it so again; one that does not answer never is.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import {
  resetSharedHostCache,
  runParishWebsiteMatch,
} from "@/lib/admin-worker/parish-website-match";
import { readParishWebsiteMatchSummary } from "@/lib/admin-worker/parish-website-match-summary";
import type { FetchResult } from "@/lib/parish-verification/safe-fetch";

const PREFIX = "000-pwm-";
const CHECKLIST = "integration-website-match";

type Seed = {
  key: string;
  title: string;
  payload: Record<string, unknown>;
};

const SEEDS: Seed[] = [
  {
    key: "a",
    title: "Saint Brigid Church",
    payload: {
      website: "https://stbrigid.example.org/",
      address: "59 Main Street",
      city: "Millbury",
      postalCode: "01527",
    },
  },
  {
    key: "b",
    title: "Saint Rita Church",
    payload: {
      website: "https://strita.example.org/",
      address: "8725 Preston Highway",
      city: "Louisville",
      postalCode: "40219",
    },
  },
  {
    key: "c",
    title: "Holy Cross Church",
    payload: {
      website: "https://holycross.example.org/",
      address: "1 Cross Road",
      city: "Town",
      postalCode: "11111",
      verifiedFields: ["address", "postalCode", "website"],
    },
  },
  {
    key: "d",
    title: "Saint Joseph Church",
    payload: {
      website: "https://stjoseph.example.org/",
      address: "12 Oak Avenue",
      city: "Springfield",
      postalCode: "62701",
      verifiedFields: ["address", "postalCode"],
    },
  },
];

const PAGES: Record<string, string> = {
  "https://stbrigid.example.org/": "<h1>St. Brigid</h1><p>59 Main St., Millbury, MA 01527</p>",
  "https://strita.example.org/":
    "<h1>Saint Rita</h1><p>8709 Preston Highway, Louisville, KY 40219</p>",
  "https://holycross.example.org/": "<p>1 Cross Road, Town 11111</p>",
  "https://stjoseph.example.org/": "<h1>St. Joseph</h1><p>12 Oak Ave, Springfield, IL 62701</p>",
};

function fetcher(pages: Record<string, string>) {
  const asked: string[] = [];
  return {
    asked,
    requests: 0,
    async fetchHtml(url: string, conditional?: { etag?: string | null }): Promise<FetchResult> {
      asked.push(url);
      this.requests += 1;
      const html = pages[url];
      if (html === undefined) return { ok: false, reason: "unreachable", detail: "down", url };
      // Every page carries a validator: its own text's length.
      const etag = `"${html.length}"`;
      if (conditional?.etag === etag) {
        return { ok: true, url, status: 304, html: "", truncated: false, notModified: true, etag };
      }
      return { ok: true, url, status: 200, html, truncated: false, etag };
    },
  };
}

/** A fetcher whose every conditional request answers "unchanged" (304), as a confirming
 * page can while the site's home page carries spam. */
function answering304(pages: Record<string, string>) {
  const inner = fetcher(pages);
  const f = {
    asked: inner.asked,
    requests: 0,
    conditional: 0,
    async fetchHtml(
      url: string,
      conditional?: { etag?: string | null; lastModified?: string | null },
    ): Promise<FetchResult> {
      f.requests += 1;
      if (conditional?.etag || conditional?.lastModified) {
        f.conditional += 1;
        return {
          ok: true,
          url,
          status: 304,
          html: "",
          truncated: false,
          notModified: true,
          etag: conditional.etag ?? null,
        };
      }
      return inner.fetchHtml(url);
    },
  };
  return f;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A run as if it were `ms` from now (the lane's own clock). */
const later = (ms: number) => () => Date.now() + ms;

const id = (key: string) => `${PREFIX}${key}`;

async function seed() {
  for (const s of SEEDS) {
    await prisma.publishedContent.create({
      data: {
        id: id(s.key),
        checklistItemId: `${CHECKLIST}-${s.key}`,
        contentType: "PARISH",
        slug: `${CHECKLIST}-${s.key}`,
        title: s.title,
        payload: { country: "United States", ...s.payload },
        authorityLevel: "DIOCESAN",
        isPublished: true,
        publishedAt: new Date(),
      },
    });
  }
  // C's website was confirmed by an official directory.
  await prisma.parishFieldVerification.create({
    data: {
      contentId: id("c"),
      field: "website",
      value: "https://holycross.example.org/",
      verdict: "confirmed",
      sourceKind: "diocese",
      sourceUrl: "https://diocese.example.org/",
      checkedAt: new Date("2026-11-01T12:00:00Z"),
      method: "scrape",
    },
  });
}

async function clean() {
  const ids = SEEDS.map((s) => id(s.key));
  await prisma.humanReviewQueue.deleteMany({ where: { contentTitle: { startsWith: CHECKLIST } } });
  await prisma.parishFieldVerification.deleteMany({ where: { contentId: { in: ids } } });
  await prisma.publishedContentVersion.deleteMany({ where: { publishedContentId: { in: ids } } });
  await prisma.publishedContent.deleteMany({ where: { id: { in: ids } } });
  await prisma.adminWorkerMemory.deleteMany({
    where: {
      memoryKey: {
        in: [
          "parish-website-match",
          "parish-website-match:last-run",
          "parish-website-match:day",
          "parish-website-match:lease",
          "parish-website-match:hosts",
        ],
      },
    },
  });
}

async function payloadOf(key: string) {
  const row = await prisma.publishedContent.findUniqueOrThrow({ where: { id: id(key) } });
  return { row, payload: row.payload as Record<string, unknown> };
}

async function health(key: string) {
  return prisma.parishFieldVerification.findUnique({
    where: { contentId_field: { contentId: id(key), field: "websiteHealth" } },
  });
}

async function check(key: string) {
  return prisma.parishFieldVerification.findUnique({
    where: { contentId_field: { contentId: id(key), field: "website" } },
  });
}

beforeEach(async () => {
  resetSharedHostCache();
  await clean();
  await seed();
});
afterAll(clean);

describe("the website address-match lane (real DB)", () => {
  it("confirms only what a page shows, keeps other confirmations, and records the evidence", async () => {
    const before = await payloadOf("a");
    const f = fetcher(PAGES);
    const out = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50, concurrency: 2 });
    expect(out).toMatchObject({ checked: 3, confirmed: 2, unconfirmed: 1 });
    // An official confirmation is never re-checked by address, only looked at for its health.
    expect(f.asked.filter((u) => u === "https://holycross.example.org/")).toHaveLength(1);

    const a = await payloadOf("a");
    expect(a.payload.verifiedFields).toEqual(["website"]);
    expect(a.row.version).toBe(before.row.version + 1);
    expect(a.row.updatedAt.getTime()).toBeGreaterThanOrEqual(before.row.updatedAt.getTime());
    expect(a.payload.website).toBe("https://stbrigid.example.org/");
    const snapshot = await prisma.publishedContentVersion.findFirst({
      where: { publishedContentId: id("a"), reason: "parish-website-match" },
    });
    expect((snapshot?.payload as Record<string, unknown>).verifiedFields).toBeUndefined();

    const aCheck = await check("a");
    expect(aCheck).toMatchObject({
      verdict: "confirmed",
      method: "address-match",
      sourceKind: "parish_site",
      sourceUrl: "https://stbrigid.example.org/",
    });
    expect(aCheck?.evidenceExcerpt).toContain("59 Main St");
    expect(aCheck?.value).toMatchObject({
      outcome: "confirmed",
      nameFound: true,
      locality: "town",
    });

    // Another address on the site: not confirmed, nothing changed on the listing.
    const b = await payloadOf("b");
    expect(b.payload).not.toHaveProperty("verifiedFields");
    expect(await check("b")).toMatchObject({
      verdict: "unconfirmable",
      value: expect.objectContaining({ outcome: "address-differs" }),
    });

    // Official confirmation untouched; a listing's own confirmed fields kept beside the website.
    expect(await check("c")).toMatchObject({ method: "scrape", sourceKind: "diocese" });
    expect(await health("c")).toMatchObject({ verdict: "healthy", method: "health-check" });
    expect((await payloadOf("d")).payload.verifiedFields).toEqual([
      "address",
      "postalCode",
      "website",
    ]);

    // Nothing is due again right away.
    resetSharedHostCache();
    const again = await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(again.checked).toBe(0);

    const summary = await readParishWebsiteMatchSummary(prisma);
    expect(summary.byVerdict.confirmed).toBeGreaterThanOrEqual(2);
    expect(summary.byOutcome["address-differs"]).toBeGreaterThanOrEqual(1);
    expect(summary.recent.some((r) => r.slug === `${CHECKLIST}-a`)).toBe(true);
  });

  it("keeps showing a website whose re-check fails, and asks the owner once", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    const backdate = () =>
      prisma.parishFieldVerification.update({
        where: { contentId_field: { contentId: id("a"), field: "website" } },
        data: { checkedAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) },
      });
    const moved = {
      ...PAGES,
      "https://stbrigid.example.org/": "<h1>St. Brigid</h1><p>We moved.</p>",
    };

    // The address is gone from the site: stale at once (a lasting reason).
    await backdate();
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    const out = await runParishWebsiteMatch(prisma, { fetcher: fetcher(moved), limit: 50 });
    expect(out.stale).toBe(1);
    expect(await check("a")).toMatchObject({
      verdict: "stale",
      value: expect.objectContaining({ outcome: "no-address-match", failures: 1 }),
    });
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]); // still shown

    // Checked again later, still failing: no second review item.
    await backdate();
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(moved), limit: 50 });
    const reviews = await prisma.humanReviewQueue.findMany({
      where: {
        contentTitle: `${CHECKLIST}-a`,
        proposedAction: "PARISH_WEBSITE_NO_LONGER_CONFIRMED",
      },
    });
    expect(reviews).toHaveLength(1);
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]);

    // The address back on the site: confirmed again.
    await backdate();
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(await check("a")).toMatchObject({ verdict: "confirmed" });
  });

  it("gives a site that is down one more try before calling a confirmation stale", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    const down = { ...PAGES };
    delete down["https://stbrigid.example.org/"];
    await prisma.parishFieldVerification.update({
      where: { contentId_field: { contentId: id("a"), field: "website" } },
      data: { checkedAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(down), limit: 50 });
    expect(await check("a")).toMatchObject({
      verdict: "confirmed",
      value: expect.objectContaining({ outcome: "unreachable", failures: 1 }),
    });
  });

  it("puts back a confirmation another writer dropped from the payload", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    const { payload } = await payloadOf("a");
    delete payload.verifiedFields;
    await prisma.publishedContent.update({
      where: { id: id("a") },
      data: { payload: payload as never },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    const out = await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(out.checked).toBe(1);
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]);
  });

  it("marks stale (never hides) a confirmed listing whose website was changed by hand", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    const { payload } = await payloadOf("a");
    await prisma.publishedContent.update({
      where: { id: id("a") },
      data: { payload: { ...payload, website: "https://elsewhere.example.org/" } as never },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    const out = await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(out.stale).toBe(1);
    expect(await check("a")).toMatchObject({ verdict: "stale" });
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]);
  });

  it("re-checks an unchanged confirmation with one conditional request", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    await prisma.parishFieldVerification.update({
      where: { contentId_field: { contentId: id("a"), field: "website" } },
      data: { checkedAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    const f = fetcher(PAGES);
    const out = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50 });
    expect(out).toMatchObject({ checked: 1, unchanged: 1, confirmed: 1 });
    expect(f.requests).toBe(1);
    const a = await check("a");
    expect(a).toMatchObject({ verdict: "confirmed" });
    expect(a?.checkedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(a?.value).toMatchObject({
      signals: expect.objectContaining({ address: "text", nameInHeadings: true }),
      supporting: 1,
    });
  });

  it("records the run for the admin console, with its cost", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    const summary = await readParishWebsiteMatchSummary(prisma);
    expect(summary.lastRun).toMatchObject({
      paused: false,
      checked: 3,
      confirmed: 2,
      errors: 0,
      requests: 4,
    });
    expect(typeof summary.lastRun?.cpuMs).toBe("number");
    expect(typeof summary.lastRun?.peakRssMb).toBe("number");
  });

  it("asks a site that answered with a bot check nothing more this run", async () => {
    // B and D on one host that walls every page off.
    for (const key of ["b", "d"]) {
      const { payload } = await payloadOf(key);
      await prisma.publishedContent.update({
        where: { id: id(key) },
        data: {
          payload: { ...payload, website: `https://walled.example.org/${key}` } as never,
        },
      });
    }
    const walled = {
      ...PAGES,
      "https://walled.example.org/b": "<title>Just a moment...</title>",
      "https://walled.example.org/d": "<title>Just a moment...</title>",
    };
    const f = fetcher(walled);
    const out = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50, concurrency: 1 });
    expect(out.outcomes["bot-challenge"]).toBe(2);
    expect(f.asked.filter((u) => u.startsWith("https://walled.example.org/"))).toHaveLength(1);
    for (const key of ["b", "d"]) {
      expect(await check(key)).toMatchObject({
        verdict: "unconfirmable",
        value: expect.objectContaining({ outcome: "bot-challenge", failures: 1 }),
      });
    }
  });

  it("runs one at a time: a second run while the first holds the lease does nothing", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = {
      ...fetcher(PAGES),
      async fetchHtml(url: string): Promise<FetchResult> {
        await gate;
        return fetcher(PAGES).fetchHtml(url);
      },
    };
    const first = runParishWebsiteMatch(prisma, { fetcher: slow, limit: 50 });
    await new Promise((r) => setTimeout(r, 300));
    const f = fetcher(PAGES);
    const second = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50 });
    expect(second.stoppedBy).toBe("another run is active");
    expect(f.asked).toEqual([]);
    release();
    expect((await first).checked).toBe(3);
    // Released: the next run may start.
    resetSharedHostCache();
    const third = await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(third.stoppedBy).not.toBe("another run is active");
  });

  it("keeps the day's request tally across runs and stops at the daily budget", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    const day = await prisma.adminWorkerMemory.findUnique({
      where: {
        memoryType_memoryKey: { memoryType: "GENERIC", memoryKey: "parish-website-match:day" },
      },
    });
    expect(day?.memoryValue).toMatchObject({ requests: 4 });
    const f = fetcher(PAGES);
    const capped = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50, dailyRequests: 4 });
    expect(capped.stoppedBy).toBe("daily request budget");
    expect(f.asked).toEqual([]);
  });

  it("does not confirm when the address changed under the lock", async () => {
    const f = fetcher(PAGES);
    const moved = {
      ...f,
      async fetchHtml(url: string): Promise<FetchResult> {
        if (url === "https://stbrigid.example.org/") {
          const { payload } = await payloadOf("a");
          await prisma.publishedContent.update({
            where: { id: id("a") },
            data: { payload: { ...payload, address: "61 Main Street" } as never },
          });
        }
        return f.fetchHtml(url);
      },
    };
    await runParishWebsiteMatch(prisma, { fetcher: moved, limit: 50 });
    expect((await payloadOf("a")).payload).not.toHaveProperty("verifiedFields");
  });

  it("never shows again a website the owner withheld", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    // The owner hides it: "website" out of verifiedFields, the check marked withheld.
    const { payload } = await payloadOf("a");
    delete payload.verifiedFields;
    await prisma.publishedContent.update({
      where: { id: id("a") },
      data: { payload: payload as never },
    });
    await prisma.parishFieldVerification.update({
      where: { contentId_field: { contentId: id("a"), field: "website" } },
      data: { verdict: "withheld", checkedAt: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000) },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect((await payloadOf("a")).payload).not.toHaveProperty("verifiedFields");
    expect(await check("a")).toMatchObject({ verdict: "withheld" });
  });

  it("hides an official confirmation's website only when two checks a day apart find it taken over, and shows it again when healthy", async () => {
    const spam = {
      ...PAGES,
      "https://holycross.example.org/": "<title>Dewi11 slot gacor hari ini</title>",
    };
    // The first reading: a suspicion, recorded; the website stays shown.
    const first = await runParishWebsiteMatch(prisma, { fetcher: fetcher(spam), limit: 50 });
    expect(first).toMatchObject({ suspected: 1, suppressed: 0 });
    expect((await payloadOf("c")).payload.verifiedFields).toEqual([
      "address",
      "postalCode",
      "website",
    ]);
    expect(await health("c")).toMatchObject({
      verdict: "suspect",
      value: expect.objectContaining({
        suspect: expect.objectContaining({ verdict: "hijacked" }),
      }),
    });
    expect(
      await prisma.humanReviewQueue.count({
        where: { contentTitle: `${CHECKLIST}-c`, proposedAction: "PARISH_WEBSITE_SUPPRESSED" },
      }),
    ).toBe(0);
    let summary = await readParishWebsiteMatchSummary(prisma);
    expect(summary.suspect.find((h) => h.slug === `${CHECKLIST}-c`)).toMatchObject({
      verdict: "hijacked",
      website: "https://holycross.example.org/",
    });
    expect(summary.hidden.some((h) => h.slug === `${CHECKLIST}-c`)).toBe(false);

    // Within the day it is not read again.
    const soon = fetcher(spam);
    await runParishWebsiteMatch(prisma, { fetcher: soon, limit: 50, now: later(12 * HOUR) });
    expect(soon.asked).not.toContain("https://holycross.example.org/");

    // A day later, taken over still: hidden.
    const out = await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(spam),
      limit: 50,
      now: later(25 * HOUR),
    });
    expect(out.suppressed).toBe(1);
    const c = await payloadOf("c");
    expect(c.payload.verifiedFields).toEqual(["address", "postalCode"]);
    expect(c.payload.website).toBe("https://holycross.example.org/"); // the data stays
    expect(await check("c")).toMatchObject({ method: "scrape", verdict: "confirmed" });
    expect(await health("c")).toMatchObject({
      verdict: "hijacked",
      value: expect.objectContaining({
        firstFoundAt: expect.any(String),
        suppressedAt: expect.any(String),
      }),
    });
    expect(
      await prisma.publishedContentVersion.count({
        where: { publishedContentId: id("c"), reason: "parish-website-suppressed" },
      }),
    ).toBe(1);
    expect(
      await prisma.humanReviewQueue.count({
        where: { contentTitle: `${CHECKLIST}-c`, proposedAction: "PARISH_WEBSITE_SUPPRESSED" },
      }),
    ).toBe(1);
    summary = await readParishWebsiteMatchSummary(prisma);
    expect(summary.hidden.some((h) => h.slug === `${CHECKLIST}-c`)).toBe(true);
    expect(summary.suspect.some((h) => h.slug === `${CHECKLIST}-c`)).toBe(false);

    // Thirty days on, the site is the parish's again: shown again.
    await prisma.parishFieldVerification.update({
      where: { contentId_field: { contentId: id("c"), field: "websiteHealth" } },
      data: { checkedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    const back = await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(back.restored).toBe(1);
    expect((await payloadOf("c")).payload.verifiedFields).toEqual([
      "address",
      "postalCode",
      "website",
    ]);
    expect(await health("c")).toMatchObject({ verdict: "healthy" });
  });

  it("clears the suspicion when the site is healthy again before the second check", async () => {
    const spam = {
      ...PAGES,
      "https://holycross.example.org/": "<title>Dewi11 slot gacor hari ini</title>",
    };
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(spam), limit: 50 });
    const healthy = await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(PAGES),
      limit: 50,
      now: later(25 * HOUR),
    });
    expect(healthy).toMatchObject({ healthChecked: 1, suppressed: 0 });
    expect(await health("c")).toMatchObject({ verdict: "healthy" });
    expect((await health("c"))?.value).not.toHaveProperty("suspect");
    // Bad again at its next check (thirty days after the healthy one): a first reading
    // again, not a second. Still shown.
    const again = await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(spam),
      limit: 50,
      now: later(25 * HOUR + 30 * DAY + HOUR),
    });
    expect(again).toMatchObject({ suspected: 1, suppressed: 0 });
    expect((await payloadOf("c")).payload.verifiedFields).toContain("website");
  });

  it("keeps the suspicion through a site that did not answer, and hides on the next bad reading", async () => {
    const spam = {
      ...PAGES,
      "https://holycross.example.org/": "<title>Dewi11 slot gacor hari ini</title>",
    };
    const down = { ...PAGES };
    delete down["https://holycross.example.org/"];
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(spam), limit: 50 });
    const silent = await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(down),
      limit: 50,
      now: later(25 * HOUR),
    });
    expect(silent).toMatchObject({ healthChecked: 1, suppressed: 0 });
    expect(await health("c")).toMatchObject({ verdict: "suspect" });
    expect((await payloadOf("c")).payload.verifiedFields).toContain("website");
    const out = await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(spam),
      limit: 50,
      now: later(49 * HOUR),
    });
    expect(out.suppressed).toBe(1);
    expect((await payloadOf("c")).payload.verifiedFields).toEqual(["address", "postalCode"]);
  });

  it("never hides an official website that does not answer, and reads it again after two days, not thirty", async () => {
    const down = { ...PAGES };
    delete down["https://holycross.example.org/"];
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(down), limit: 50 });
    expect(await health("c")).toMatchObject({ verdict: "unknown" });
    expect((await payloadOf("c")).payload.verifiedFields).toContain("website");

    const nextDay = fetcher(down);
    await runParishWebsiteMatch(prisma, { fetcher: nextDay, limit: 50, now: later(DAY) });
    expect(nextDay.asked).not.toContain("https://holycross.example.org/");

    const twoDays = fetcher(down);
    await runParishWebsiteMatch(prisma, {
      fetcher: twoDays,
      limit: 50,
      now: later(2 * DAY + 5 * 60 * 1000),
    });
    expect(twoDays.asked).toContain("https://holycross.example.org/");
    expect(await health("c")).toMatchObject({ verdict: "unknown" });
    expect((await payloadOf("c")).payload.verifiedFields).toContain("website");

    // Answering again: healthy, and then the usual thirty days.
    await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(PAGES),
      limit: 50,
      now: later(4 * DAY + 10 * 60 * 1000),
    });
    expect(await health("c")).toMatchObject({ verdict: "healthy" });
    const afterHealthy = fetcher(PAGES);
    await runParishWebsiteMatch(prisma, {
      fetcher: afterHealthy,
      limit: 50,
      now: later(7 * DAY),
    });
    expect(afterHealthy.asked).not.toContain("https://holycross.example.org/");
  });

  it("never shows again a website the owner hid himself, however healthy the site", async () => {
    const { payload } = await payloadOf("c");
    await prisma.publishedContent.update({
      where: { id: id("c") },
      data: { payload: { ...payload, verifiedFields: ["address", "postalCode"] } as never },
    });
    const out = await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect(out.restored).toBe(0);
    expect((await payloadOf("c")).payload.verifiedFields).toEqual(["address", "postalCode"]);
  });

  it("hides an address-match confirmation only when two checks a day apart find its domain taken over", async () => {
    await runParishWebsiteMatch(prisma, { fetcher: fetcher(PAGES), limit: 50 });
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]);
    await prisma.parishFieldVerification.update({
      where: { contentId_field: { contentId: id("a"), field: "website" } },
      data: { checkedAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) },
    });
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    const spam = { ...PAGES, "https://stbrigid.example.org/": "<p>This domain is for sale!</p>" };

    // The first reading: recorded, still confirmed and shown.
    const first = await runParishWebsiteMatch(prisma, { fetcher: fetcher(spam), limit: 50 });
    expect(first).toMatchObject({ suspected: 1, suppressed: 0 });
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]);
    expect(await check("a")).toMatchObject({
      verdict: "confirmed",
      value: expect.objectContaining({
        outcome: "parked",
        suspect: expect.objectContaining({ verdict: "parked" }),
      }),
    });
    expect(await health("a")).toBeNull();
    expect(
      (await readParishWebsiteMatchSummary(prisma)).suspect.some(
        (h) => h.slug === `${CHECKLIST}-a`,
      ),
    ).toBe(true);

    // A day later the confirming page would answer "unchanged" (304) while the home page is
    // still for sale: a suspect site is read in full, never by that shortcut. Hidden.
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    const f = answering304(spam);
    const second = await runParishWebsiteMatch(prisma, {
      fetcher: f,
      limit: 50,
      now: later(25 * HOUR),
    });
    expect(f.conditional).toBe(0);
    expect(second.suppressed).toBe(1);
    expect((await payloadOf("a")).payload.verifiedFields).toEqual([]);
    expect(await health("a")).toMatchObject({
      verdict: "parked",
      value: expect.objectContaining({ firstFoundAt: expect.any(String) }),
    });
    expect(await check("a")).toMatchObject({ verdict: "stale" });
    expect((await check("a"))?.value).not.toHaveProperty("suspect");
  });

  // Until 1.5 one bad reading hid a website at once. Those hidden so are read again a day after
  // their last check (not in 30 days) until a reading settles them.
  async function hiddenOnOneReading(key: "a" | "c", verdict: string, daysAgo: number) {
    const at = new Date(Date.now() - daysAgo * DAY);
    const { payload } = await payloadOf(key);
    const website = payload.website as string;
    const shown = ((payload.verifiedFields as string[] | undefined) ?? []).filter(
      (f) => f !== "website",
    );
    await prisma.publishedContent.update({
      where: { id: id(key) },
      data: { payload: { ...payload, verifiedFields: shown } as never },
    });
    await prisma.parishFieldVerification.create({
      data: {
        contentId: id(key),
        field: "websiteHealth",
        value: {
          url: website,
          finalUrl: website,
          detail: `${verdict} once`,
          suppressedAt: at.toISOString(),
          confirmedBy: key === "c" ? "official directory" : "address-match",
        },
        verdict,
        sourceKind: "parish_site",
        sourceUrl: website,
        checkedAt: at,
        method: "health-check",
      },
    });
    if (key === "a") {
      // The address check the rule before 1.5 left stale when it hid the website.
      await prisma.parishFieldVerification.create({
        data: {
          contentId: id("a"),
          field: "website",
          value: {
            url: website,
            address: "59 Main Street",
            outcome: verdict,
            finalUrl: website,
            page: null,
            locality: null,
            exactNumber: null,
            nameFound: false,
            signals: null,
            supporting: 0,
            negatives: [],
            validators: null,
            failures: 1,
            firstConfirmedAt: "2026-12-01T00:00:00.000Z",
            lastConfirmedAt: "2026-12-01T00:00:00.000Z",
            detail: `${verdict} once`,
          },
          verdict: "stale",
          sourceKind: "parish_site",
          sourceUrl: website,
          checkedAt: at,
          method: "address-match",
        },
      });
    }
    return at.toISOString();
  }

  it("catches up an official website hidden on one reading: a second bad one keeps it hidden on two", async () => {
    const hiddenAt = await hiddenOnOneReading("c", "parked", 3);
    const spam = { ...PAGES, "https://holycross.example.org/": "<p>This domain is for sale!</p>" };
    const f = fetcher(spam);
    const out = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50 });
    // Read now, three days on, not in thirty.
    expect(f.asked).toContain("https://holycross.example.org/");
    expect(out).toMatchObject({ suppressed: 0, restored: 0 });
    expect((await payloadOf("c")).payload.verifiedFields).toEqual(["address", "postalCode"]);
    expect(await health("c")).toMatchObject({
      verdict: "parked",
      value: expect.objectContaining({ suppressedAt: hiddenAt, firstFoundAt: hiddenAt }),
    });
    // Settled: the next day it is not read again.
    resetSharedHostCache();
    const next = fetcher(spam);
    await runParishWebsiteMatch(prisma, { fetcher: next, limit: 50, now: later(25 * HOUR) });
    expect(next.asked).not.toContain("https://holycross.example.org/");
  });

  it("catches up an official website hidden on one reading: shown when healthy, waiting while silent", async () => {
    await hiddenOnOneReading("c", "hijacked", 2);
    const down = { ...PAGES };
    delete down["https://holycross.example.org/"];
    const silent = fetcher(down);
    await runParishWebsiteMatch(prisma, { fetcher: silent, limit: 50 });
    expect(silent.asked).toContain("https://holycross.example.org/");
    expect(await health("c")).toMatchObject({ verdict: "hijacked" });
    expect((await health("c"))?.value).not.toHaveProperty("firstFoundAt");
    expect((await payloadOf("c")).payload.verifiedFields).toEqual(["address", "postalCode"]);
    // Answering again the next day, and the parish's own: shown again.
    resetSharedHostCache();
    const back = await runParishWebsiteMatch(prisma, {
      fetcher: fetcher(PAGES),
      limit: 50,
      now: later(25 * HOUR),
    });
    expect(back.restored).toBe(1);
    expect((await payloadOf("c")).payload.verifiedFields).toEqual([
      "address",
      "postalCode",
      "website",
    ]);
    expect(await health("c")).toMatchObject({ verdict: "healthy" });
  });

  it("catches up an address-match website hidden on one reading: a second bad one keeps it hidden on two", async () => {
    const hiddenAt = await hiddenOnOneReading("a", "parked", 3);
    const spam = { ...PAGES, "https://stbrigid.example.org/": "<p>This domain is for sale!</p>" };
    const f = fetcher(spam);
    await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50 });
    // Read now, three days on, not in thirty.
    expect(f.asked).toContain("https://stbrigid.example.org/");
    expect((await payloadOf("a")).payload.verifiedFields).toEqual([]);
    expect(await check("a")).toMatchObject({ verdict: "stale", method: "address-match" });
    expect(await health("a")).toMatchObject({
      verdict: "parked",
      value: expect.objectContaining({ suppressedAt: hiddenAt, firstFoundAt: hiddenAt }),
    });
    // Settled: the next day it is not read again.
    await prisma.adminWorkerMemory.deleteMany({ where: { memoryKey: "parish-website-match" } });
    resetSharedHostCache();
    const next = fetcher(spam);
    await runParishWebsiteMatch(prisma, { fetcher: next, limit: 50, now: later(25 * HOUR) });
    expect(next.asked).not.toContain("https://stbrigid.example.org/");
  });

  it("shows again an address-match website hidden on one reading once its page shows the address", async () => {
    await hiddenOnOneReading("a", "moved-away", 2);
    const f = fetcher(PAGES);
    const out = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50 });
    expect(f.asked).toContain("https://stbrigid.example.org/");
    expect(out.confirmed).toBeGreaterThanOrEqual(1);
    expect((await payloadOf("a")).payload.verifiedFields).toEqual(["website"]);
    expect(await check("a")).toMatchObject({ verdict: "confirmed" });
    expect(await health("a")).toMatchObject({ verdict: "healthy" });
  });

  it("does nothing when switched off", async () => {
    process.env.PARISH_WEBSITE_CHECK = "off";
    try {
      const f = fetcher(PAGES);
      const out = await runParishWebsiteMatch(prisma, { fetcher: f, limit: 50 });
      expect(out.ran).toBe(false);
      expect(f.asked).toEqual([]);
      expect((await readParishWebsiteMatchSummary(prisma)).lastRun).toMatchObject({ paused: true });
    } finally {
      delete process.env.PARISH_WEBSITE_CHECK;
    }
  });
});
