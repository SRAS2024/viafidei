/**
 * What this phone keeps of the website's answers (src/api/cache.ts), in memory and in the phone's
 * database (the same SQL here, on Node's SQLite): what was opened, downloaded or saved is never
 * dropped, and the rest goes only once it is both old and beyond the newest few hundred.
 */
import {
  MemoryCache,
  ROLLING_MAX,
  ROLLING_MS,
  SqliteCache,
  type CachedResponse,
  type ResponseCache,
} from "@/api/cache";
import { ApiClient } from "@/api/client";

jest.mock(
  "expo-sqlite",
  () => jest.requireActual<typeof import("./support/sqlite")>("./support/sqlite").expoSqlite,
);

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 12);
const entry = (key: string, over: Partial<CachedResponse> = {}): CachedResponse => ({
  key,
  etag: null,
  body: JSON.stringify(key),
  fetchedAt: NOW,
  kept: false,
  ...over,
});
const caches: [string, () => ResponseCache][] = [
  ["in memory", () => new MemoryCache()],
  ["in the phone's database", () => new SqliteCache()],
];

describe.each(caches)("%s", (_where, make) => {
  const here = async (cache: ResponseCache, keys: string[]) => {
    const found = await Promise.all(keys.map((k) => cache.get(k)));
    return keys.filter((_, i) => found[i]);
  };

  it("what was opened or downloaded is never dropped, however much there is", async () => {
    const cache = make();
    const opened = Array.from({ length: 2500 }, (_, i) => `opened ${i}`);
    for (const [i, key] of opened.entries()) {
      await cache.put(entry(key, { kept: true, fetchedAt: NOW - (2500 - i) * DAY }));
    }
    await cache.put(entry("now"));
    expect(await here(cache, opened)).toHaveLength(2500);
  });

  it("the rest: all of the last eight days, and of what is older the newest", async () => {
    const cache = make();
    const week = Array.from({ length: ROLLING_MAX + 100 }, (_, i) => `week ${i}`);
    const old = Array.from({ length: 50 }, (_, i) => `old ${i}`);
    for (const key of old) await cache.put(entry(key, { fetchedAt: NOW - ROLLING_MS - DAY }));
    expect(await here(cache, old)).toHaveLength(50);
    for (const [i, key] of week.entries()) {
      await cache.put(entry(key, { fetchedAt: NOW - ROLLING_MS + i + 1 }));
    }
    // Asked for since the last of them: what is older than eight days and not among the newest goes.
    await cache.put(entry("now"));
    expect(await here(cache, week)).toHaveLength(week.length);
    expect(await here(cache, old)).toEqual([]);
  });

  it("a page opened stays kept when a list asks for the same again", async () => {
    const cache = make();
    await cache.put(entry("a", { kept: true }));
    await cache.put(entry("a", { body: "2" }));
    expect(await cache.get("a")).toMatchObject({ kept: true, body: "2" });
  });

  it("a copy that is there can be kept from now on; one that is not stays away", async () => {
    const cache = make();
    const client = new ApiClient({ baseUrl: () => "", locale: () => "en", cache, now: () => NOW });
    const day = { query: { date: "2026-12-13", church: "roman" } };
    await client.keep("/today", day);
    expect(await client.cached("/today", day)).toBeNull();
    await client.store("/today", day, { date: "2026-12-13" });
    const key = client.cacheKey("/today", day);
    expect(await cache.get(key)).toMatchObject({ kept: false });
    await client.keep("/today", day);
    expect(await cache.get(key)).toMatchObject({ kept: true, fetchedAt: NOW });
    await client.store("/items/prayer/x", { keep: true }, {});
    expect(await cache.get(client.cacheKey("/items/prayer/x"))).toMatchObject({ kept: true });
  });

  it("copies are found by what their names begin with, and go one by one", async () => {
    const client = new ApiClient({
      baseUrl: () => "",
      locale: () => "en",
      cache: make(),
      now: () => NOW,
    });
    expect(await client.copies("/saved/")).toEqual([]);
    for (const name of ["/saved/a", "/saved/ž/b", "/saved", "/save", "/savedx", "/today", "/z"]) {
      expect(await client.store(name, { keep: true }, { name })).toBe(true);
    }
    const here = await client.copies("/saved/");
    expect(here.sort()).toEqual(["/saved/a?lang=en", "/saved/ž/b?lang=en"]);
    await client.forget(here[0]!);
    expect(await client.copies("/saved/")).toEqual([here[1]]);
    expect(await client.cached("/saved/a")).toBeNull();
    expect(await client.cached("/saved/ž/b")).toEqual({ name: "/saved/ž/b" });
    expect(await client.copies("/")).toHaveLength(6);
  });
});

it("a phone that takes no copy says so, and the answer is there all the same", async () => {
  const full = new MemoryCache();
  full.put = async () => {
    throw new Error("database or disk is full");
  };
  const asked = { baseUrl: () => "", locale: () => "en", now: () => NOW };
  const client = new ApiClient({
    ...asked,
    cache: full,
    fetch: async () => new Response(JSON.stringify({ title: "Memorare" }), { status: 200 }),
  });
  expect(await client.store("/items/prayer/memorare", {}, {})).toBe(false);
  expect((await client.get("/items/prayer/memorare")).data).toEqual({ title: "Memorare" });
  expect(await new ApiClient(asked).store("/items/prayer/memorare", {}, {})).toBe(false);
});
