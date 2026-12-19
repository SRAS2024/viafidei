/**
 * What this phone keeps of the website's answers (src/api/cache.ts), in memory and in the phone's
 * database (the same SQL here, on Node's SQLite): what was opened, downloaded or saved is never
 * dropped, and the rest goes only once it is both old and beyond the newest few hundred.
 *
 * Polish lane data (language-release-keeps-opened): only a copy that the offline keeper kept by
 * itself is ever let go (`release`); one the member opened, downloaded or saved never is, also
 * when the keeper asked for it too, before or after (1.5 let go whatever was kept).
 */
import {
  MemoryCache,
  ROLLING_MAX,
  ROLLING_MS,
  SqliteCache,
  together,
  type CachedResponse,
  type ResponseCache,
} from "@/api/cache";
import { ApiClient, type GetOptions } from "@/api/client";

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

  it("only what the keeper kept by itself is let go: never what the member opened (polish lane data)", async () => {
    const cache = make();
    const keepers = { kept: true, keeper: true };
    await cache.put(entry("keeper's", keepers));
    await cache.put(entry("member's", { kept: true }));
    // The keeper first, then the member opened it; and the other way round.
    await cache.put(entry("opened after", keepers));
    await cache.put(entry("opened after", { kept: true, fetchedAt: NOW + 1 }));
    await cache.put(entry("opened before", { kept: true }));
    await cache.put(entry("opened before", { ...keepers, fetchedAt: NOW + 1 }));
    // A list asked for the keeper's copy again: the keeper's still.
    await cache.put(entry("listed", keepers));
    await cache.put(entry("listed", { body: "2" }));
    await cache.put(entry("never kept"));
    expect(await cache.get("keeper's")).toMatchObject({ kept: true, keeper: true });
    expect(await cache.get("listed")).toMatchObject({ kept: true, keeper: true, body: "2" });
    for (const key of ["member's", "opened after", "opened before"]) {
      expect(await cache.get(key)).toMatchObject({ kept: true });
      expect((await cache.get(key))?.keeper).toBeUndefined();
    }
    const all = ["keeper's", "member's", "opened after", "opened before", "listed", "never kept"];
    await cache.release([...all, "nothing"]);
    const kept = await Promise.all(all.map(async (key) => (await cache.get(key))?.kept));
    expect(Object.fromEntries(all.map((key, i) => [key, kept[i]]))).toEqual({
      "keeper's": false,
      "member's": true,
      "opened after": true,
      "opened before": true,
      listed: false,
      "never kept": false,
    });
    expect((await cache.get("keeper's"))?.keeper).toBeUndefined();
    // Asked for by the keeper again, after it was let go: the keeper's again, and let go again.
    await cache.put(entry("keeper's", { ...keepers, fetchedAt: NOW + 2 }));
    expect(await cache.get("keeper's")).toMatchObject({ kept: true, keeper: true });
  });

  it("a page the member opens is theirs, however its copy came (polish lane data)", async () => {
    const cache = make();
    let answer: () => Response = () => new Response(JSON.stringify({ t: 1 }), { status: 200 });
    const client = new ApiClient({
      baseUrl: () => "https://etviafidei.com/api/v1",
      locale: () => "en",
      cache,
      now: () => NOW,
      maxAttempts: 1,
      sleep: async () => undefined,
      fetch: async () => answer(),
    });
    const keeper: GetOptions = { keep: true, prefetch: true };
    const copy = async (path: string) => cache.get(client.cacheKey(path));
    const keepersCopy = async (path: string, more: GetOptions = {}) => {
      await client.get(path, { ...keeper, ...more });
      expect(await copy(path)).toMatchObject({ kept: true, keeper: true });
    };
    // Answered (200).
    await keepersCopy("/items/prayer/a");
    await client.get("/items/prayer/a", { keep: true });
    expect((await copy("/items/prayer/a"))?.keeper).toBeUndefined();
    // Unchanged (304).
    answer = () =>
      new Response(JSON.stringify({ t: 1 }), { status: 200, headers: { ETag: '"1"' } });
    await keepersCopy("/items/prayer/b");
    answer = () => new Response(null, { status: 304 });
    await client.get("/items/prayer/b", { keep: true });
    expect((await copy("/items/prayer/b"))?.keeper).toBeUndefined();
    // Young enough to be the answer by itself, and without the internet.
    answer = () => new Response(JSON.stringify({ t: 1 }), { status: 200 });
    await keepersCopy("/items/prayer/c");
    await client.get("/items/prayer/c", { keep: true, maxAgeMs: DAY });
    expect((await copy("/items/prayer/c"))?.keeper).toBeUndefined();
    await keepersCopy("/items/prayer/d");
    answer = () => {
      throw new TypeError("Network request failed");
    };
    expect(await client.get("/items/prayer/d", { keep: true })).toMatchObject({ source: "cache" });
    expect((await copy("/items/prayer/d"))?.keeper).toBeUndefined();
    // A download put back (ApiClient.keep).
    answer = () => new Response(JSON.stringify({ t: 1 }), { status: 200 });
    await keepersCopy("/items/prayer/e");
    await client.keep("/items/prayer/e");
    expect((await copy("/items/prayer/e"))?.keeper).toBeUndefined();
    // The keeper asking for what the member has, after: the member's still.
    await client.get("/items/prayer/a", keeper);
    await client.get("/items/prayer/c", { ...keeper, maxAgeMs: DAY });
    await client.store("/items/prayer/e", keeper, { t: 2 });
    for (const path of ["a", "b", "c", "d", "e"].map((x) => `/items/prayer/${x}`)) {
      expect(await copy(path)).toMatchObject({ kept: true });
      expect((await copy(path))?.keeper).toBeUndefined();
    }
    await cache.release(
      ["a", "b", "c", "d", "e"].map((x) => client.cacheKey(`/items/prayer/${x}`)),
    );
    for (const path of ["a", "b", "c", "d", "e"].map((x) => `/items/prayer/${x}`)) {
      expect(await copy(path)).toMatchObject({ kept: true });
    }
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

it("together: kept while either is; the keeper's alone while neither was the member's", () => {
  const keepers = entry("a", { kept: true, keeper: true });
  const members = entry("a", { kept: true });
  const neither = entry("a");
  expect(together(undefined, keepers)).toEqual(keepers);
  expect(together(neither, keepers)).toEqual(keepers);
  expect(together(keepers, neither)).toEqual(keepers);
  expect(together(members, keepers)).toEqual(members);
  expect(together(keepers, members)).toEqual(members);
  expect(together(null, neither)).toEqual(neither);
  // Kept by nobody: not the keeper's either.
  expect(together(null, entry("a", { keeper: true }))).toEqual(neither);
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
