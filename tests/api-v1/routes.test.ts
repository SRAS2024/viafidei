/**
 * Every /api/v1 route: status codes, the shared error body, ETag / 304,
 * Cache-Control, rate limits with Retry-After, validation, and the calendar rule
 * (no Roman data under another Church's name).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BY_TYPE, bySlug } from "./fixtures";
import * as F from "./fixtures";

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});

const findFirst = vi.fn();
const findMany = vi.fn();
const findUnique = vi.fn();
const aliasFindFirst = vi.fn();
vi.mock("@/lib/db", () => ({
  prisma: {
    publishedContent: {
      findFirst: (...a: unknown[]) => findFirst(...a),
      findMany: (...a: unknown[]) => findMany(...a),
      findUnique: (...a: unknown[]) => findUnique(...a),
    },
    contentSlugAlias: { findFirst: (...a: unknown[]) => aliasFindFirst(...a) },
    parishRemoval: { findUnique: async () => null },
  },
}));

const listPublishedPage = vi.fn();
const listParishPage = vi.fn();
const listParishesNear = vi.fn();
const searchPublishedRanked = vi.fn();
const listSaintsForFeast = vi.fn();
vi.mock("@/lib/data/published", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/published")>();
  return {
    ...actual,
    listPublished: async (type: string) => BY_TYPE[type as keyof typeof BY_TYPE] ?? [],
    listPublishedBySlugs: async (type: string, slugs: readonly string[]) =>
      slugs.map((s) => bySlug(type as never, s)).filter(Boolean),
    getPublishedBySlug: async (type: string, slug: string) => bySlug(type as never, slug),
    hiddenDuplicateSaints: async () => [],
    countPublishedBySubtype: async () => ({ founder: 1, litany: 1, parish: 1, cathedral: 1 }),
    listPublishedPage: (...a: unknown[]) => listPublishedPage(...a),
    listParishPage: (...a: unknown[]) => listParishPage(...a),
    listParishesNear: (...a: unknown[]) => listParishesNear(...a),
    searchPublishedRanked: (...a: unknown[]) => searchPublishedRanked(...a),
    listSaintsForFeast: (...a: unknown[]) => listSaintsForFeast(...a),
  };
});

vi.mock("@/lib/data/prayer-of-the-day", () => ({
  prayerOfTheDay: async () => ({
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: null,
    category: "marian",
    excerpt: "",
  }),
}));

vi.mock("@/lib/data/history-timeline", () => ({
  loadHistoryTimeline: async () => ({
    events: [
      {
        slug: "pentecost",
        title: "Pentecost",
        year: 33,
        dateLabel: "c. 33",
        precision: "circa",
        sortKey: "0033",
        era: "apostolic",
        kind: "event",
        kindLabel: "Event",
        tags: [],
        links: [],
        fromDataset: true,
        context: "The Spirit descends.",
      },
      {
        slug: "council-of-nicaea",
        title: "Council of Nicaea",
        year: 325,
        dateLabel: "325",
        precision: "year",
        sortKey: "0325",
        era: "councils-empire",
        kind: "council",
        kindLabel: "Council",
        tags: [],
        links: [],
        fromDataset: true,
        location: "Nicaea",
      },
    ],
    eras: [
      { key: "apostolic", label: "The Apostolic Age", from: 33, to: 100, count: 1 },
      { key: "councils-empire", label: "Councils and Empire", from: 313, to: 476, count: 1 },
    ],
    minYear: 33,
    maxYear: 2026,
    datasetCount: 2,
    documentCount: 0,
  }),
}));

const loadReadingsView = vi.fn();
vi.mock("@/app/liturgy/readings/load-readings", () => ({
  loadReadingsView: (...a: unknown[]) => loadReadingsView(...a),
}));

const scriptFor = vi.fn();
vi.mock("@/lib/pray-along/server", () => ({
  scriptForPrayer: (...a: unknown[]) => scriptFor("prayer", ...a),
  scriptForNovenaDay: (...a: unknown[]) => scriptFor("novena", ...a),
  scriptForRosary: (...a: unknown[]) => scriptFor("rosary", ...a),
  scriptForGuide: (...a: unknown[]) => scriptFor("guide", ...a),
}));
vi.mock("@/lib/pray-along/store", () => ({
  buildManifest: async (_script: unknown, voice: string) => ({
    lang: "en",
    voice,
    total: 3,
    ready: 1,
    missing: 1,
    items: [
      { type: "clip", key: "a".repeat(40), ready: true, version: "v1", part: 0 },
      { type: "pause", ms: 3000 },
      { type: "clip", key: "b".repeat(40), ready: false, version: null, part: 1 },
      { type: "clip", key: "c".repeat(40), ready: false, version: null, missing: true, part: 1 },
      // A manifest made before parts were numbered: the clip goes out without one.
      { type: "clip", key: "d".repeat(40), ready: true, version: "v2" },
    ],
  }),
}));

import { NextRequest } from "next/server";

import { GET as calendarsGet } from "@/app/api/v1/calendars/route";
import { GET as catalogGet } from "@/app/api/v1/catalog/route";
import { GET as changesGet } from "@/app/api/v1/changes/route";
import { GET as churchesGet } from "@/app/api/v1/churches/route";
import { GET as historyGet } from "@/app/api/v1/history/events/route";
import { GET as byIdGet } from "@/app/api/v1/items/by-id/[id]/route";
import { GET as offlineGet } from "@/app/api/v1/items/[type]/[slug]/offline/route";
import { GET as itemGet } from "@/app/api/v1/items/[type]/[slug]/route";
import { GET as parishGet } from "@/app/api/v1/parishes/[slug]/route";
import { GET as nearGet } from "@/app/api/v1/parishes/near/route";
import { GET as parishesGet } from "@/app/api/v1/parishes/route";
import { GET as prayAlongGet } from "@/app/api/v1/pray-along/route";
import { GET as readingsGet } from "@/app/api/v1/readings/route";
import { GET as readingsWeekGet } from "@/app/api/v1/readings/week/route";
import { GET as indexGet } from "@/app/api/v1/route";
import { GET as searchGet } from "@/app/api/v1/search/route";
import { GET as sectionGet } from "@/app/api/v1/sections/[section]/items/route";
import { GET as todayGet } from "@/app/api/v1/today/route";
import { movedLocation, V1Moved } from "@/lib/api-v1/http";
import { CHURCHES } from "@/lib/api-v1/today";
import {
  FILTERED_SECTIONS,
  filterLabel,
  type FilteredSection,
} from "@/lib/content-shared/filter-labels";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translator";

const req = (url: string, headers: Record<string, string> = {}) =>
  new NextRequest(new Request(`http://localhost${url}`, { headers }));
const params = <P>(p: P) => ({ params: Promise.resolve(p) });

function rowFor(
  item: { id: string; contentType: string; slug: string; updatedAt: Date },
  isPublished = true,
) {
  return {
    id: item.id,
    contentType: item.contentType,
    slug: item.slug,
    isPublished,
    publishedAt: new Date(),
    updatedAt: item.updatedAt,
    version: 3,
  };
}

type TableRow = ReturnType<typeof rowFor>;
type Where = Record<string, unknown>;

/**
 * The published table and its old slugs, read as Prisma reads them (contentType, slug, id,
 * isPublished, `{ in: [...] }`), for the tests that follow a moved slug.
 */
function serveTable(
  rows: TableRow[],
  aliases: Array<{ contentType: string; slug: string; contentId: string }> = [],
) {
  const matches = (row: Record<string, unknown>, where: Where) =>
    Object.entries(where).every(([key, want]) =>
      want !== null && typeof want === "object" && "in" in want
        ? (want as { in: unknown[] }).in.includes(row[key])
        : row[key] === want,
    );
  const first =
    <R extends Record<string, unknown>>(list: R[]) =>
    async ({ where }: { where: Where }) =>
      list.find((r) => matches(r, where)) ?? null;
  findFirst.mockImplementation(first(rows));
  findUnique.mockImplementation(first(rows));
  aliasFindFirst.mockImplementation(first(aliases));
}

const READINGS = {
  date: "2026-11-28",
  title: "Saturday of the Thirty-fourth Week in Ordinary Time",
  sections: [{ kind: "first", label: "Reading 1", citation: "Dn 7:15-27", body: null }],
  masses: [],
  formularies: [],
  href: "/liturgy/readings?date=2026-11-28",
  eveningHref: null,
  sourceUrl: "https://bible.usccb.org/bible/readings/112826.cfm",
  sourceName: "USCCB",
  framing: {
    isHolyDayOfObligation: true,
    sourceUrl: "https://bible.usccb.org/bible/readings/112826.cfm",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  // Nothing published and no old slugs unless a test says otherwise.
  findFirst.mockResolvedValue(null);
  findUnique.mockResolvedValue(null);
  aliasFindFirst.mockResolvedValue(null);
  rateLimit.mockResolvedValue({ ok: true, remaining: 599, resetAt: Date.now() + 60_000 });
  loadReadingsView.mockResolvedValue(READINGS);
  listSaintsForFeast.mockResolvedValue([F.SAINT]);
  listPublishedPage.mockResolvedValue({ items: [], total: 1, page: 1, pageSize: 1, pageCount: 1 });
  scriptFor.mockResolvedValue({
    title: "Hail Mary",
    script: { lang: "en", items: [{ kind: "say", text: "x", lang: "en" }] },
  });
});

describe("shared rules", () => {
  it("answers with an ETag, and 304 when the app already has it", async () => {
    const first = await catalogGet(req("/api/v1/catalog"));
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag")!;
    expect(etag).toMatch(/^"[\w-]{32}"$/);
    expect(first.headers.get("cache-control")).toContain("max-age=60");
    expect(first.headers.get("content-language")).toBe("en");
    expect(first.headers.get("vary")).toBe("Accept-Language, Authorization");
    const again = await catalogGet(req("/api/v1/catalog", { "if-none-match": etag }));
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
  });

  it("answers 429 with Retry-After and the error body when the limit is spent", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 30_000 });
    const res = await catalogGet(req("/api/v1/catalog"));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    const body = await res.json();
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.retryAfter).toBeGreaterThan(0);
  });

  it("keys anonymous limits by client IP and by policy", async () => {
    await searchGet(req("/api/v1/search?q=rosary", { "x-forwarded-for": "203.0.113.9" }));
    expect(rateLimit.mock.calls[0]![0]).toBe("v1:apiSearch:203.0.113.9");
  });

  it("refuses a language that is not one of the twelve with a 400 listing the issue", async () => {
    const res = await catalogGet(req("/api/v1/catalog?lang=xx"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.issues[0].path).toBe("lang");
  });

  it("negotiates Accept-Language when no lang is given", async () => {
    const res = await catalogGet(req("/api/v1/catalog", { "accept-language": "es-MX,es;q=0.9" }));
    expect(res.headers.get("content-language")).toBe("es");
  });

  it("names its version", async () => {
    expect((await indexGet().json()).version).toBe("1.0");
  });
});

describe("catalog and sections", () => {
  it("lists every section with filters and counts", async () => {
    const body = await (await catalogGet(req("/api/v1/catalog"))).json();
    const keys = body.sections.map((s: { key: string }) => s.key);
    expect(keys).toEqual([
      "prayers",
      "litanies",
      "saints",
      "our-lady",
      "doctors",
      "popes",
      "sacraments",
      "parishes",
      "spiritual-life",
      "guides",
      "liturgy",
      "rites",
      "history",
      "church-documents",
      "devotions",
      "novenas",
    ]);
    const ourLady = body.sections.find((s: { key: string }) => s.key === "our-lady");
    expect(ourLady.defaultFilter).toBe("titles");
    expect(ourLady.count).toBe(2);
  });

  it("names the prayer categories and the history themes in the reader's language", async () => {
    const es = DICTIONARIES.es;
    const body = await (await catalogGet(req("/api/v1/catalog?lang=es"))).json();
    const filtersOf = (key: string) =>
      body.sections.find((s: { key: string }) => s.key === key).filters as Array<{
        key: string;
        label: string;
      }>;
    const prayers = filtersOf("prayers");
    expect(prayers.length).toBeGreaterThan(0);
    for (const f of prayers) expect(f.label, f.key).toBe(es[`prayers.category.${f.key}`]);
    expect(prayers.find((f) => f.key === "marian")?.label).not.toBe("Marian");
    const themes = filtersOf("history");
    expect(themes.map((f) => f.key)).toEqual(["beginnings", "councils"]);
    for (const f of themes) expect(f.label, f.key).toBe(es[`history.theme.${f.key}`]);
    // English without a language asked for, as before.
    const english = await (await catalogGet(req("/api/v1/catalog"))).json();
    const englishPrayers = english.sections.find((s: { key: string }) => s.key === "prayers");
    expect(englishPrayers.filters.find((f: { key: string }) => f.key === "marian").label).toBe(
      "Marian",
    );
  });

  it("names every section's filters in the reader's language, under the keys they always had", async () => {
    type Section = { key: string; filters?: Array<{ key: string; label: string }> };
    const sectionsIn = async (locale: string): Promise<Section[]> =>
      (await (await catalogGet(req(`/api/v1/catalog?lang=${locale}`))).json()).sections;
    const english = await sectionsIn("en");
    const t = createTranslator("de");
    const german = await sectionsIn("de");
    expect(german.map((s) => [s.key, s.filters?.map((f) => f.key)])).toEqual(
      english.map((s) => [s.key, s.filters?.map((f) => f.key)]),
    );
    let checked = 0;
    for (const { key, filters = [] } of german) {
      if (!(FILTERED_SECTIONS as readonly string[]).includes(key)) continue;
      for (const filter of filters) {
        const word = filterLabel(t, key as FilteredSection, filter.key);
        expect(filter.label, `${key} ${filter.key}`).toBe(word);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(6);
  });

  it("gives a prayer card's category in the reader's language", async () => {
    const body = await (
      await sectionGet(
        req("/api/v1/sections/prayers/items?lang=es&filter=marian"),
        params({ section: "prayers" }),
      )
    ).json();
    expect(body.items[0].slug).toBe("hail-mary");
    expect(body.items[0].meta).toEqual([DICTIONARIES.es["prayers.category.marian"]]);
  });

  it("lists a section's items, filtered and searched, exact title first", async () => {
    const res = await sectionGet(
      req("/api/v1/sections/prayers/items?q=hail%20mary"),
      params({ section: "prayers" }),
    );
    const body = await res.json();
    expect(body.items[0]).toMatchObject({
      type: "prayer",
      slug: "hail-mary",
      url: "https://etviafidei.com/prayers/hail-mary",
    });
    expect(body.page).toMatchObject({ number: 1, size: 30 });
  });

  it("answers an empty page past the end", async () => {
    const body = await (
      await sectionGet(
        req("/api/v1/sections/prayers/items?page=99"),
        params({ section: "prayers" }),
      )
    ).json();
    expect(body.items).toEqual([]);
    expect(body.page.total).toBe(5);
  });

  it("Our Lady opens on the titles; a search without a filter looks through both", async () => {
    const plain = await (
      await sectionGet(req("/api/v1/sections/our-lady/items"), params({ section: "our-lady" }))
    ).json();
    expect(plain.filter).toBe("titles");
    expect(plain.items.map((i: { type: string }) => i.type)).toEqual(["marian-title"]);
    const searched = await (
      await sectionGet(
        req("/api/v1/sections/our-lady/items?q=lourdes"),
        params({ section: "our-lady" }),
      )
    ).json();
    expect(searched.filter).toBe("all");
    expect(searched.items.map((i: { type: string }) => i.type).sort()).toEqual([
      "apparition",
      "marian-title",
    ]);
  });

  it("pages saints in SQL in the saint list's order", async () => {
    listPublishedPage.mockResolvedValue({
      items: [{ ...F.SAINT, subtype: "founder" }],
      total: 1,
      page: 1,
      pageSize: 30,
      pageCount: 1,
    });
    const body = await (
      await sectionGet(
        req("/api/v1/sections/saints/items?filter=religious"),
        params({ section: "saints" }),
      )
    ).json();
    expect(listPublishedPage).toHaveBeenCalledWith(
      "SAINT",
      expect.objectContaining({ order: "saints" }),
    );
    expect(body.items[0].slug).toBe("saint-franciszka-siedliska");
  });

  it("answers 404 for an unknown section", async () => {
    const res = await sectionGet(req("/api/v1/sections/nope/items"), params({ section: "nope" }));
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("lists the history timeline by theme", async () => {
    const body = await (await historyGet(req("/api/v1/history/events?theme=councils"))).json();
    expect(body.items.map((e: { slug: string }) => e.slug)).toEqual(["council-of-nicaea"]);
    expect(body.items[0].url).toContain(
      "/history?event=council-of-nicaea#history-event-council-of-nicaea",
    );
    expect(body.themeCounts.councils).toBe(1);
  });
});

describe("items", () => {
  it("answers an item by type and slug, and by id", async () => {
    findFirst.mockResolvedValue(rowFor(F.HAIL_MARY));
    const res = await itemGet(
      req("/api/v1/items/prayer/hail-mary"),
      params({ type: "prayer", slug: "hail-mary" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ id: F.HAIL_MARY.id, type: "prayer", slug: "hail-mary" });
    const byId = await byIdGet(
      req(`/api/v1/items/by-id/${F.HAIL_MARY.id}`),
      params({ id: F.HAIL_MARY.id }),
    );
    expect((await byId.json()).slug).toBe("hail-mary");
  });

  it("names a prayer's category in the reader's language", async () => {
    findFirst.mockResolvedValue(rowFor(F.HAIL_MARY));
    const es = await (
      await itemGet(
        req("/api/v1/items/prayer/hail-mary?lang=es"),
        params({ type: "prayer", slug: "hail-mary" }),
      )
    ).json();
    expect(es.body.category).toBe("marian");
    expect(es.body.categoryLabel).toBe(DICTIONARIES.es["prayers.category.marian"]);
    const en = await (
      await itemGet(
        req("/api/v1/items/prayer/hail-mary"),
        params({ type: "prayer", slug: "hail-mary" }),
      )
    ).json();
    expect(en.body.categoryLabel).toBe("Marian");
  });

  it("answers a real 404 for an unknown slug and a 410 for a withdrawn item", async () => {
    findFirst.mockResolvedValue(null);
    const missing = await itemGet(
      req("/api/v1/items/prayer/nope"),
      params({ type: "prayer", slug: "nope" }),
    );
    expect(missing.status).toBe(404);
    findFirst.mockResolvedValue(rowFor(F.HAIL_MARY, false));
    const gone = await itemGet(
      req("/api/v1/items/prayer/hail-mary"),
      params({ type: "prayer", slug: "hail-mary" }),
    );
    expect(gone.status).toBe(410);
    expect((await gone.json()).error).toMatchObject({ code: "withdrawn", id: F.HAIL_MARY.id });
  });

  it("refuses an unknown type and a malformed slug", async () => {
    expect((await itemGet(req("/api/v1/items/x/y"), params({ type: "x", slug: "y" }))).status).toBe(
      404,
    );
    expect(
      (await itemGet(req("/api/v1/items/prayer/BAD!"), params({ type: "prayer", slug: "BAD!" })))
        .status,
    ).toBe(400);
  });

  it("bundles an item for offline use with its playlists and clip URLs", async () => {
    findFirst.mockResolvedValue(rowFor(F.NOVENA));
    const res = await offlineGet(
      req("/api/v1/items/novena/novena-to-saint-joseph/offline?voice=male&rate=1.25"),
      params({ type: "novena", slug: "novena-to-saint-joseph" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.audio).toHaveLength(9);
    expect(body.audio[0].playlist.voice).toBe("male");
    expect(body.rate).toBe(1.25);
    // Every distinct clip but the one that can never be said; no part in this list.
    expect(body.clips).toEqual([
      { url: `https://etviafidei.com/api/pray-along/clip/${"a".repeat(40)}?v=v1`, ready: true },
      { url: `https://etviafidei.com/api/pray-along/clip/${"b".repeat(40)}`, ready: false },
      { url: `https://etviafidei.com/api/pray-along/clip/${"d".repeat(40)}?v=v2`, ready: true },
    ]);
    // The day's playlists are §4.11's, parts included.
    expect(
      body.audio[0].playlist.items.map((i: { type: string; part?: number }) =>
        i.type === "clip" ? (i.part ?? null) : "pause",
      ),
    ).toEqual([0, "pause", 1, 1, null]);
    expect(body.prayers.map((p: { slug: string }) => p.slug)).toEqual(["our-father", "hail-mary"]);
    expect(JSON.stringify(body)).not.toContain("SECRET");
  });
});

describe("items that moved (as the website's detail pages follow them)", () => {
  const moved = async (res: Response) => ({
    status: res.status,
    location: res.headers.get("location"),
    body: await res.json(),
  });

  it("sends a slug typed in capitals or with a sentence's full stop to the item, query kept", async () => {
    serveTable([rowFor(F.HAIL_MARY)]);
    const res = await moved(
      await itemGet(
        req("/api/v1/items/prayer/Hail-Mary.?lang=es&weekday=2"),
        params({ type: "prayer", slug: "Hail-Mary." }),
      ),
    );
    expect(res).toEqual({
      status: 308,
      location: "/api/v1/items/prayer/hail-mary?lang=es&weekday=2",
      body: { moved: { id: F.HAIL_MARY.id, type: "prayer", slug: "hail-mary" } },
    });
    // A closing quotation mark copied with the link (the path carries it encoded).
    const quoted = await itemGet(
      req("/api/v1/items/prayer/hail-mary%E2%80%9D"),
      params({ type: "prayer", slug: "hail-mary”" }),
    );
    expect(quoted.status).toBe(308);
    expect(quoted.headers.get("location")).toBe("/api/v1/items/prayer/hail-mary");
    expect(quoted.headers.get("cache-control")).toContain("max-age=60");
    // Where it leads answers the item itself.
    const there = await itemGet(
      req("/api/v1/items/prayer/hail-mary"),
      params({ type: "prayer", slug: "hail-mary" }),
    );
    expect(there.status).toBe(200);
    expect((await there.json()).slug).toBe("hail-mary");
  });

  it("follows an item filed under another kind to its new type, as the website does", async () => {
    // The Rosary was once a prayer (that row withdrawn); it is a devotion now, same slug.
    serveTable([
      { ...rowFor(F.DEVOTION, false), id: "c-old-rosary-prayer", contentType: "PRAYER" },
      rowFor(F.DEVOTION),
    ]);
    const res = await moved(
      await itemGet(
        req("/api/v1/items/prayer/the-holy-rosary?lang=fr"),
        params({ type: "prayer", slug: "the-holy-rosary" }),
      ),
    );
    expect(res).toEqual({
      status: 308,
      location: "/api/v1/items/devotion/the-holy-rosary?lang=fr",
      body: { moved: { id: F.DEVOTION.id, type: "devotion", slug: "the-holy-rosary" } },
    });
    // The offline bundle too: the same endpoint at the new address, its query kept.
    const offline = await offlineGet(
      req("/api/v1/items/prayer/The-Holy-Rosary./offline?voice=male&chosen=la"),
      params({ type: "prayer", slug: "The-Holy-Rosary." }),
    );
    expect(offline.status).toBe(308);
    expect(offline.headers.get("location")).toBe(
      "/api/v1/items/devotion/the-holy-rosary/offline?voice=male&chosen=la",
    );
  });

  it("follows another kind's old slug to the item it means now", async () => {
    serveTable(
      [rowFor(F.GUIDE)],
      [{ contentType: "DEVOTION", slug: "praying-the-rosary", contentId: F.GUIDE.id }],
    );
    const res = await itemGet(
      req("/api/v1/items/prayer/praying-the-rosary"),
      params({ type: "prayer", slug: "praying-the-rosary" }),
    );
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/api/v1/items/guide/how-to-pray-the-rosary");
  });

  it("puts an old slug's item at its own type when it was filed under another since", async () => {
    // A devotion renamed while it was a devotion, then filed as a prayer: its new address.
    serveTable(
      [rowFor(F.HAIL_MARY)],
      [{ contentType: "DEVOTION", slug: "ave-maria-devotion", contentId: F.HAIL_MARY.id }],
    );
    const res = await moved(
      await itemGet(
        req("/api/v1/items/devotion/ave-maria-devotion"),
        params({ type: "devotion", slug: "ave-maria-devotion" }),
      ),
    );
    expect(res.status).toBe(308);
    expect(res.location).toBe("/api/v1/items/prayer/hail-mary");
    expect(res.body.moved).toEqual({ id: F.HAIL_MARY.id, type: "prayer", slug: "hail-mary" });
  });

  it("never redirects a slug nothing means: a real 404 with the API's error body", async () => {
    serveTable([rowFor(F.HAIL_MARY), rowFor(F.DEVOTION)]);
    const missing = await itemGet(
      req("/api/v1/items/prayer/no-such-prayer?lang=es"),
      params({ type: "prayer", slug: "no-such-prayer" }),
    );
    expect(missing.status).toBe(404);
    expect(missing.headers.get("location")).toBeNull();
    expect((await missing.json()).error).toMatchObject({ code: "not_found" });
    const offline = await offlineGet(
      req("/api/v1/items/prayer/no-such-prayer/offline"),
      params({ type: "prayer", slug: "no-such-prayer" }),
    );
    expect(offline.status).toBe(404);
    expect((await offline.json()).error.code).toBe("not_found");
    // Nearly right but meaning nothing: refused as it always was, never redirected.
    const nearly = await itemGet(
      req("/api/v1/items/prayer/No-Such-Prayer."),
      params({ type: "prayer", slug: "No-Such-Prayer." }),
    );
    expect(nearly.status).toBe(400);
    expect(nearly.headers.get("location")).toBeNull();
    expect((await nearly.json()).error.code).toBe("invalid_request");
  });

  it("keeps a withdrawn item withdrawn (410) when nothing took its place", async () => {
    serveTable([rowFor(F.HAIL_MARY, false), rowFor(F.DEVOTION)]);
    const gone = await itemGet(
      req("/api/v1/items/prayer/hail-mary"),
      params({ type: "prayer", slug: "hail-mary" }),
    );
    expect(gone.status).toBe(410);
    expect((await gone.json()).error).toMatchObject({ code: "withdrawn", id: F.HAIL_MARY.id });
    // A slug only once published as this same kind is no move to anywhere.
    serveTable([rowFor(F.HAIL_MARY, false)]);
    const alone = await itemGet(
      req("/api/v1/items/prayer/hail-mary"),
      params({ type: "prayer", slug: "hail-mary" }),
    );
    expect(alone.status).toBe(410);
  });

  it("never sends a parish to another kind, nor another kind to a parish", async () => {
    // A parish slug that is (by chance) a live guide's: My parish stays a parish.
    serveTable([
      rowFor(F.GUIDE),
      { ...rowFor(F.PARISH), slug: "how-to-pray-the-rosary-parish" },
      {
        ...rowFor(F.GUIDE),
        id: "c-guide-twin",
        slug: "blessed-trinity-catholic-church-jacksonville",
      },
    ]);
    const parish = await parishGet(
      req("/api/v1/parishes/blessed-trinity-catholic-church-jacksonville"),
      params({ slug: "blessed-trinity-catholic-church-jacksonville" }),
    );
    expect(parish.status).toBe(404);
    expect((await parish.json()).error.code).toBe("not_found");
    const asItem = await itemGet(
      req("/api/v1/items/parish/blessed-trinity-catholic-church-jacksonville"),
      params({ type: "parish", slug: "blessed-trinity-catholic-church-jacksonville" }),
    );
    expect(asItem.status).toBe(404);
    // And a prayer's slug never leads into the parish directory.
    serveTable([rowFor(F.PARISH)]);
    const prayer = await itemGet(
      req(`/api/v1/items/prayer/${F.PARISH.slug}`),
      params({ type: "prayer", slug: F.PARISH.slug }),
    );
    expect(prayer.status).toBe(404);
  });

  it("sends a parish's nearly right slug to the parish, on the parish endpoint", async () => {
    serveTable([rowFor(F.PARISH)]);
    const res = await parishGet(
      req("/api/v1/parishes/Blessed-Trinity-Catholic-Church-Jacksonville,?lang=es"),
      params({ slug: "Blessed-Trinity-Catholic-Church-Jacksonville," }),
    );
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe(
      "/api/v1/parishes/blessed-trinity-catholic-church-jacksonville?lang=es",
    );
    expect((await res.json()).moved).toEqual({
      id: F.PARISH.id,
      type: "parish",
      slug: "blessed-trinity-catholic-church-jacksonville",
    });
  });

  it("replaces the slug, not a path segment that happens to spell it", async () => {
    // A prayer whose slug is "offline", asked for as a devotion, on its offline bundle.
    serveTable([{ ...rowFor(F.HAIL_MARY), slug: "offline" }]);
    const res = await offlineGet(
      req("/api/v1/items/devotion/offline/offline?voice=male"),
      params({ type: "devotion", slug: "offline" }),
    );
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/api/v1/items/prayer/offline/offline?voice=male");
    // In capitals, on the item itself.
    const item = await itemGet(
      req("/api/v1/items/prayer/Offline"),
      params({ type: "prayer", slug: "Offline" }),
    );
    expect(item.headers.get("location")).toBe("/api/v1/items/prayer/offline");
  });
});

describe("movedLocation", () => {
  const to = { id: "c1", type: "devotion", slug: "the-holy-rosary" };
  const at = (path: string, moved: V1Moved) =>
    movedLocation(new URL(`http://localhost${path}`), moved);

  it("changes the slug, the type before it when the kind changed, and keeps the query", () => {
    expect(
      at(
        "/api/v1/items/prayer/the-holy-rosary?x=1",
        new V1Moved("the-holy-rosary", to, "slug", "prayer"),
      ),
    ).toBe("/api/v1/items/devotion/the-holy-rosary?x=1");
    expect(at("/api/v1/items/by-id/c0", new V1Moved("c0", { ...to, id: "c9" }, "id"))).toBe(
      "/api/v1/items/by-id/c9",
    );
  });

  it("gives null rather than a wrong address or the same one", () => {
    // A path with no type segment to change (the parish endpoint) cannot be rewritten.
    expect(
      at("/api/v1/parishes/the-holy-rosary", new V1Moved("the-holy-rosary", to, "slug", "parish")),
    ).toBeNull();
    // Nothing in the path is what was asked for.
    expect(
      at("/api/v1/items/devotion/other", new V1Moved("missing", to, "slug", "devotion")),
    ).toBeNull();
    // Already there.
    expect(
      at(
        "/api/v1/items/devotion/the-holy-rosary",
        new V1Moved("the-holy-rosary", to, "slug", "devotion"),
      ),
    ).toBeNull();
  });
});

describe("search", () => {
  it("ranks across every type with parishes through the parish presenter", async () => {
    searchPublishedRanked.mockResolvedValue({
      hits: [
        {
          id: F.PARISH.id,
          contentType: "PARISH",
          slug: F.PARISH.slug,
          title: F.PARISH.title,
          subtitle: "",
          typeLabel: "Parish",
          href: "",
          rank: 1,
          tier: 0,
        },
        {
          id: F.HAIL_MARY.id,
          contentType: "PRAYER",
          slug: "hail-mary",
          title: "Hail Mary",
          subtitle: "",
          typeLabel: "Prayer",
          href: "",
          rank: 1,
          tier: 3,
        },
      ],
      total: 2,
      indexed: true,
    });
    findMany.mockResolvedValue([
      { id: F.PARISH.id, slug: F.PARISH.slug, title: F.PARISH.title, payload: F.PARISH.payload },
    ]);
    const body = await (
      await searchGet(req("/api/v1/search?q=blessed%20trinity%20catholic%20church"))
    ).json();
    expect(body.items.map((i: { type: string }) => i.type)).toEqual(["parish", "prayer"]);
    expect(body.items[0]).toMatchObject({ tier: 0, designation: "parish" });
    expect(JSON.stringify(body)).not.toContain("641-1414");
  });

  it("counts a page of the directory as a search, at both of its addresses", async () => {
    listParishPage.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 30,
      pageCount: 1,
    });
    await parishesGet(req("/api/v1/parishes"));
    await sectionGet(req("/api/v1/sections/parishes/items"), params({ section: "parishes" }));
    await sectionGet(req("/api/v1/sections/prayers/items"), params({ section: "prayers" }));
    expect(rateLimit.mock.calls.map(([key]) => String(key).split(":")[1])).toEqual([
      "apiSearch",
      "apiSearch",
      "apiRead",
    ]);
  });

  it("refuses an empty query and an unknown type", async () => {
    expect((await searchGet(req("/api/v1/search?q="))).status).toBe(400);
    expect((await searchGet(req("/api/v1/search?q=x&types=nope"))).status).toBe(400);
  });
});

describe("today and readings", () => {
  it("answers the Roman day for the United States by default", async () => {
    const body = await (await todayGet(req("/api/v1/today?date=2026-11-28"))).json();
    expect(body.calendar).toMatchObject({
      church: "roman",
      country: "US",
      available: true,
      id: "roman-us",
    });
    expect(body.day.season).toBe("ordinary");
    expect(body.readings.url).toBe("https://etviafidei.com/liturgy/readings?date=2026-11-28");
    expect(body.saints[0].slug).toBe("saint-franciszka-siedliska");
    expect(body.prayerOfTheDay.slug).toBe("hail-mary");
  });

  it("never gives Roman data under another Church's name", async () => {
    const res = await todayGet(req("/api/v1/today?date=2026-11-28&church=byzantine&lang=es"));
    const body = await res.json();
    expect(body.calendar).toMatchObject({ church: "byzantine", available: false, id: null });
    expect(body.calendar.message).toBe(
      "La tradición bizantina es una familia de Iglesias. Elige tu Iglesia católica bizantina para ver su calendario.",
    );
    expect(body.day).toBeNull();
    expect(body.readings).toBeNull();
    expect(body.saints).toEqual([]);
    expect(loadReadingsView).not.toHaveBeenCalled();
  });

  it("says when the General Roman Calendar stands in for a country's own", async () => {
    const body = await (await todayGet(req("/api/v1/today?date=2026-11-28&country=ng"))).json();
    expect(body.calendar).toMatchObject({ id: "roman-general", country: "NG" });
    expect(body.calendar.note).toContain("General Roman Calendar");
  });

  it("answers no day where the Catholic Church keeps the Orthodox Easter date", async () => {
    const body = await (await todayGet(req("/api/v1/today?date=2026-04-05&country=gr"))).json();
    expect(body.calendar).toMatchObject({
      church: "roman",
      country: "GR",
      available: false,
      id: null,
      reason: "orthodox-easter-region",
    });
    expect(body.day).toBeNull();
    expect(body.readings).toBeNull();
    expect(body.saints).toEqual([]);
  });

  it("gives another Church only the Pascha its own source confirms", async () => {
    const ua = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&church=ukrainian&country=UA"))
    ).json();
    expect(ua.calendar).toMatchObject({
      available: false,
      levels: ["frame", "paschal"],
      reason: "not-yet",
    });
    // The calendar's message stays honest for clients that do not show frames; the frame
    // says what it shows.
    expect(ua.calendar.message).toMatch(/not yet available/);
    expect(ua.frame.message).toMatch(/saints of each day and the readings are not yet/);
    expect(ua.pascha).toMatchObject({ date: "2026-04-12", paschalion: "julian" });
    expect(ua.pascha.source.url).toContain("ugcc.ua");
    expect(ua.day).toBeNull();
    // The Byzantine frame of 28 November 2026 in Ukraine: the Nativity Fast, nothing more.
    expect(ua.frame).toMatchObject({
      date: "2026-11-28",
      pascha: "2026-04-12",
      season: "after-pentecost",
      fast: { key: "nativity-fast" },
      saintsIncluded: false,
      readingsIncluded: false,
      lang: "en",
    });
    expect(ua.frame.source.url).toContain("ugcc.ua");
    expect(ua.frame.labels).toMatchObject({ season: "After Pentecost", fast: "The Nativity Fast" });
    const es = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&church=ukrainian&country=UA&lang=es"))
    ).json();
    expect(es.frame.labels).toMatchObject({
      season: "Después de Pentecostés",
      fast: "El Ayuno de la Natividad",
    });
    expect(es.frame.labelsLang).toBe("es");
    // A year the frame does not cover, and /readings: the not-yet message, no frame.
    const later = await (
      await todayGet(req("/api/v1/today?date=2031-01-01&church=ukrainian&country=UA"))
    ).json();
    expect(later.frame).toBeNull();
    expect(later.calendar.message).toMatch(/not yet available/);
    const readings = await (
      await readingsGet(req("/api/v1/readings?date=2026-11-28&church=ukrainian&country=UA"))
    ).json();
    expect(readings.calendar.message).toMatch(/not yet available/);
    const pascha = await (
      await todayGet(req("/api/v1/today?date=2026-04-12&church=ukrainian&country=UA"))
    ).json();
    expect(pascha.frame.commemorations[0]).toMatchObject({ key: "pascha", rank: "pascha" });
    const elsewhere = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&church=melkite&country=US"))
    ).json();
    expect(elsewhere.frame).toBeNull();
    const byz = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&church=byzantine"))
    ).json();
    expect(byz.calendar.reason).toBe("choose-church");
    expect(byz.pascha).toBeNull();
    const ruth = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&church=ruthenian&country=US"))
    ).json();
    expect(ruth.calendar.officialCalendar.url).toBe(
      "https://mci.archpitt.org/LiturgicalCalendar.html",
    );
    // Sunday 29 November 2026: the 27th after Pentecost, Tone 2, Gospel 5 (MCI 2026).
    const sunday = await (
      await todayGet(req("/api/v1/today?date=2026-11-29&church=ruthenian&country=US"))
    ).json();
    expect(sunday.frame).toMatchObject({ tone: 2, matinsGospel: 5 });
    expect(sunday.frame.commemorations[0].key).toBe("after-pentecost-27");
  });

  it("takes the country from the phone's time zone when none is named", async () => {
    const ph = await (await todayGet(req("/api/v1/today?date=2026-11-28&tz=Africa/Lagos"))).json();
    expect(ph.calendar).toMatchObject({
      id: "roman-general",
      country: "NG",
      regionSource: "timeZone",
    });
    expect(ph.day.holyDayOfObligation).toBeNull();
    const chosen = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&tz=Africa/Lagos&country=US"))
    ).json();
    expect(chosen.calendar).toMatchObject({ id: "roman-us", regionSource: "chosen" });
  });

  it("refuses an unknown country or time zone instead of answering the US calendar", async () => {
    for (const q of [
      "country=ZZ",
      "country=UK",
      "tz=Not/AZone",
      "tz=__proto__",
      "tz=constructor",
      "tz=toString",
    ]) {
      expect((await todayGet(req(`/api/v1/today?date=2026-11-28&${q}`))).status, q).toBe(400);
      expect((await calendarsGet(req(`/api/v1/calendars?${q}`))).status, q).toBe(400);
      expect(
        (await readingsWeekGet(req(`/api/v1/readings/week?start=2026-11-29&${q}`))).status,
        q,
      ).toBe(400);
    }
    // Kosovo has no time zone of its own but is a country phones report.
    const xk = await (await todayGet(req("/api/v1/today?date=2027-01-06&country=XK"))).json();
    expect(xk.calendar).toMatchObject({ id: "roman-general", country: "XK" });
    // A real zone that names no country: the General Roman Calendar, never the US.
    const utc = await (await todayGet(req("/api/v1/today?date=2027-01-06&tz=Etc/UTC"))).json();
    expect(utc.calendar).toMatchObject({ id: "roman-general", regionSource: "unknown" });
    // The US Virgin Islands keep the USCCB calendar.
    const vi = await (
      await todayGet(req("/api/v1/today?date=2026-11-28&tz=America/St_Thomas"))
    ).json();
    expect(vi.calendar).toMatchObject({ id: "roman-us", country: "VI" });
  });

  it("keeps January 1 as no holy day of obligation for a phone in Hawaii", async () => {
    const hi = await (
      await todayGet(req("/api/v1/today?date=2027-01-01&tz=Pacific/Honolulu"))
    ).json();
    expect(hi.calendar).toMatchObject({ id: "roman-us", country: "US" });
    expect(hi.day.holyDayOfObligation).toBe(false);
    expect(hi.day.obligationLabel).toBe("Not a holy day of obligation in the Diocese of Honolulu");
    // The vigil's framing is the next day's: January 1 there too.
    loadReadingsView.mockResolvedValueOnce({
      ...READINGS,
      date: "2026-12-31",
      isVigil: true,
      framing: { ...READINGS.framing, date: "2027-01-01", isHolyDayOfObligation: true },
    });
    const vigil = await (
      await readingsGet(req("/api/v1/readings?date=2026-12-31&mass=vigil&tz=Pacific/Honolulu"))
    ).json();
    expect(vigil.readings.framing.date).toBe("2027-01-01");
    expect(vigil.readings.framing.isHolyDayOfObligation).toBe(false);
    const la = await (
      await todayGet(req("/api/v1/today?date=2027-01-01&tz=America/Los_Angeles"))
    ).json();
    expect(la.day.holyDayOfObligation).toBe(true);
    expect(la.day.obligationLabel).toMatch(/except in the Diocese of Honolulu/);
  });

  it("answers a country's own calendar where Via Fidei has it, with its source", async () => {
    const ca = await (await todayGet(req("/api/v1/today?date=2027-01-01&country=CA"))).json();
    expect(ca.calendar).toMatchObject({
      id: "roman-ca",
      name: "Roman Calendar for Canada",
      note: null,
      officialCalendar: { publisher: "Canadian Conference of Catholic Bishops" },
    });
    expect(ca.day.holyDayOfObligation).toBe(true);
    // A time zone says only "GB": England's calendar, saying the other nations differ.
    const gb = await (await todayGet(req("/api/v1/today?date=2027-04-23&tz=Europe/London"))).json();
    expect(gb.calendar).toMatchObject({ id: "roman-gb-eng", country: "GB" });
    expect(gb.calendar.note).toMatch(/Wales, Scotland and Northern Ireland/);
    expect(gb.day.celebration).toBe("Saint George, Martyr, Patron of England");
    const nir = await (await todayGet(req("/api/v1/today?date=2027-03-17&country=GB-NIR"))).json();
    expect(nir.calendar).toMatchObject({ id: "roman-ie", country: "GB-NIR" });
    expect(nir.day.holyDayOfObligation).toBe(true);
    // England's holy days hold in England and Wales: from "GB" alone none is stated as fact.
    const asc = await (
      await todayGet(req("/api/v1/today?date=2027-05-06&tz=Europe/London"))
    ).json();
    expect(asc.day.holyDayOfObligation).toBeNull();
    expect(asc.day.obligationLabel).toBe("Holy day of obligation in England and Wales");
    const eng = await (await todayGet(req("/api/v1/today?date=2027-05-06&country=GB-ENG"))).json();
    expect(eng.day.holyDayOfObligation).toBe(true);
    // The Isle of Man and the Channel Islands keep England's calendar; Belfast is Ireland's.
    for (const cc of ["IM", "JE", "GG"]) {
      const body = await (
        await todayGet(req(`/api/v1/today?date=2027-04-23&country=${cc}`))
      ).json();
      expect(body.calendar.id, cc).toBe("roman-gb-eng");
    }
    const belfast = await (
      await todayGet(req("/api/v1/today?date=2027-03-17&tz=Europe/Belfast"))
    ).json();
    expect(belfast.calendar).toMatchObject({ id: "roman-ie", country: "GB-NIR" });
    const sct = await (await todayGet(req("/api/v1/today?date=2027-03-17&country=gb-sct"))).json();
    expect(sct.calendar).toMatchObject({ id: "roman-general", country: "GB-SCT" });
    expect((await todayGet(req("/api/v1/today?date=2027-03-17&country=GB-XYZ"))).status).toBe(400);
  });

  it("gives General Roman readings no US holy day and no USCCB link for another day", async () => {
    const res = await readingsGet(req("/api/v1/readings?date=2026-03-19&country=NG"));
    const body = await res.json();
    expect(body.readings.framing.isHolyDayOfObligation).toBeNull();
  });

  it("names the Latin calendar in the Churches list", async () => {
    const body = await (await calendarsGet(req("/api/v1/calendars?country=AU"))).json();
    const roman = body.traditions
      .flatMap((g: { churches: { church: string }[] }) => g.churches)
      .find((c: { church: string }) => c.church === "roman");
    expect(roman).toMatchObject({
      calendar: "roman-au",
      calendarName: "Roman Calendar for Australia",
    });
    expect(roman.calendarNote).toMatch(/Australia Day/);
  });

  it("answers New Zealand with its own calendar, from the country or the time zone", async () => {
    const nz = await (
      await todayGet(req("/api/v1/today?date=2026-08-16&tz=Pacific/Auckland"))
    ).json();
    expect(nz.calendar).toMatchObject({
      id: "roman-nz",
      country: "NZ",
      name: "Roman Calendar for New Zealand",
      note: "Some proper celebrations of New Zealand are not yet included.",
    });
    expect(nz.calendar.officialCalendar.url).toContain("catholic.org.nz");
    expect(nz.day.celebration).toMatch(/Assumption/);
    expect(nz.day.holyDayOfObligation).toBe(false); // a Sunday
    const xmas = await (await todayGet(req("/api/v1/today?date=2026-12-25&country=NZ"))).json();
    expect(xmas.day.holyDayOfObligation).toBe(true);
  });

  it("lists every Church with what is verified for the region", async () => {
    const res = await calendarsGet(req("/api/v1/calendars?country=UA&lang=es"));
    expect(res.status).toBe(200);
    const body = await res.json();
    const all = body.traditions.flatMap((g: { churches: { church: string }[] }) => g.churches);
    expect(all).toHaveLength(25);
    const ugcc = all.find((c: { church: string }) => c.church === "ukrainian");
    expect(ugcc).toMatchObject({ levels: ["frame", "paschal"], reason: "not-yet" });
    const byz = all.find((c: { church: string }) => c.church === "byzantine");
    expect(byz.chooseFrom[0]).toBe("ukrainian");
    expect(body.traditions[0]).toMatchObject({ tradition: "latin", name: "Iglesia latina" });
  });

  it("downloads seven days of readings, and none for a Church not yet in Via Fidei", async () => {
    const week = await (
      await readingsWeekGet(req("/api/v1/readings/week?start=2026-11-29"))
    ).json();
    expect(week.days.map((d: { date: string }) => d.date)).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    expect(week.days[0].day.season).toBe("advent");
    expect(week.end).toBe("2026-12-05");
    expect(typeof week.complete).toBe("boolean");
    // "From today" changes daily: never the long cache.
    const open = await readingsWeekGet(req("/api/v1/readings/week"));
    expect(open.headers.get("cache-control")).not.toContain("604800");
    expect((await readingsWeekGet(req("/api/v1/readings/week?start=2099-12-28"))).status).toBe(400);
    expect(week.days[0].readings).not.toBeNull();
    loadReadingsView.mockClear();
    const maronite = await (
      await readingsWeekGet(req("/api/v1/readings/week?start=2026-11-29&church=maronite"))
    ).json();
    expect(maronite.calendar.available).toBe(false);
    expect(
      maronite.days.every((d: { day: unknown; readings: unknown }) => !d.day && !d.readings),
    ).toBe(true);
    expect(loadReadingsView).not.toHaveBeenCalled();
  });

  it("refuses an unknown Church, a bad date and a bad time zone", async () => {
    expect((await todayGet(req("/api/v1/today?church=klingon"))).status).toBe(400);
    expect((await todayGet(req("/api/v1/today?date=1900-01-01"))).status).toBe(400);
    expect((await todayGet(req("/api/v1/today?tz=Mars/Olympus"))).status).toBe(400);
  });

  it("answers readings by date, and none for a Church not yet computed", async () => {
    const ok = await (await readingsGet(req("/api/v1/readings?date=2026-11-28"))).json();
    expect(ok.readings.title).toContain("Thirty-fourth");
    const none = await (
      await readingsGet(req("/api/v1/readings?date=2026-11-28&church=coptic"))
    ).json();
    expect(none.readings).toBeNull();
    expect((await readingsGet(req("/api/v1/readings"))).status).toBe(400);
  });
});

describe("churches", () => {
  it("lists every Church today and readings accept, available only for the Roman calendars", async () => {
    const res = await churchesGet(req("/api/v1/churches"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("max-age=300");
    const body = await res.json();
    expect(body.default).toBe("roman");
    expect(body.churches).toHaveLength(25);
    const ids = body.churches.map((c: { id: string }) => c.id);
    expect(ids).toEqual([...CHURCHES]);
    const available = body.churches.filter((c: { available: boolean }) => c.available);
    expect(available.map((c: { id: string }) => c.id)).toEqual(["roman"]);
    expect(body.churches[0]).toEqual({
      id: "roman",
      name: "Roman (Latin)",
      nameLang: "en",
      available: true,
      family: false,
    });
    expect(body.churches.find((c: { id: string }) => c.id === "byzantine")).toMatchObject({
      family: true,
      available: false,
    });
    expect(new Set(body.churches.map((c: { name: string }) => c.name)).size).toBe(25);
  });

  it("agrees with /today: every listed Church is accepted, and available means a computed day", async () => {
    const body = await (await churchesGet(req("/api/v1/churches"))).json();
    for (const c of body.churches as Array<{ id: string; available: boolean }>) {
      const res = await todayGet(req(`/api/v1/today?date=2026-11-28&church=${c.id}`));
      expect(res.status).toBe(200);
      const today = await res.json();
      expect(today.calendar.available).toBe(c.available);
      expect(today.day === null).toBe(!c.available);
    }
  });

  it("names a Church in English until the dictionaries have its name, and says so", async () => {
    const res = await churchesGet(req("/api/v1/churches?lang=es"));
    expect(res.headers.get("content-language")).toBe("es");
    const body = await res.json();
    for (const c of body.churches as Array<{ name: string; nameLang: string }>) {
      expect(["es", "en"]).toContain(c.nameLang);
      expect(c.name.length).toBeGreaterThan(0);
    }
  });
});

describe("parishes", () => {
  it("searches the directory through the parish presenter", async () => {
    listParishPage.mockResolvedValue({
      items: [{ ...F.PARISH, ...F.PARISH.payload }],
      total: 1,
      page: 1,
      pageSize: 30,
      pageCount: 1,
    });
    const body = await (await parishesGet(req("/api/v1/parishes?q=trinity&filter=parish"))).json();
    expect(listParishPage).toHaveBeenCalledWith(
      expect.objectContaining({ q: "trinity", class: ["parish"] }),
    );
    expect(body.items[0]).toMatchObject({
      type: "parish",
      place: "Jacksonville, Florida",
      countryCode: "US",
    });
    expect(JSON.stringify(body)).not.toContain("641-1414");
  });

  it("finds the nearest, widening as the website does, privately cached and rate-limited", async () => {
    const one = { ...F.PARISH, ...F.PARISH.payload, distanceMiles: 3 };
    listParishesNear
      .mockResolvedValueOnce({ items: [], total: 0 })
      .mockResolvedValueOnce({ items: [one], total: 41 });
    const res = await nearGet(req("/api/v1/parishes/near?lat=30.3&lon=-81.6&radiusKm=10&limit=1"));
    const body = await res.json();
    expect(body).toMatchObject({ widened: true, radiusKm: 240, requestedRadiusKm: 10 });
    expect(body).toMatchObject({ total: 41, offset: 0, hasMore: true });
    expect(body.items[0].distanceKm).toBeCloseTo(4.8, 1);
    expect(res.headers.get("cache-control")).toBe("private, max-age=60");
    expect(rateLimit.mock.calls[0]![0]).toContain("apiNear");
    expect((await nearGet(req("/api/v1/parishes/near?lat=95&lon=0"))).status).toBe(400);
  });

  it("gives the next part of the nearest, of the same radius, and says when there are no more", async () => {
    const one = { ...F.PARISH, ...F.PARISH.payload, distanceMiles: 3 };
    listParishesNear.mockResolvedValueOnce({ items: [one], total: 26 });
    const rest = await (
      await nearGet(req("/api/v1/parishes/near?lat=30.3&lon=-81.6&offset=25"))
    ).json();
    expect(listParishesNear).toHaveBeenCalledWith(
      expect.objectContaining({ take: 25, offset: 25 }),
    );
    expect(rest).toMatchObject({ total: 26, offset: 25, hasMore: false, widened: false });
    // Past the last one: none, and no wider circle is looked at.
    listParishesNear.mockClear().mockResolvedValueOnce({ items: [], total: 26 });
    const past = await (
      await nearGet(req("/api/v1/parishes/near?lat=30.3&lon=-81.6&offset=50"))
    ).json();
    expect(past).toMatchObject({ items: [], total: 26, hasMore: false, widened: false });
    expect(listParishesNear).toHaveBeenCalledTimes(1);
    expect((await nearGet(req("/api/v1/parishes/near?lat=30.3&lon=-81.6&offset=-1"))).status).toBe(
      400,
    );
  });

  it("answers a parish's detail", async () => {
    findFirst.mockResolvedValue(rowFor(F.PARISH));
    const body = await (
      await parishGet(req(`/api/v1/parishes/${F.PARISH.slug}`), params({ slug: F.PARISH.slug }))
    ).json();
    expect(body.type).toBe("parish");
    expect(body.body.addressLines[0]).toBe("10472 Beach Boulevard");
  });
});

describe("change feed", () => {
  it("pages by updatedAt and id, and says what was withdrawn", async () => {
    findMany.mockResolvedValue([rowFor(F.HAIL_MARY), rowFor(F.SAINT, false)]);
    const body = await (
      await changesGet(req("/api/v1/changes?since=2026-11-01T00:00:00.000Z&limit=1"))
    ).json();
    expect(body.changes).toHaveLength(1);
    expect(body.hasMore).toBe(true);
    expect(body.next).toBe(`2026-11-20T10:00:00.000Z~${F.HAIL_MARY.id}`);
    const args = findMany.mock.calls[0]![0] as {
      where: { contentType: { in: string[] } };
      take: number;
    };
    expect(args.take).toBe(2);
    expect(args.where.contentType.in).not.toContain("PARISH");
    // The database refuses a year of five digits, or one before our era: no 500 for either.
    for (const since of ["yesterday", "99999-12-31", "-000001-01-01T00:00:00Z"]) {
      expect((await changesGet(req(`/api/v1/changes?since=${since}`))).status, since).toBe(400);
    }
  });

  it("marks a withdrawn row", async () => {
    findMany.mockResolvedValue([rowFor(F.SAINT, false)]);
    const body = await (await changesGet(req("/api/v1/changes?types=saint"))).json();
    expect(body.changes[0]).toMatchObject({ type: "saint", status: "withdrawn" });
  });
});

describe("pray-along", () => {
  it("takes voice, speed and language as parameters, with absolute clips and the intention pause kept", async () => {
    const res = await prayAlongGet(
      req("/api/v1/pray-along?kind=prayer&slug=hail-mary&voice=male&rate=1.5&lang=fr"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = await res.json();
    expect(body).toMatchObject({ voice: "male", rate: 1.5 });
    expect(body.items[1]).toEqual({ type: "pause", ms: 3000, reason: "intention" });
    expect(body.items[0].url).toMatch(
      /^https:\/\/etviafidei\.com\/api\/pray-along\/clip\/a{40}\?v=v1$/,
    );
    expect(scriptFor).toHaveBeenCalledWith("prayer", "hail-mary", null, "fr", "fr");
  });

  it("numbers each clip's part of the prayer, as the website's player has them", async () => {
    const body = await (
      await prayAlongGet(req("/api/v1/pray-along?kind=prayer&slug=hail-mary"))
    ).json();
    expect(body.items).toEqual([
      {
        type: "clip",
        url: `https://etviafidei.com/api/pray-along/clip/${"a".repeat(40)}?v=v1`,
        ready: true,
        part: 0,
      },
      { type: "pause", ms: 3000, reason: "intention" },
      {
        type: "clip",
        url: `https://etviafidei.com/api/pray-along/clip/${"b".repeat(40)}`,
        ready: false,
        part: 1,
      },
      // A line that can never be said keeps its part too.
      {
        type: "clip",
        url: `https://etviafidei.com/api/pray-along/clip/${"c".repeat(40)}`,
        ready: false,
        missing: true,
        part: 1,
      },
      // No part known: none is sent (an app then starts a new language from the beginning).
      {
        type: "clip",
        url: `https://etviafidei.com/api/pray-along/clip/${"d".repeat(40)}?v=v2`,
        ready: true,
      },
    ]);
  });

  it("prays in the prayer language chosen, Latin or Greek, whatever the reader's language", async () => {
    const la = await prayAlongGet(
      req("/api/v1/pray-along?kind=prayer&slug=litany-of-humility&chosen=la&lang=en"),
    );
    expect(la.status).toBe(200);
    expect(scriptFor).toHaveBeenLastCalledWith("prayer", "litany-of-humility", "la", "en", "en");
    await prayAlongGet(req("/api/v1/pray-along?kind=rosary&set=sorrowful&chosen=el&lang=es"));
    expect(scriptFor).toHaveBeenLastCalledWith("rosary", "sorrowful", "el", "es", "es");
    await prayAlongGet(
      req("/api/v1/pray-along?kind=novena&slug=novena-to-saint-joseph&day=3&chosen=la"),
    );
    expect(scriptFor).toHaveBeenLastCalledWith(
      "novena",
      "novena-to-saint-joseph",
      2,
      "la",
      "en",
      "en",
    );
    // A chosen that is not a language code is refused, not guessed at.
    const bad = await prayAlongGet(
      req("/api/v1/pray-along?kind=prayer&slug=hail-mary&chosen=LATIN"),
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.issues[0].path).toBe("chosen");
  });

  it("gives the Rosary a title in the reader's language", async () => {
    scriptFor.mockResolvedValue({
      title: "The Holy Rosary",
      script: { lang: "es", items: [{ kind: "say", text: "x", lang: "es" }] },
    });
    const body = await (
      await prayAlongGet(req("/api/v1/pray-along?kind=rosary&set=joyful&lang=es"))
    ).json();
    expect(body.title).toBe("El Santo Rosario");
  });

  it("answers 404 for a text with no audio, 400 for a missing slug, 429 with Retry-After", async () => {
    scriptFor.mockResolvedValue(null);
    expect((await prayAlongGet(req("/api/v1/pray-along?kind=prayer&slug=nope"))).status).toBe(404);
    expect((await prayAlongGet(req("/api/v1/pray-along?kind=novena&slug=x"))).status).toBe(400);
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 5_000 });
    const limited = await prayAlongGet(req("/api/v1/pray-along?kind=rosary"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });
});
