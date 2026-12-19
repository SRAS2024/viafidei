/**
 * What an app fetches ahead of its reader asks the translator for nothing (docs/api-v1.md §1.2).
 * The app's library pass fetched every saved item and every section's list in the reader's
 * language, and each of those requests filed translation demand as if a reader had opened the
 * page: the translator's queue filled with what nobody was reading. With `X-VF-Prefetch: 1` the
 * answer is the same and nothing is filed; without it, a request files as before. These go
 * through the routes and the real translation path, over a translation table in memory that has
 * nothing translated yet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as F from "./fixtures";
import { BY_TYPE, bySlug } from "./fixtures";

vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 599, resetAt: Date.now() + 60_000 }),
}));

/** The published table, as the slug lookup reads it: every fixture. */
vi.mock("@/lib/db", () => {
  const holds = (want: unknown, value: unknown) =>
    want !== null && typeof want === "object" && "in" in want
      ? (want as { in: unknown[] }).in.includes(value)
      : want === value;
  const findFirst = async ({ where }: { where: Record<string, unknown> }) => {
    const found = Object.values(BY_TYPE)
      .flat()
      .find((r) =>
        Object.entries(where).every(([key, want]) =>
          holds(want, (r as unknown as Record<string, unknown>)[key]),
        ),
      );
    return found
      ? {
          id: found.id,
          contentType: found.contentType,
          slug: found.slug,
          isPublished: true,
          publishedAt: new Date("2026-01-01T00:00:00Z"),
          updatedAt: found.updatedAt,
        }
      : null;
  };
  return {
    prisma: {
      publishedContent: { findFirst, findUnique: findFirst, findMany: async () => [] },
      contentSlugAlias: { findFirst: async () => null },
      parishRemoval: { findUnique: async () => null },
    },
  };
});

vi.mock("@/lib/data/published", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/data/published")>()),
  listPublished: async (type: string) => BY_TYPE[type as keyof typeof BY_TYPE] ?? [],
  listPublishedBySlugs: async (type: string, slugs: readonly string[]) =>
    slugs.map((s) => bySlug(type as never, s)).filter(Boolean),
  getPublishedBySlug: async (type: string, slug: string) => bySlug(type as never, slug),
  hiddenDuplicateSaints: async () => [],
}));

// The audio of an offline bundle is the voice engine's (its own queue, not the translator's).
vi.mock("@/lib/pray-along/server", () => {
  const script = async () => ({
    title: "Novena",
    script: { lang: "en", items: [{ kind: "say", text: "x", lang: "en" }] },
  });
  return {
    scriptForPrayer: script,
    scriptForNovenaDay: script,
    scriptForRosary: script,
    scriptForGuide: script,
  };
});
vi.mock("@/lib/pray-along/store", () => ({
  buildManifest: async (_script: unknown, voice: string) => ({
    lang: "en",
    voice,
    total: 0,
    ready: 0,
    missing: 0,
    items: [],
  }),
}));

import { NextRequest } from "next/server";

import { GET as offlineGet } from "@/app/api/v1/items/[type]/[slug]/offline/route";
import { GET as itemGet } from "@/app/api/v1/items/[type]/[slug]/route";
import { GET as sectionGet } from "@/app/api/v1/sections/[section]/items/route";
import { CACHE, PREFETCH_HEADER, prefetchCacheControl } from "@/lib/api-v1/http";
import {
  fileDemand,
  flushDemand,
  resetTranslationStoreState,
  setTranslationDb,
  withDemandFiling,
  type Db,
} from "@/lib/translation/store";

/** A ContentTranslation table in memory with nothing translated: what is asked for lands here. */
function emptyTable() {
  const asked: Array<{ lang: string; hash: string }> = [];
  const db = {
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async (sql: { values: unknown[] }) => {
      // Seven values a row (id, lang, hash, kind, sourceLang, source, protect); the rest is SQL.
      const values = sql.values;
      for (let i = 0; i + 7 <= values.length; i += 7) {
        asked.push({ lang: String(values[i + 1]), hash: String(values[i + 2]) });
      }
      return values.length / 7;
    }),
  };
  return { db: db as unknown as Db, asked };
}

let table: ReturnType<typeof emptyTable>;

beforeEach(() => {
  resetTranslationStoreState();
  table = emptyTable();
  setTranslationDb(table.db);
});
afterEach(() => {
  setTranslationDb(null);
  resetTranslationStoreState();
});

const ahead = { [PREFETCH_HEADER]: "1" };
const req = (url: string, headers: Record<string, string> = {}) =>
  new NextRequest(new Request(`http://localhost${url}`, { headers }));
const params = <P>(p: P) => ({ params: Promise.resolve(p) });

/** What was asked of the translator, once everything buffered is written. */
async function askedFor(): Promise<number> {
  await flushDemand();
  return table.asked.length;
}

const NOVENA = { type: "novena", slug: F.NOVENA.slug };
const ITEM = `/api/v1/items/novena/${F.NOVENA.slug}`;

describe("X-VF-Prefetch: 1", () => {
  it("asks nothing for an item fetched ahead, and a reader's own request asks as before", async () => {
    const fetched = await itemGet(req(`${ITEM}?lang=es`, ahead), params(NOVENA));
    expect(fetched.status).toBe(200);
    expect(await askedFor()).toBe(0);

    // The same address in the same language a moment later, opened by the reader: not the
    // answer kept for the one fetched ahead, which asked for nothing.
    const opened = await itemGet(req(`${ITEM}?lang=es`), params(NOVENA));
    expect(opened.status).toBe(200);
    expect(await askedFor()).toBeGreaterThan(0);
    expect(table.asked.every((row) => row.lang === "es")).toBe(true);
    // The same answer either way.
    expect(await fetched.json()).toEqual(await opened.json());
  });

  it("asks nothing for a section's list fetched ahead", async () => {
    const url = "/api/v1/sections/novenas/items?lang=fr";
    const fetched = await sectionGet(req(url, ahead), params({ section: "novenas" }));
    expect(fetched.status).toBe(200);
    expect((await fetched.json()).items.length).toBeGreaterThan(0);
    expect(await askedFor()).toBe(0);
    await sectionGet(req(url), params({ section: "novenas" }));
    expect(await askedFor()).toBeGreaterThan(0);
  });

  it("asks nothing for an offline bundle fetched ahead", async () => {
    const url = `/api/v1/items/novena/${F.NOVENA.slug}/offline?lang=de`;
    const fetched = await offlineGet(req(url, ahead), params(NOVENA));
    expect(fetched.status).toBe(200);
    expect(await askedFor()).toBe(0);
    await offlineGet(req(url), params(NOVENA));
    expect(await askedFor()).toBeGreaterThan(0);
  });

  it("is only the value 1: any other value is an ordinary request", async () => {
    await itemGet(req(`${ITEM}?lang=it`, { [PREFETCH_HEADER]: "0" }), params(NOVENA));
    expect(await askedFor()).toBeGreaterThan(0);
  });

  it("leaves a request made at the same moment without it asking as before", async () => {
    const [fetched, opened] = await Promise.all([
      itemGet(req(`${ITEM}?lang=pt`, ahead), params(NOVENA)),
      sectionGet(req("/api/v1/sections/novenas/items?lang=pt"), params({ section: "novenas" })),
    ]);
    expect([fetched.status, opened.status]).toEqual([200, 200]);
    expect(await askedFor()).toBeGreaterThan(0);
  });
});

describe("withDemandFiling", () => {
  const row = (hash: string) => ({
    lang: "es",
    hash,
    unit: { kind: "prose", sourceLang: "en", source: hash, protect: [] } as never,
  });

  it("files nothing inside a request that does not ask, and as ever in one that does", async () => {
    await Promise.all([
      withDemandFiling(false, async () => {
        await Promise.resolve();
        fileDemand([row("ahead")]);
      }),
      withDemandFiling(true, async () => {
        await Promise.resolve();
        fileDemand([row("opened")]);
      }),
    ]);
    await flushDemand();
    expect(table.asked.map((r) => r.hash)).toEqual(["opened"]);
  });

  it("files as ever outside any request", async () => {
    fileDemand([row("worker")]);
    expect(await askedFor()).toBe(1);
  });
});

describe("an answer fetched ahead is kept by no cache on its way", () => {
  // Kept by the phone's URL cache, it could answer the reader's own request for the same
  // address, which then would not reach the website to ask for what is missing.
  it("comes private, no-store where the reader's own is public, with the same body and ETag", async () => {
    const fetched = await itemGet(req(`${ITEM}?lang=tl`, ahead), params(NOVENA));
    const opened = await itemGet(req(`${ITEM}?lang=tl`), params(NOVENA));
    expect([fetched.status, opened.status]).toEqual([200, 200]);
    expect(fetched.headers.get("cache-control")).toBe(CACHE.none);
    expect(opened.headers.get("cache-control")).toBe(CACHE.content);
    expect(fetched.headers.get("etag")).toBeTruthy();
    expect(fetched.headers.get("etag")).toBe(opened.headers.get("etag"));
    expect(await fetched.json()).toEqual(await opened.json());
  });

  it("stays so on a 304 and on a section's list", async () => {
    const first = await itemGet(req(`${ITEM}?lang=vi`, ahead), params(NOVENA));
    const etag = first.headers.get("etag") ?? "";
    const again = await itemGet(
      req(`${ITEM}?lang=vi`, { ...ahead, "if-none-match": etag }),
      params(NOVENA),
    );
    expect(again.status).toBe(304);
    expect(again.headers.get("cache-control")).toBe(CACHE.none);
    const list = await sectionGet(
      req("/api/v1/sections/novenas/items?lang=vi", ahead),
      params({ section: "novenas" }),
    );
    expect(list.status).toBe(200);
    expect(list.headers.get("cache-control")).toBe(CACHE.none);
  });

  it("changes only an answer a cache could keep", () => {
    expect(prefetchCacheControl(CACHE.content)).toBe(CACHE.none);
    expect(prefetchCacheControl(CACHE.search)).toBe(CACHE.none);
    expect(prefetchCacheControl(CACHE.daily)).toBe(CACHE.none);
    expect(prefetchCacheControl(CACHE.personal)).toBe(CACHE.personal);
    expect(prefetchCacheControl(CACHE.revalidate)).toBe(CACHE.revalidate);
    expect(prefetchCacheControl(CACHE.none)).toBe(CACHE.none);
  });
});
