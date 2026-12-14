/**
 * Chunked sitemap data (src/lib/data/sitemap.ts).
 *
 * One `<urlset>` may hold 50,000 URLs; the site's content goals sum to more
 * than 210,000. Past the limit Search Console rejects the file outright and
 * stops discovering new content — so the index/chunk split is a correctness
 * requirement, not an optimisation.
 */
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const groupBy = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    publishedContent: {
      findMany: (...args: unknown[]) => findMany(...args),
      groupBy: (...args: unknown[]) => groupBy(...args),
    },
  },
}));

import { memoClear, memoStats } from "@/lib/cache/memo";
import {
  SITEMAP_CHUNK_SIZE,
  listSitemapChunks,
  listSitemapUrls,
  renderUrlset,
  sitemapChunkGzip,
} from "@/lib/data/sitemap";

beforeEach(() => {
  vi.clearAllMocks();
  memoClear();
});

describe("listSitemapChunks", () => {
  it("splits a content type that exceeds the per-file limit", async () => {
    groupBy.mockResolvedValue([
      {
        contentType: "PARISH",
        _count: { _all: SITEMAP_CHUNK_SIZE * 2 + 1 },
        _max: { updatedAt: new Date("2026-09-01") },
      },
      { contentType: "SAINT", _count: { _all: 1896 }, _max: { updatedAt: new Date("2026-09-02") } },
    ]);
    const chunks = await listSitemapChunks();
    expect(chunks.filter((c) => c.key === "parish").map((c) => c.chunk)).toEqual([0, 1, 2]);
    expect(chunks.filter((c) => c.key === "saint")).toHaveLength(1);
    // The static pages are always listed, so the index is never empty.
    expect(chunks[0].key).toBe("pages");
    expect(SITEMAP_CHUNK_SIZE).toBeLessThanOrEqual(50_000);
  });

  it("still serves the static chunk when the database is unreachable", async () => {
    groupBy.mockRejectedValue(new Error("connection refused"));
    const chunks = await listSitemapChunks();
    expect(chunks).toHaveLength(1);
    expect(chunks[0].key).toBe("pages");
  });
});

describe("listSitemapUrls", () => {
  it("returns the static paths for the pages chunk without a query", async () => {
    const urls = await listSitemapUrls("pages", 0);
    expect(urls.some((u) => u.loc === "")).toBe(true);
    expect(urls.some((u) => u.loc === "/saints")).toBe(true);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("lists no address that only redirects somewhere else", async () => {
    const urls = await listSitemapUrls("pages", 0);
    // /liturgy-history answers with a redirect to /history, so /history is the page.
    expect(urls.some((u) => u.loc === "/liturgy-history")).toBe(false);
    for (const { loc } of urls) {
      const page = [`src/app${loc}/page.tsx`, `src/app${loc}/(list)/page.tsx`].find((path) =>
        existsSync(path),
      );
      expect(page, `${loc || "/"} has a page`).toBeDefined();
      expect(readFileSync(page!, "utf8"), `${loc || "/"} is a page of its own`).not.toMatch(
        /\): never \{/,
      );
    }
  });

  it("selects only slug + updatedAt, ordered by id so chunk edges stay stable", async () => {
    findMany.mockResolvedValue([{ slug: "agnes-of-rome", updatedAt: new Date("2026-01-01") }]);
    const urls = await listSitemapUrls("saint", 2);
    const args = findMany.mock.calls.at(-1)![0] as Record<string, unknown>;
    expect(args.select).toEqual({ slug: true, updatedAt: true });
    expect(args.orderBy).toEqual({ id: "asc" });
    expect(args.skip).toBe(2 * SITEMAP_CHUNK_SIZE);
    expect(args.take).toBe(SITEMAP_CHUNK_SIZE);
    expect(urls[0].loc).toBe("/saints/agnes-of-rome");
  });

  it("leaves out a saint published twice, whose better record is live", async () => {
    findMany.mockImplementation(async (args: { select: Record<string, unknown> }) =>
      "updatedAt" in args.select ? [] : [{ slug: "saint-dismas", title: "Saint Dismas" }],
    );
    await listSitemapUrls("saint", 0);
    const { where } = findMany.mock.calls.at(-1)![0] as { where: { slug: { notIn: string[] } } };
    expect(where.slug.notIn).toContain("saint-penitent-thief");
    expect(where.slug.notIn).not.toContain("saint-peter-lieou");
  });

  it("asks nothing about duplicates of any other type", async () => {
    findMany.mockResolvedValue([]);
    await listSitemapUrls("parish", 0);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]![0].where).toEqual({ contentType: "PARISH", isPublished: true });
  });

  it("answers an unknown or guessed segment with an empty list, not an error", async () => {
    expect(await listSitemapUrls("not-a-type-123", 0)).toEqual([]);
    expect(await listSitemapUrls("pages", 4)).toEqual([]);
    // Letters only, but no type the database has: it must never reach the query.
    expect(await listSitemapUrls("nope", 0)).toEqual([]);
    expect(await listSitemapUrls("prayers", 0)).toEqual([]);
    // A real type with an index no list could reach asks for nothing either.
    expect(await listSitemapUrls("prayer", 99999999999999999999)).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("memoises a chunk — crawlers re-fetch far more often than we publish", async () => {
    findMany.mockResolvedValue([]);
    await listSitemapUrls("saint", 0);
    const calls = findMany.mock.calls.length;
    await listSitemapUrls("saint", 0);
    expect(findMany).toHaveBeenCalledTimes(calls);
  });
});

describe("renderUrlset", () => {
  it("writes a chunk's urlset exactly, byte for byte (golden)", () => {
    const xml = renderUrlset(
      [
        {
          loc: "/saints/agnes-of-rome",
          lastModified: new Date("2026-01-21T08:30:00.000Z"),
          changeFrequency: "weekly",
          priority: 0.6,
        },
        {
          loc: "/parishes/a&b-<'x'>",
          lastModified: new Date("2026-09-02T11:30:00.250Z"),
          changeFrequency: "daily",
          priority: 1,
        },
      ],
      "https://etviafidei.com",
    );
    expect(xml).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        "  <url>",
        "    <loc>https://etviafidei.com/saints/agnes-of-rome</loc>",
        "    <lastmod>2026-01-21T08:30:00.000Z</lastmod>",
        "    <changefreq>weekly</changefreq>",
        "    <priority>0.6</priority>",
        "  </url>",
        "  <url>",
        "    <loc>https://etviafidei.com/parishes/a&amp;b-&lt;&apos;x&apos;&gt;</loc>",
        "    <lastmod>2026-09-02T11:30:00.250Z</lastmod>",
        "    <changefreq>daily</changefreq>",
        "    <priority>1</priority>",
        "  </url>",
        "</urlset>",
        "",
      ].join("\n"),
    );
  });

  it("writes an empty chunk as a valid, empty urlset", () => {
    expect(renderUrlset([], "https://etviafidei.com")).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "</urlset>\n",
    );
  });
});

describe("sitemapChunkGzip", () => {
  const rows = [
    { slug: "st-mary-chicago", updatedAt: new Date("2026-09-01T10:00:00.000Z") },
    { slug: "holy-family", updatedAt: new Date("2026-09-02T10:00:00.000Z") },
  ];

  it("unzips to the urlset of the same chunk's URLs", async () => {
    findMany.mockResolvedValue(rows);
    const gz = await sitemapChunkGzip("parish", 0);
    const urls = await listSitemapUrls("parish", 0);
    expect(urls).toHaveLength(2);
    expect(gunzipSync(gz).toString("utf8")).toBe(renderUrlset(urls, "https://etviafidei.com"));
    // The same query as the URL list: slug + updatedAt, by id, one chunk.
    expect(findMany.mock.calls[0]![0]).toEqual(findMany.mock.calls[1]![0]);
  });

  it("keeps the gzipped bytes alone, under the sitemap prefix the revalidation clears", async () => {
    findMany.mockResolvedValue(rows);
    const first = await sitemapChunkGzip("parish", 3);
    expect(await sitemapChunkGzip("parish", 3)).toBe(first);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]![0]).toMatchObject({ skip: 3 * SITEMAP_CHUNK_SIZE });
    expect(memoStats().keys).toEqual(["sitemap:gz:parish:3"]);
    expect(memoClear("sitemap:")).toBe(1);
    await sitemapChunkGzip("parish", 3);
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it("keeps nothing for the static pages or a guessed segment, and never queries for them", async () => {
    for (const [key, chunk] of [
      ["pages", 0],
      ["pages", 1],
      ["nope", 0],
      ["prayers", 0],
      ["prayer", 1001],
    ] as const) {
      const xml = gunzipSync(await sitemapChunkGzip(key, chunk)).toString("utf8");
      expect(xml).toContain("<urlset");
    }
    expect(gunzipSync(await sitemapChunkGzip("pages", 0)).toString("utf8")).toContain(
      "<loc>https://etviafidei.com/saints</loc>",
    );
    expect(findMany).not.toHaveBeenCalled();
    expect(memoStats().size).toBe(0);
  });
});
