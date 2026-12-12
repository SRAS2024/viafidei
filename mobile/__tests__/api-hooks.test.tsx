/**
 * What a page that reads from the website is told (src/api/hooks.ts, paged.ts, again.ts): the copy
 * this phone has, why the website's own answer is not here, and, when too many ask at once, that
 * it is asked again without anybody's doing. The real client answers, over a website made here.
 */
import { act, renderHook } from "@testing-library/react-native";

import { againInMs, asksAgain, hasComeByItself } from "@/api/again";
import { MemoryCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import { ApiError, codeForStatus, type Problem } from "@/api/errors";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import { useSettings } from "@/store/settings";

const mockClient: { now: ApiClient | null } = { now: null };
jest.mock("@/api/index", () => ({ getApiClient: () => mockClient.now! }));

type Answer = { status: number; body?: unknown; retryAfter?: number } | "no line";
let asked: string[];
let website: (path: string) => Answer | Promise<Answer>;
let cache: MemoryCache;

beforeEach(() => {
  jest.useFakeTimers();
  asked = [];
  website = () => ({ status: 200, body: {} });
  cache = new MemoryCache();
  mockClient.now = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "en",
    cache,
    random: () => 0,
    fetch: async (url) => {
      const path = url.replace("https://etviafidei.com/api/v1", "").replace(/[?&]lang=en/, "");
      asked.push(path);
      const answer = await website(path);
      if (answer === "no line") throw new TypeError("Network request failed");
      const { status, body, retryAfter } = answer;
      return new Response(JSON.stringify(body ?? { error: { code: "x" } }), {
        status,
        headers: {
          "Content-Type": "application/json",
          ...(retryAfter === undefined ? null : { "Retry-After": String(retryAfter) }),
        },
      });
    },
  });
});
afterEach(() => jest.useRealTimers());

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const tooMany = (retryAfter?: number): Answer => ({ status: 429, retryAfter });

describe("when a refused page asks again (pure)", () => {
  const refused = (retryAfter?: number) => new ApiError("rate_limited", 429, { retryAfter });

  it("as soon as the website said it may, each phone at a moment of its own", () => {
    expect(againInMs(refused(60), () => 0)).toBe(60_000);
    expect(againInMs(refused(60), () => 1)).toBe(65_000);
    expect(againInMs(refused(0), () => 0.5)).toBe(2500);
  });

  it("not by itself when that is long, not known, or when something else is wrong", () => {
    for (const error of [
      refused(91),
      refused(3600),
      refused(),
      new ApiError("offline", 0),
      new ApiError("unavailable", 503, { retryAfter: 5 }),
      null,
      undefined,
    ]) {
      expect(asksAgain(error)).toBe(false);
      expect(againInMs(error)).toBeNull();
    }
  });
});

describe("one answer (useApiResource)", () => {
  const read = (path: string) =>
    renderHook(({ at }: { at: string }) => useApiResource<{ v: number }>(at), {
      initialProps: { at: path },
    });

  it("refused: says so, keeps saying so while it asks again by itself, and then is here", async () => {
    let busy = true;
    website = () => (busy ? tooMany(30) : { status: 200, body: { v: 1 } });
    const { result } = await read("/today");
    await pass(0);
    expect(result.current).toMatchObject({
      status: "error",
      error: { code: "rate_limited", retryAfter: 30 },
      data: null,
      copy: null,
    });
    const refusal = result.current.error!;
    expect(hasComeByItself(refusal)).toBe(false);
    await pass(29_000);
    expect(asked).toHaveLength(1);
    // Still too many: it goes on saying so, and goes on.
    await pass(6_500);
    expect(asked).toHaveLength(2);
    expect(result.current).toMatchObject({ status: "error", error: { code: "rate_limited" } });
    busy = false;
    await pass(36_000);
    expect(asked).toHaveLength(3);
    expect(result.current).toMatchObject({ status: "ready", data: { v: 1 }, error: null });
    // Only the notice that was there when it came is told that nobody asked for it.
    expect(hasComeByItself(refusal)).toBe(false);
    await pass(300_000);
    expect(asked).toHaveLength(3);
  });

  it("the refusal after which it came by itself is marked, the one that was pressed away is not", async () => {
    let busy = true;
    website = () => (busy ? tooMany(30) : { status: 200, body: { v: 1 } });
    const { result } = await read("/today");
    await pass(0);
    const first = result.current.error!;
    busy = false;
    await pass(36_000);
    expect(result.current.status).toBe("ready");
    expect(hasComeByItself(first)).toBe(true);

    busy = true;
    const other = await read("/catalog");
    await pass(0);
    const pressed = other.result.current.error!;
    busy = false;
    await act(async () => void other.result.current.reload());
    await pass(0);
    expect(other.result.current.status).toBe("ready");
    expect(hasComeByItself(pressed)).toBe(false);
  });

  it("a wait of a few seconds is waited out without a word", async () => {
    let times = 0;
    website = () => (++times === 1 ? tooMany(4) : { status: 200, body: { v: 1 } });
    const { result } = await read("/today");
    await pass(3000);
    expect(result.current).toMatchObject({ status: "loading", error: null });
    await pass(1500);
    expect(result.current).toMatchObject({ status: "ready", data: { v: 1 } });
  });

  it("asked by hand meanwhile, at another address, or with the page gone: not a second time", async () => {
    website = (path) => (path === "/today" ? tooMany(30) : { status: 200, body: { v: 2 } });
    const { result, rerender, unmount } = await read("/today");
    await pass(0);
    await act(async () => void result.current.reload());
    await pass(0);
    expect(asked).toEqual(["/today", "/today"]);
    await rerender({ at: "/catalog" });
    await pass(120_000);
    expect(asked).toEqual(["/today", "/today", "/catalog"]);
    expect(result.current).toMatchObject({ status: "ready", data: { v: 2 } });
    await rerender({ at: "/today" });
    await pass(0);
    expect(result.current.status).toBe("error");
    await unmount();
    await pass(120_000);
    expect(asked).toHaveLength(4);
  });

  it("a long wait is the reader's to end", async () => {
    website = () => tooMany(600);
    const { result } = await read("/today");
    await pass(1_200_000);
    expect(asked).toHaveLength(1);
    expect(result.current.error).toMatchObject({ code: "rate_limited", retryAfter: 600 });
  });

  describe("with this phone's copy", () => {
    beforeEach(async () => {
      website = () => ({ status: 200, body: { v: 1 } });
      await mockClient.now!.get("/today");
      asked = [];
    });

    it.each<[string, Answer, Problem | null]>([
      ["no line: offline", "no line", "offline"],
      ["the website broken: not up to date", { status: 500 }, "server"],
      ["under repair: the same", { status: 503 }, "server"],
      ["too many for a moment: not a word", tooMany(30), null],
      ["too many for long: that", tooMany(600), "busy"],
    ])("%s", async (_what, answer, copy) => {
      website = () => answer;
      const { result } = await read("/today");
      await pass(5000);
      expect(result.current).toMatchObject({ status: "ready", data: { v: 1 }, error: null, copy });
    });

    it("too many for a moment: the website's own takes its place by itself", async () => {
      website = () => (asked.length === 1 ? tooMany(30) : { status: 200, body: { v: 2 } });
      const { result } = await read("/today");
      await pass(36_000);
      expect(result.current).toMatchObject({ status: "ready", data: { v: 2 }, copy: null });
    });
  });

  it("what is shown stays when a refresh fails, and goes when the website took it away", async () => {
    website = () => ({ status: 200, body: { v: 1 } });
    const { result } = await read("/items/prayer/x");
    await pass(0);
    await cache.delete([...cacheKeys()][0]!);
    const refresh = async (answer: Answer) => {
      website = () => answer;
      let how: ApiError | null | undefined;
      await act(async () => void result.current.reload().then((ended) => (how = ended)));
      await pass(5000);
      expect(how?.code).toBe(answer === "no line" ? "offline" : codeForStatus(answer.status));
      return result.current;
    };
    expect(await refresh({ status: 500 })).toMatchObject({ data: { v: 1 }, copy: "server" });
    expect(await refresh("no line")).toMatchObject({ data: { v: 1 }, copy: "offline" });
    expect(await refresh(tooMany(30))).toMatchObject({ data: { v: 1 }, copy: null, error: null });
    expect(await refresh({ status: 410 })).toMatchObject({
      data: null,
      status: "error",
      error: { code: "withdrawn" },
    });
  });
});

describe("a list (usePagedList)", () => {
  const rows = (page: number) => ({
    status: 200,
    body: { items: [`row ${page}`], page: { number: page, size: 1, total: 3, count: 3 } },
  });
  const pageOf = (path: string) => Number(/page=(\d)/.exec(path)?.[1] ?? 1);

  it("Show more hears of a refusal at once, and the same press brings the rows afterwards", async () => {
    let busy = true;
    website = (path) => (pageOf(path) > 1 && busy ? tooMany(30) : rows(pageOf(path)));
    const { result } = await renderHook(() => usePagedList<string>("/parishes", { pageSize: 1 }));
    await pass(0);
    expect(result.current.items).toEqual(["row 1"]);
    await act(async () => result.current.loadMore());
    await pass(0);
    expect(result.current).toMatchObject({
      moreError: { code: "rate_limited" },
      loadingMore: false,
      hasMore: true,
    });
    busy = false;
    await act(async () => result.current.loadMore());
    await pass(0);
    expect(result.current).toMatchObject({ items: ["row 1", "row 2"], moreError: null });
  });

  it("says when its rows are this phone's copy, and why", async () => {
    website = (path) => rows(pageOf(path));
    await mockClient.now!.get("/parishes", { query: { pageSize: 1 } });
    website = () => ({ status: 503 });
    const { result } = await renderHook(() => usePagedList<string>("/parishes", { pageSize: 1 }));
    await pass(5000);
    expect(result.current).toMatchObject({ items: ["row 1"], copy: "server" });
  });

  describe("what Show more brought, and how it ended, is of the list it was pressed under", () => {
    const list = (filter: string) =>
      renderHook(
        (query: { filter: string }) => usePagedList<string>("/parishes", { ...query, pageSize: 1 }),
        { initialProps: { filter } },
      );
    const refuse = (path: string) => (pageOf(path) > 1 ? tooMany(30) : rows(pageOf(path)));

    it("another filter: nothing is said of the refusal there", async () => {
      website = refuse;
      const { result, rerender } = await list("cathedral");
      await pass(0);
      await act(async () => result.current.loadMore());
      await pass(0);
      expect(result.current.moreError).toMatchObject({ code: "rate_limited" });
      await rerender({ filter: "basilica" });
      await pass(0);
      expect(result.current).toMatchObject({ items: ["row 1"], moreError: null, hasMore: true });
    });

    it("read anew: nor is it there any more", async () => {
      website = refuse;
      const { result } = await list("cathedral");
      await pass(0);
      await act(async () => result.current.loadMore());
      await pass(0);
      await act(async () => void result.current.reload());
      await pass(0);
      expect(result.current).toMatchObject({ items: ["row 1"], moreError: null, hasMore: true });
    });

    it("read anew while more rows were on their way: none is missing afterwards", async () => {
      website = (path) => rows(pageOf(path));
      const { result } = await list("cathedral");
      await pass(0);
      await act(async () => result.current.loadMore());
      await pass(0);
      let third = (_: Answer) => {};
      website = (path) =>
        pageOf(path) === 3 ? new Promise((resolve) => (third = resolve)) : rows(pageOf(path));
      await act(async () => result.current.loadMore());
      expect(result.current.loadingMore).toBe(true);
      await act(async () => void result.current.reload());
      await pass(0);
      await act(async () => third(rows(3)));
      await pass(0);
      expect(result.current).toMatchObject({ items: ["row 1"], loadingMore: false, hasMore: true });
      website = (path) => rows(pageOf(path));
      for (let i = 0; i < 2; i++) {
        await act(async () => result.current.loadMore());
        await pass(0);
      }
      expect(result.current.items).toEqual(["row 1", "row 2", "row 3"]);
    });

    it("another language: no row stays in the one before", async () => {
      website = (path) => rows(pageOf(path));
      const { result } = await list("cathedral");
      await pass(0);
      await act(async () => result.current.loadMore());
      await pass(0);
      expect(result.current.items).toEqual(["row 1", "row 2"]);
      await act(async () => useSettings.setState({ locale: "es" }));
      await pass(0);
      expect(result.current).toMatchObject({ items: ["row 1"], hasMore: true });
      await act(async () => useSettings.setState({ locale: "en" }));
    });
  });
});

/** The keys of what this phone has. */
function cacheKeys(): Iterable<string> {
  return (cache as unknown as { rows: Map<string, unknown> }).rows.keys();
}
