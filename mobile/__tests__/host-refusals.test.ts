/**
 * 1.5, "This page has moved" (lane app-data): an answer of the host's is not the website's. While
 * the website was down (December 2026), Railway's edge answered every request with `404
 * Application not found` and `x-railway-fallback`: 1.4 took it for "not found", told members that
 * saved pages had moved, and dropped what it kept of them. Now such an answer is "unavailable":
 * asked again with backoff, then the saved copy, in the existing words. Only the API's own 404 or
 * 410 (with `{ error: { … } }`), or the website's own "not found" page for an address that an older
 * website does not have, says that something is not there. Moved items (§1.3) are followed: the
 * copy is kept under the new address too, and the move is reported for what the phone keeps.
 *
 * 1.5 review (fallback-header-resends-writes-on-5xx): Railway's fallback header says "never
 * reached" on a 404 or 410 only. Its 502 or 503 may come after the website was reached (a crash, a
 * timeout), so a write is not sent again by itself then: the 5xx is the website's, as in 1.4.
 */
import { MemoryCache } from "@/api/cache";
import { ApiClient, type FetchLike } from "@/api/client";
import { ApiError, HOST_REFUSED, hostRefused, problemIn } from "@/api/errors";
import { redirectOf } from "@/api/exchange";
import {
  itemAt,
  itemMoved,
  moveIn,
  movedBody,
  nextPath,
  onItemMoved,
  pathUnder,
  type ItemMove,
} from "@/api/moves";

const BASE = "https://etviafidei.com/api/v1";

/** Railway's own answer while the website is down, as it came on 2026-12-18. */
const railway = (status = 404) =>
  new Response(
    JSON.stringify({
      status: "error",
      code: 404,
      message: "Application not found",
      request_id: "r",
    }),
    {
      status,
      headers: {
        "content-type": "application/json",
        "x-railway-fallback": "true",
        "x-railway-request-id": "r",
      },
    },
  );
/** The website's own "not found" page for an address it does not have (an older website). */
const websitePage = () =>
  new Response("<!DOCTYPE html><title>404</title>", {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "x-request-id": "abc" },
  });
/** The API's own refusal (§1.5). */
const api = (status: number, code: string, more: object = {}) =>
  new Response(JSON.stringify({ error: { code, message: "x", ...more } }), {
    status,
    headers: { "content-type": "application/json" },
  });
const ok = (body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", ...headers },
  });

function setup(replies: (Response | (() => Response))[], maxAttempts = 3) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const sleeps: number[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const next = replies.shift();
    if (!next) throw new Error("no more replies");
    return typeof next === "function" ? next() : next;
  };
  const cache = new MemoryCache();
  const client = new ApiClient({
    baseUrl: () => BASE,
    locale: () => "en",
    fetch,
    cache,
    maxAttempts,
    sleep: async (ms) => void sleeps.push(ms),
    random: () => 0,
    now: () => 1_000_000,
  });
  return { client, calls, sleeps, cache };
}

const headers = (h: Record<string, string>) => new Headers(h);

describe("hostRefused: whose answer it is", () => {
  it("Railway's fallback is the host's on a 404 or 410 only; its 5xx is the website's (1.4)", () => {
    const fallback = headers({ "x-railway-fallback": "true" });
    for (const status of [404, 410]) {
      expect(hostRefused({ status, headers: fallback, json: {} })).toBe(true);
    }
    // A 5xx may come after the website was reached: never taken for "it never got there".
    for (const status of [500, 502, 503, 504]) {
      expect(hostRefused({ status, headers: fallback, json: {} })).toBe(false);
      expect(hostRefused({ status, headers: fallback, json: undefined })).toBe(false);
    }
  });

  it("a 404 or 410 without the API's error body is the host's", () => {
    expect(hostRefused({ status: 404, headers: headers({}), json: undefined })).toBe(true);
    expect(hostRefused({ status: 404, headers: headers({}), json: {} })).toBe(true);
    expect(hostRefused({ status: 410, headers: headers({}), json: { status: "error" } })).toBe(
      true,
    );
    // Railway's body names a code, but not in the API's envelope.
    const body = { status: "error", code: 404, message: "Application not found" };
    expect(hostRefused({ status: 404, headers: headers({}), json: body })).toBe(true);
  });

  it("the API's own 404 and 410 stay what they say", () => {
    const json = { error: { code: "not_found", message: "No item has this slug." } };
    expect(hostRefused({ status: 404, headers: headers({}), json })).toBe(false);
    const gone = { error: { code: "withdrawn", reason: "closed" } };
    expect(hostRefused({ status: 410, headers: headers({}), json: gone })).toBe(false);
  });

  it("the website's own not-found page (an address an older website lacks) stays a 404", () => {
    const page = headers({ "content-type": "text/html; charset=utf-8", "x-request-id": "abc" });
    expect(hostRefused({ status: 404, headers: page, json: undefined })).toBe(false);
    // An HTML page without the website's request id is somebody else's.
    const other = headers({ "content-type": "text/html" });
    expect(hostRefused({ status: 404, headers: other, json: undefined })).toBe(true);
  });

  it("other answers are the website's own (successes, 400s, 500s)", () => {
    for (const status of [200, 304, 400, 401, 429, 500, 503]) {
      expect(hostRefused({ status, headers: headers({}), json: undefined })).toBe(false);
    }
    const no = headers({ "x-railway-fallback": "false" });
    expect(hostRefused({ status: 503, headers: no, json: {} })).toBe(false);
  });
});

describe("GET: a host's refusal is 'unavailable', asked again, then the saved copy", () => {
  it("retries with backoff, then shows the saved copy, which stays", async () => {
    const { client, calls, sleeps, cache } = setup([
      ok({ type: "prayer", slug: "memorare", id: "p1", title: "Memorare" }),
      railway(),
      railway(),
      railway(),
    ]);
    await client.get("/items/prayer/memorare", { keep: true });
    const r = await client.get<{ title: string }>("/items/prayer/memorare");
    expect(calls).toHaveLength(4);
    expect(sleeps).toEqual([500, 1000]);
    expect(r).toMatchObject({ source: "cache", stale: true, data: { title: "Memorare" } });
    expect(r.why).toMatchObject({ code: "unavailable", status: 503, reason: HOST_REFUSED });
    // The saved copy says "not updated" (error.notUpdated), never "not found".
    expect(problemIn(r.why!)).toBe("server");
    expect(cache.size()).toBe(1);
  });

  it("without a saved copy: 'unavailable' (error.notLoaded), never 'not_found'", async () => {
    const { client } = setup([railway(), railway(), railway()]);
    const failed = await client.get("/items/prayer/memorare").catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(ApiError);
    expect(failed).toMatchObject({ code: "unavailable", status: 503, notSent: true });
    expect(problemIn(failed as ApiError)).toBe("server");
  });

  it("comes back by itself once the website answers again", async () => {
    const { client } = setup([railway(), ok({ v: 2 })]);
    const r = await client.get<{ v: number }>("/catalog");
    expect(r).toMatchObject({ source: "network", data: { v: 2 } });
  });

  it("a 410 of the host's withdraws nothing: the copy stays", async () => {
    const bare = () => new Response("{}", { status: 410 });
    const { client, cache } = setup([ok({ v: 1 }), bare, bare, bare]);
    await client.get("/items/saint/x", { keep: true });
    const r = await client.get("/items/saint/x");
    expect(r.source).toBe("cache");
    expect(cache.size()).toBe(1);
  });

  it("the API's own 404 is still 'not found', asked once", async () => {
    const { client, calls } = setup([api(404, "not_found")]);
    await expect(client.get("/items/prayer/x")).rejects.toMatchObject({
      code: "not_found",
      status: 404,
    });
    expect(calls).toHaveLength(1);
  });

  it("the API's own 410 still drops the saved copy", async () => {
    const { client, cache } = setup([ok({ v: 1 }), api(410, "withdrawn")]);
    await client.get("/items/saint/x", { keep: true });
    await expect(client.get("/items/saint/x")).rejects.toMatchObject({ code: "withdrawn" });
    expect(cache.size()).toBe(0);
  });

  it("the website's own not-found page is a 404 (the Hours probe of an older website)", async () => {
    const { client, calls } = setup([websitePage()]);
    await expect(client.get("/hours/morning")).rejects.toMatchObject({ status: 404 });
    expect(calls).toHaveLength(1);
  });
});

describe("send(): a host's refusal is sent again, then certainly not done", () => {
  it("retries with backoff, and the answer that comes is the answer", async () => {
    const { client, calls, sleeps } = setup([railway(), ok({ done: true })]);
    await expect(client.send("POST", "/me/journal", { title: "x" })).resolves.toEqual({
      done: true,
    });
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([500]);
  });

  it("after the last try: 'unavailable', not sent (nothing is 'missing' or 'gone')", async () => {
    const { client, calls } = setup([railway(), railway(), railway()]);
    const failed = await client.send("PATCH", "/me/journal/j1", {}).catch((e: unknown) => e);
    expect(calls).toHaveLength(3);
    expect(failed).toMatchObject({ code: "unavailable", status: 503, notSent: true });
  });

  it("the API's own 404 is not sent again", async () => {
    const { client, calls } = setup([api(404, "not_found")]);
    await expect(client.send("DELETE", "/me/journal/j1")).rejects.toMatchObject({
      code: "not_found",
    });
    expect(calls).toHaveLength(1);
  });

  it("a 5xx with Railway's fallback header is not sent again: it may have been done (1.4)", async () => {
    for (const [status, code] of [
      [502, "server_error"],
      [500, "server_error"],
      [504, "server_error"],
      [503, "unavailable"],
    ] as const) {
      const { client, calls, sleeps } = setup([railway(status), ok({ done: true })]);
      const failed = await client
        .send("POST", "/me/journal", { title: "x" })
        .catch((e: unknown) => e);
      expect(calls).toHaveLength(1);
      expect(sleeps).toEqual([]);
      expect(failed).toBeInstanceOf(ApiError);
      // Not "certainly not done": what waits here is not taken for unsent.
      expect(failed).toMatchObject({ code, status, notSent: false });
    }
  });

  it("Railway's 404 with its header is still sent again, then 'unavailable', not sent", async () => {
    const { client, calls } = setup([railway(404), railway(404), railway(404)]);
    const failed = await client.send("POST", "/me/goals", { title: "x" }).catch((e: unknown) => e);
    expect(calls).toHaveLength(3);
    expect(failed).toMatchObject({ code: "unavailable", status: 503, notSent: true });
  });
});

describe("GET: Railway's 5xx with its header is the website's failure, as in 1.4", () => {
  it("asked again as any 502 is, then the saved copy, which stays", async () => {
    const { client, calls, cache } = setup([
      ok({ type: "prayer", slug: "memorare", id: "p1", title: "Memorare" }),
      railway(502),
      railway(502),
      railway(502),
    ]);
    await client.get("/items/prayer/memorare", { keep: true });
    const r = await client.get("/items/prayer/memorare", { keep: true });
    expect(calls).toHaveLength(4);
    expect(r.source).toBe("cache");
    expect(r.why).toMatchObject({ code: "server_error", status: 502, notSent: false });
    expect(r.why?.reason).not.toBe(HOST_REFUSED);
    expect(await cache.get("/items/prayer/memorare?lang=en")).not.toBeNull();
  });
});

describe("moved items (§1.3)", () => {
  const MOVED = { id: "p1", type: "prayer", slug: "the-memorare", title: "The Memorare" };
  let moves: ItemMove[] = [];
  let stop = () => undefined as void;
  beforeEach(() => {
    moves = [];
    stop = onItemMoved((m) => moves.push(m));
  });
  afterEach(() => stop());

  it("a page answered under another slug (the 308 the phone followed) is a move", async () => {
    const { client, cache } = setup([ok(MOVED)]);
    const r = await client.get("/items/prayer/memorare", { keep: true });
    expect(r.data).toEqual(MOVED);
    expect(moves).toEqual([
      {
        from: { type: "prayer", slug: "memorare" },
        to: { id: "p1", type: "prayer", slug: "the-memorare", title: "The Memorare" },
        detail: MOVED,
      },
    ]);
    // The new address has the copy too, kept as the old one is.
    const copy = await cache.get(client.cacheKey("/items/prayer/the-memorare"));
    expect(copy).toMatchObject({ kept: true });
    expect(JSON.parse(copy!.body)).toEqual(MOVED);
  });

  it("a 308 the phone did not follow itself is followed here, once", async () => {
    const redirect = new Response(
      JSON.stringify({ moved: { id: "p1", type: "prayer", slug: "the-memorare" } }),
      {
        status: 308,
        headers: { location: "/api/v1/items/prayer/the-memorare?lang=en" },
      },
    );
    const { client, calls } = setup([redirect, ok(MOVED)]);
    const r = await client.get("/items/prayer/memorare");
    expect(calls.map((c) => c.url)).toEqual([
      `${BASE}/items/prayer/memorare?lang=en`,
      `${BASE}/items/prayer/the-memorare?lang=en`,
    ]);
    expect(r.redirectedTo).toBe(`${BASE}/items/prayer/the-memorare?lang=en`);
    expect(moves).toHaveLength(1);
    expect(moves[0]!.from).toEqual({ type: "prayer", slug: "memorare" });
  });

  it("a loop of moves is followed three times at most, then given up (never asked forever)", async () => {
    const to = (slug: string) =>
      new Response(JSON.stringify({ moved: { id: "p1", type: "prayer", slug } }), {
        status: 308,
        headers: { location: `/api/v1/items/prayer/${slug}?lang=en` },
      });
    const { client, calls } = setup([to("b"), to("a"), to("b"), to("a"), to("b")]);
    await expect(client.get("/items/prayer/a")).rejects.toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(4);
    expect(moves).toEqual([]);
  });

  it("the offline bundle's move is seen in its page", async () => {
    const { client } = setup([ok({ item: MOVED, prayers: [] })]);
    await client.get("/items/prayer/memorare/offline");
    expect(moves[0]).toMatchObject({
      from: { type: "prayer", slug: "memorare" },
      to: { slug: "the-memorare" },
      detail: null,
    });
  });

  it("the same slug, a list, or by-id: no move", async () => {
    const { client } = setup([
      ok({ ...MOVED, slug: "memorare" }),
      ok({ items: [], page: { number: 1, count: 1, total: 0 } }),
      ok(MOVED),
    ]);
    await client.get("/items/prayer/memorare");
    await client.get("/sections/prayers/items");
    await client.get("/items/by-id/p1");
    expect(moves).toEqual([]);
  });

  it("a listener that fails stops none of the others", () => {
    const heard: string[] = [];
    const a = onItemMoved(() => {
      throw new Error("x");
    });
    const b = onItemMoved((m) => heard.push(m.to.slug));
    itemMoved({ from: { type: "prayer", slug: "a" }, to: { ...MOVED }, detail: null });
    a();
    b();
    expect(heard).toEqual(["the-memorare"]);
  });
});

describe("pure parts of moves", () => {
  it("itemAt reads item paths only", () => {
    expect(itemAt("/items/prayer/our-father")).toEqual({ type: "prayer", slug: "our-father" });
    expect(itemAt("/items/prayer/our-father/offline")).toEqual({
      type: "prayer",
      slug: "our-father",
    });
    expect(itemAt("/items/by-id/p1")).toBeNull();
    expect(itemAt("/sections/prayers/items")).toBeNull();
  });

  it("moveIn needs an id, a type and a slug", () => {
    expect(moveIn("/items/prayer/a", { type: "prayer", slug: "b" })).toBeNull();
    expect(moveIn("/items/prayer/a", { id: "1", type: "prayer", slug: "b" })).toMatchObject({
      to: { slug: "b" },
    });
    expect(moveIn("/items/prayer/a", null)).toBeNull();
  });

  it("movedBody and nextPath read the 308", () => {
    const moved = movedBody({ moved: { id: "1", type: "prayer", slug: "b" } });
    expect(moved).toEqual({ id: "1", type: "prayer", slug: "b", title: "" });
    expect(movedBody({})).toBeNull();
    expect(nextPath("/items/prayer/a", BASE, "/api/v1/items/prayer/b?lang=en", null)).toBe(
      "/items/prayer/b",
    );
    expect(nextPath("/items/prayer/a/offline", BASE, null, moved)).toBe("/items/prayer/b/offline");
    expect(nextPath("/catalog", BASE, null, moved)).toBeNull();
  });

  it("pathUnder and redirectOf tell where an answer came from", () => {
    expect(pathUnder(BASE, `${BASE}/items/prayer/b?lang=en`)).toBe("/items/prayer/b");
    expect(pathUnder(BASE, "https://elsewhere.example/x")).toBeNull();
    const asked = `${BASE}/items/prayer/a?lang=en`;
    // React Native's fetch never says `redirected`; the address it ended at does.
    expect(redirectOf(asked, { redirected: false, url: `${BASE}/items/prayer/b?lang=en` })).toBe(
      `${BASE}/items/prayer/b?lang=en`,
    );
    expect(redirectOf(asked, { redirected: false, url: `${BASE}/items/prayer/a?lang=es` })).toBe(
      undefined,
    );
    expect(redirectOf(asked, { redirected: false, url: "" })).toBeUndefined();
    expect(redirectOf(asked, { redirected: true, url: asked })).toBe(asked);
  });
});
