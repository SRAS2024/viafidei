/**
 * /sitemap.xml (index) and /sitemaps/[type]/[chunk].xml.
 *
 * robots.txt has always named /sitemap.xml, so the URL must keep answering —
 * it now returns a sitemap INDEX rather than one `<urlset>` that would blow
 * past the 50,000-URL protocol limit as the directory grows.
 */
import { gunzipSync } from "node:zlib";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listSitemapChunks = vi.fn();
const findMany = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    publishedContent: {
      findMany: (...args: unknown[]) => findMany(...args),
      groupBy: vi.fn(),
    },
  },
}));

vi.mock("@/lib/data/sitemap", async () => {
  const actual = await vi.importActual<typeof import("@/lib/data/sitemap")>("@/lib/data/sitemap");
  return {
    ...actual,
    listSitemapChunks: (...args: unknown[]) => listSitemapChunks(...args),
    sitemapChunkGzip: vi.fn(actual.sitemapChunkGzip),
  };
});

import { GET as chunkGet } from "@/app/sitemaps/[type]/[chunk]/route";
import { GET as indexGet } from "@/app/sitemap.xml/route";
import robots from "@/app/robots";
import { memoClear } from "@/lib/cache/memo";
import { appConfig } from "@/lib/config";
import { escapeXml, listSitemapUrls, sitemapChunkGzip, type SitemapUrl } from "@/lib/data/sitemap";

beforeEach(() => {
  vi.clearAllMocks();
  memoClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("/sitemap.xml", () => {
  it("is a sitemap index that points at every chunk", async () => {
    listSitemapChunks.mockResolvedValue([
      { key: "pages", chunk: 0, lastModified: new Date("2026-09-01T00:00:00.000Z") },
      { key: "parish", chunk: 0, lastModified: new Date("2026-09-02T00:00:00.000Z") },
      { key: "parish", chunk: 1, lastModified: new Date("2026-09-02T00:00:00.000Z") },
    ]);
    const res = await indexGet();
    const xml = await res.text();

    expect(res.headers.get("content-type")).toContain("application/xml");
    expect(res.headers.get("cache-control")).toContain("s-maxage=3600");
    expect(xml).toContain("<sitemapindex");
    expect(xml).toContain("/sitemaps/pages/0.xml");
    expect(xml).toContain("/sitemaps/parish/1.xml");
    expect(xml).toContain("<lastmod>2026-09-02T00:00:00.000Z</lastmod>");
    // An index must not carry URLs of its own.
    expect(xml).not.toContain("<urlset");
  });

  it("is the URL robots.txt advertises", () => {
    const sitemap = robots().sitemap;
    expect(String(sitemap)).toContain("/sitemap.xml");
  });
});

/** The chunk route's body before it was served gzipped, kept verbatim as the golden reference. */
function xmlTheRouteSentBefore(urls: readonly SitemapUrl[]): string {
  const BASE = appConfig.canonicalUrl;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) =>
      [
        "  <url>",
        `    <loc>${escapeXml(`${BASE}${u.loc}`)}</loc>`,
        `    <lastmod>${u.lastModified.toISOString()}</lastmod>`,
        `    <changefreq>${u.changeFrequency}</changefreq>`,
        `    <priority>${u.priority}</priority>`,
        "  </url>",
      ].join("\n"),
    ),
    "</urlset>",
    "",
  ].join("\n");
}

const EMPTY_URLSET =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n';

/** Parish rows as the chunk query returns them; slugs with characters XML must escape. */
const PARISH_ROWS = [
  { slug: "st-mary-chicago", updatedAt: new Date("2026-09-01T10:00:00.000Z") },
  { slug: "a&b-<church>", updatedAt: new Date("2026-09-02T11:30:00.250Z") },
  { slug: "saint-jean-l'évangéliste", updatedAt: new Date("2026-09-03T00:00:00.000Z") },
  { slug: "명동-성당", updatedAt: new Date("2026-09-04T23:59:59.999Z") },
];

function serveRows(rows: ReadonlyArray<{ slug: string; updatedAt: Date }>) {
  findMany.mockImplementation(async (args: { select: Record<string, unknown> }) =>
    // The saints' duplicate check selects slug + title; the chunk query slug + updatedAt.
    "updatedAt" in args.select ? rows : [],
  );
}

async function get(type: string, chunk: string, acceptEncoding?: string) {
  const headers = acceptEncoding === undefined ? undefined : { "accept-encoding": acceptEncoding };
  return chunkGet(new Request(`http://localhost/sitemaps/${type}/${chunk}`, { headers }), {
    params: Promise.resolve({ type, chunk }),
  });
}

async function bytesOf(res: Response): Promise<Buffer> {
  return Buffer.from(await res.arrayBuffer());
}

/** The XML a response carries, unzipped when it was sent gzipped. */
async function xmlOf(res: Response): Promise<Buffer> {
  const bytes = await bytesOf(res);
  return res.headers.get("content-encoding") === "gzip" ? gunzipSync(bytes) : bytes;
}

describe("/sitemaps/[type]/[chunk].xml", () => {
  it("sends gzip that unzips to exactly the XML the route sent before", async () => {
    serveRows(PARISH_ROWS);
    const res = await get("parish", "0.xml", "gzip, deflate, br");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-encoding")).toBe("gzip");
    const expected = xmlTheRouteSentBefore(await listSitemapUrls("parish", 0));
    expect(expected).toContain("<loc>https://etviafidei.com/parishes/st-mary-chicago</loc>");
    expect(gunzipSync(await bytesOf(res)).equals(Buffer.from(expected, "utf8"))).toBe(true);
  });

  it("sends the same XML uncompressed to a client that does not ask for gzip", async () => {
    serveRows(PARISH_ROWS);
    const res = await get("parish", "0.xml");
    expect(res.headers.get("content-encoding")).toBeNull();
    const expected = xmlTheRouteSentBefore(await listSitemapUrls("parish", 0));
    expect((await bytesOf(res)).equals(Buffer.from(expected, "utf8"))).toBe(true);
  });

  it("keeps its content type and cache headers, and says it varies by encoding", async () => {
    serveRows(PARISH_ROWS);
    for (const encoding of ["gzip", undefined]) {
      const res = await get("parish", "0.xml", encoding);
      expect(res.headers.get("content-type")).toBe("application/xml; charset=utf-8");
      expect(res.headers.get("cache-control")).toBe(
        "public, s-maxage=3600, stale-while-revalidate=86400",
      );
      expect(res.headers.get("vary")).toBe("Accept-Encoding");
    }
  });

  it("compresses only for a client that takes gzip, by its q-values", async () => {
    serveRows(PARISH_ROWS);
    const expected = Buffer.from(xmlTheRouteSentBefore(await listSitemapUrls("parish", 0)), "utf8");
    const cases: Array<[string, boolean]> = [
      ["gzip", true],
      ["x-gzip", true],
      ["br;q=1.0, gzip;q=0.8, *;q=0.1", true],
      ["gzip;q=0", false],
      ["gzip;q=0.000", false],
      ["deflate, br", false],
      ["identity", false],
      ["*", false],
      ["gzip;q=nonsense", false],
      ["", false],
    ];
    for (const [header, gzipped] of cases) {
      const res = await get("parish", "0.xml", header);
      expect(res.headers.get("content-encoding"), header).toBe(gzipped ? "gzip" : null);
      expect((await xmlOf(res)).equals(expected), header).toBe(true);
    }
  });

  it("emits a urlset for the requested chunk", async () => {
    serveRows([{ slug: "agnes-of-rome", updatedAt: new Date("2026-01-01T00:00:00.000Z") }]);
    const res = await get("saint", "0.xml", "gzip");
    const xml = (await xmlOf(res)).toString("utf8");
    expect(sitemapChunkGzip).toHaveBeenCalledWith("saint", 0);
    expect(xml).toContain("<urlset");
    expect(xml).toContain("/saints/agnes-of-rome");
    expect(xml).toContain("<changefreq>weekly</changefreq>");
  });

  it("serves the static pages, dated at the request, exactly as before", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
    const expected = Buffer.from(xmlTheRouteSentBefore(await listSitemapUrls("pages", 0)), "utf8");
    expect(expected.toString("utf8")).toContain("<lastmod>2026-12-14T12:00:00.000Z</lastmod>");
    for (const encoding of ["gzip", undefined]) {
      expect((await xmlOf(await get("pages", "0.xml", encoding))).equals(expected)).toBe(true);
    }
    expect(findMany).not.toHaveBeenCalled();
  });

  it("answers a guessed URL with an empty urlset, not a crash", async () => {
    for (const encoding of ["gzip", undefined]) {
      const res = await get("nope", "x", encoding);
      expect(res.status).toBe(200);
      expect((await xmlOf(res)).toString("utf8")).toBe(EMPTY_URLSET);
    }
    // A non-numeric chunk falls back to the first chunk rather than NaN.
    expect(sitemapChunkGzip).toHaveBeenCalledWith("nope", 0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("answers a chunk past any list with an empty urlset, and a negative one with the first", async () => {
    serveRows(PARISH_ROWS);
    for (const chunk of ["1001.xml", "99999999999999999999.xml"]) {
      expect((await xmlOf(await get("parish", chunk, "gzip"))).toString("utf8")).toBe(EMPTY_URLSET);
      expect((await xmlOf(await get("pages", chunk))).toString("utf8")).toBe(EMPTY_URLSET);
    }
    expect(findMany).not.toHaveBeenCalled();
    await get("parish", "-3.xml", "gzip");
    expect(findMany.mock.calls.at(-1)![0]).toMatchObject({ skip: 0 });
  });

  it("escapes XML metacharacters in a URL", async () => {
    // encodeURIComponent (publicRouteFor) leaves an apostrophe as it is; XML must not.
    serveRows([{ slug: "l'eglise", updatedAt: new Date("2026-01-01T00:00:00.000Z") }]);
    const xml = (await xmlOf(await get("parish", "0.xml", "gzip"))).toString("utf8");
    expect(xml).toContain("/parishes/l&apos;eglise</loc>");
    expect(xml).not.toContain("l'eglise");
  });

  it("keeps one gzipped copy of a chunk for an hour, which the sitemap revalidation drops", async () => {
    serveRows(PARISH_ROWS);
    const first = await bytesOf(await get("parish", "0.xml", "gzip"));
    const second = await bytesOf(await get("PARISH", "0.xml", "gzip"));
    const plain = await bytesOf(await get("parish", "0.xml"));
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(second.equals(first)).toBe(true);
    expect(gunzipSync(first).equals(plain)).toBe(true);
    // POST /api/internal/revalidate {"tags":["sitemap"]} clears the "sitemap:" prefix.
    memoClear("sitemap:");
    await get("parish", "0.xml", "gzip");
    expect(findMany).toHaveBeenCalledTimes(2);
  });
});
