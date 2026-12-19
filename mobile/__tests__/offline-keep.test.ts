/**
 * 1.5, offline A+ (lane app-data): what the phone keeps by itself so that it opens without the
 * internet (src/offline/keep.ts): every Saved item (and what the prayers of My Content pray, and
 * My parish), the section lists as the lists ask for them, and the everyday prayers: the 27 of
 * CORE on any connection, the whole library on Wi-Fi. Politely: two at a time, with a pause
 * after each; a refusal stops it until later, and the next pass asks only for what is missing.
 * A Saved page whose slug has gone is found by its id, and what the phone keeps follows it.
 *
 * The app's own client and cache, against a website in memory.
 */
import { AppState } from "react-native";

import { MemoryCache } from "@/api/cache";
import { ApiClient, type Query } from "@/api/client";
import {
  AT_ONCE,
  BETWEEN_MS,
  CORE,
  dueAgain,
  EVERY_MS,
  keepNow,
  resetKeeping,
  savedThings,
} from "@/offline/keep";
import {
  HISTORY_LIST_PATH,
  historyListQuery,
  sectionListPath,
  sectionListQuery,
  sectionPageSize,
} from "@/offline/lists";
import { resetConnection, useConnection } from "@/offline/network";
import { useFavorites, type Favorite } from "@/store/favorites";
import { storesRead, whenStoresRead } from "@/store/phone";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

/** The phone's network: Wi-Fi, a phone network, or none. */
let mockNetwork = { isConnected: true, isInternetReachable: true, type: "CELLULAR" };
jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: async () => mockNetwork,
}));

const BASE = "https://etviafidei.com/api/v1";
type Reply = { status: number; body: unknown; headers?: Record<string, string> };
/** What the website answers, by path (without the language). */
let mockSite: (path: string, query: URLSearchParams) => Reply;
/** Every question, as "lang path?query", in order; when it began; how many were out at once. */
let mockAsked: string[] = [];
let mockStarted: number[] = [];
let mockOut = 0;
let mockMost = 0;
let mockLanguage = "en";
const mockCopies = new MemoryCache();
const mockClient = new ApiClient({
  baseUrl: () => BASE,
  locale: () => mockLanguage,
  cache: mockCopies,
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    const u = new URL(url);
    const lang = u.searchParams.get("lang") ?? "";
    u.searchParams.delete("lang");
    u.searchParams.sort();
    const path = u.pathname.replace("/api/v1", "");
    const query = u.searchParams.toString();
    mockAsked.push(`${lang} ${path}${query ? `?${query}` : ""}`);
    mockStarted.push(Date.now());
    mockOut++;
    mockMost = Math.max(mockMost, mockOut);
    try {
      // An answer takes a moment: the next question may go out meanwhile.
      await new Promise((resolve) => setTimeout(resolve, 20));
      const { status, body, headers } = mockSite(path, u.searchParams);
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json", ...headers },
      });
    } finally {
      mockOut--;
    }
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));

const item = (type: string, slug: string, id = `id-${slug}`) => ({
  ...{ id, type, slug, title: slug, subtitle: null, url: `https://etviafidei.com/${slug}` },
  body: {},
});
const page = <T>(items: T[], number = 1, count = 1) => ({
  items,
  page: { number, size: items.length, total: items.length, count },
});
const notFound: Reply = { status: 404, body: { error: { code: "not_found", message: "No." } } };
/** Railway's own answer while the website is down (December 2026). */
const hostDown: Reply = {
  status: 404,
  body: { status: "error", code: 404, message: "Application not found" },
  headers: { "x-railway-fallback": "true" },
};
const CATALOG = {
  sections: [
    { key: "prayers", title: "Prayers", filters: [] },
    { key: "saints", title: "Saints", defaultFilter: "feast-today", filters: [] },
    { key: "history", title: "Church History", filters: [] },
    { key: "parishes", title: "Parishes", filters: [] },
  ],
};
/** The library: two pages of a hundred, the first holding ten prayers of CORE. */
const LIBRARY = [
  ...CORE.slice(0, 10).map((at) => at.slug),
  ...Array.from({ length: 140 }, (_, i) => `library-prayer-${i}`),
].map((slug) => ({ type: "prayer", slug, title: slug }));

/** The website as it is when all is well. */
function website(path: string, query: URLSearchParams): Reply {
  if (path === "/catalog") return { status: 200, body: CATALOG };
  if (path === "/sections/prayers/items" && query.get("pageSize") === "100") {
    const number = Number(query.get("page"));
    return { status: 200, body: page(LIBRARY.slice((number - 1) * 100, number * 100), number, 2) };
  }
  if (/^\/sections\/\w[\w-]*\/items$/.test(path) || path === HISTORY_LIST_PATH) {
    return { status: 200, body: page([]) };
  }
  const at = /^\/items\/([a-z-]+)\/([^/]+)$/.exec(path);
  if (at && at[1] !== "by-id")
    return { status: 200, body: item(at[1]!, decodeURIComponent(at[2]!)) };
  return notFound;
}

const favorite = (type: string, slug: string, more: Partial<Favorite> = {}): Favorite =>
  ({
    id: `id-${slug}`,
    type,
    slug,
    title: slug,
    savedAt: "2026-12-01T10:00:00Z",
    ...more,
  }) as Favorite;

const prayerReminder = (slug: string, id?: string) => ({
  id: `rem-${slug}`,
  kind: "prayer" as const,
  enabled: true,
  hour: 8,
  minute: 0,
  repeat: { kind: "daily" as const },
  prayer: { type: "prayer", slug, title: slug, ...(id ? { id } : null) },
});

/** What was asked, without the language. */
const paths = () => mockAsked.map((a) => a.slice(a.indexOf(" ") + 1));
const keyOf = (path: string, query?: Query) => mockClient.cacheKey(path, query ? { query } : {});
const kept = async (path: string, query?: Query) =>
  (await mockCopies.get(keyOf(path, query)))?.kept ?? false;

/** A pass, to its end, as time goes by. */
async function pass(): Promise<void> {
  let over = false;
  void keepNow().finally(() => (over = true));
  for (let i = 0; i < 20_000 && !over; i++) await jest.advanceTimersByTimeAsync(50);
  expect(over).toBe(true);
}

beforeAll(async () => {
  if (!storesRead()) await new Promise<void>((resolve) => whenStoresRead(resolve));
});

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask", "nextTick"] });
  // The app is in front.
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  await mockCopies.clear();
  mockSite = website;
  mockAsked = [];
  mockStarted = [];
  mockMost = 0;
  mockLanguage = "en";
  mockNetwork = { isConnected: true, isInternetReachable: true, type: "CELLULAR" };
  resetKeeping();
  resetConnection();
  useSettings.setState({ locale: "en", myParish: null });
  useFavorites.setState({ items: [], pending: [] } as never);
  useReminders.setState({ items: [] });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("on a phone network", () => {
  it("Saved, My Content's prayers, My parish, the lists and CORE: each once, kept", async () => {
    useFavorites.setState({
      items: [favorite("prayer", "hail-mary"), favorite("saint", "saint-joseph")],
    } as never);
    useReminders.setState({ items: [prayerReminder("angelus", "id-angelus")] as never });
    useSettings.setState({
      myParish: { id: "par-1", slug: "st-mary", title: "St Mary" },
    } as never);
    await pass();

    // Each page once, though the Hail Mary is Saved and in CORE.
    expect(new Set(paths()).size).toBe(paths().length);
    for (const [type, slug] of [
      ["prayer", "hail-mary"],
      ["saint", "saint-joseph"],
      ["prayer", "angelus"],
      ["parish", "st-mary"],
      ...CORE.map((c) => [c.type, c.slug]),
    ]) {
      expect(await kept(`/items/${type}/${slug}`)).toBe(true);
    }
    // The lists as the lists themselves ask (lists.ts), the parishes' (a map, by place) left out.
    expect(await kept("/catalog")).toBe(true);
    expect(await kept(sectionListPath("prayers"), sectionListQuery("prayers", null))).toBe(true);
    expect(await kept(sectionListPath("saints"), sectionListQuery("saints", "feast-today"))).toBe(
      true,
    );
    expect(await kept(HISTORY_LIST_PATH, historyListQuery(null, "oldest"))).toBe(true);
    expect(paths().some((p) => p.startsWith("/sections/parishes"))).toBe(false);
    // Not the library: that waits for Wi-Fi.
    expect(paths().some((p) => p.includes("pageSize=100"))).toBe(false);
    expect(paths().every((p) => !p.startsWith("/items/prayer/library-prayer"))).toBe(true);
  });

  it("politely: two at a time, a pause after each, never more than four in a second", async () => {
    await pass();
    expect(AT_ONCE).toBe(2);
    expect(mockMost).toBeLessThanOrEqual(AT_ONCE);
    expect(mockAsked.length).toBeGreaterThan(20);
    for (const at of mockStarted) {
      const inASecond = mockStarted.filter((t) => t >= at && t < at + 1000).length;
      expect(inASecond).toBeLessThanOrEqual(2 * AT_ONCE);
    }
    // Each lane waits after each answer.
    const last = mockStarted.at(-1)! - mockStarted[0]!;
    expect(last).toBeGreaterThanOrEqual(((mockAsked.length - AT_ONCE) / AT_ONCE) * BETWEEN_MS);
  });

  it("the next pass asks for nothing it has; a week later, Saved and the lists again", async () => {
    useFavorites.setState({ items: [favorite("prayer", "memorare")] } as never);
    await pass();
    const first = mockAsked.length;
    mockAsked = [];
    await pass();
    expect(mockAsked).toEqual([]);
    // A heart pressed meanwhile: only that page.
    useFavorites.setState({
      items: [favorite("prayer", "memorare"), favorite("devotion", "first-fridays")],
    } as never);
    await pass();
    expect(paths()).toEqual(["/items/devotion/first-fridays"]);
    mockAsked = [];
    jest.setSystemTime(Date.now() + EVERY_MS.saved);
    await pass();
    expect(paths()).toEqual(
      expect.arrayContaining([
        "/items/prayer/memorare",
        "/items/devotion/first-fridays",
        "/catalog",
        `/sections/prayers/items?pageSize=30`,
      ]),
    );
    // CORE is asked for again when its own time has come (a month).
    expect(paths()).not.toContain("/items/prayer/our-father");
    expect(mockAsked.length).toBeLessThan(first);
  });

  it("in another language, asked for in that language", async () => {
    await pass();
    mockAsked = [];
    useSettings.setState({ locale: "es" });
    mockLanguage = "es";
    await pass();
    expect(mockAsked.length).toBeGreaterThan(20);
    expect(mockAsked.every((a) => a.startsWith("es "))).toBe(true);
  });
});

describe("on Wi-Fi", () => {
  beforeEach(() => {
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "WIFI" };
  });

  it("the whole prayer library too, from its list, CORE's prayers not twice", async () => {
    await pass();
    expect(paths()).toEqual(
      expect.arrayContaining([
        "/sections/prayers/items?page=1&pageSize=100",
        "/sections/prayers/items?page=2&pageSize=100",
      ]),
    );
    for (const p of LIBRARY) expect(await kept(`/items/prayer/${p.slug}`)).toBe(true);
    expect(new Set(paths()).size).toBe(paths().length);
    // The list of the library is read for this, not kept as a page.
    expect(await kept(sectionListPath("prayers"), { page: 1, pageSize: 100 })).toBe(false);
    // Kept whole: the next pass asks for nothing.
    mockAsked = [];
    await pass();
    expect(mockAsked).toEqual([]);
  });

  it("on a phone network the library waits; on Wi-Fi it comes", async () => {
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "CELLULAR" };
    await pass();
    expect(paths().some((p) => p.includes("pageSize=100"))).toBe(false);
    mockAsked = [];
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "WIFI" };
    await pass();
    // CORE and the lists are there: only the library is asked for.
    expect(
      paths().filter((p) => !p.includes("library-prayer") && !p.includes("pageSize=100")),
    ).toEqual([]);
    expect(paths().filter((p) => p.includes("library-prayer")).length).toBe(LIBRARY.length - 10);
  });
});

describe("when nobody answers", () => {
  it("offline: nothing is asked", async () => {
    mockNetwork = { isConnected: false, isInternetReachable: false, type: "NONE" };
    await pass();
    expect(mockAsked).toEqual([]);
  });

  it("the website down (the host's own answer): it stops at once, and goes on later where it was", async () => {
    let answered = 0;
    mockSite = (path, query) => (++answered > 6 ? hostDown : website(path, query));
    useFavorites.setState({ items: [favorite("prayer", "memorare")] } as never);
    await pass();
    const stoppedAt = mockAsked.length;
    // Two lanes: what was out when it stopped, and nothing more.
    expect(stoppedAt).toBeLessThanOrEqual(6 + AT_ONCE);
    // The host's 404 withdraws nothing and moves nothing.
    expect(useFavorites.getState().items).toEqual([favorite("prayer", "memorare")]);
    mockSite = website;
    mockAsked = [];
    // Asked again by itself, later.
    await jest.advanceTimersByTimeAsync(10 * 60_000 + 1000);
    for (let i = 0; i < 2000 && mockOut > 0; i++) await jest.advanceTimersByTimeAsync(50);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(mockAsked.length).toBeGreaterThan(0);
    // What it had kept is not asked for again: it goes on where it was.
    expect(paths()).not.toContain("/items/prayer/memorare");
    expect(paths()).not.toContain("/items/prayer/sign-of-the-cross");
    expect(paths()).toContain("/items/prayer/our-father");
    for (const at of CORE) expect(await kept(`/items/${at.type}/${at.slug}`)).toBe(true);
  });

  it("the phone going offline stops it: nothing more is asked", async () => {
    mockSite = (path, query) => {
      if (mockAsked.length >= 4) useConnection.setState({ offline: true });
      return website(path, query);
    };
    await pass();
    expect(mockAsked.length).toBeLessThanOrEqual(4 + AT_ONCE);
  });
});

describe("a Saved page that is not where it was", () => {
  it("found by its id: Saved and the reminder follow it, and its page is kept at its new address", async () => {
    useFavorites.setState({
      items: [favorite("prayer", "old-name", { id: "p9", title: "Old Name" })],
    } as never);
    useReminders.setState({ items: [prayerReminder("old-name", "p9")] as never });
    mockSite = (path, query) => {
      if (path === "/items/prayer/old-name") return notFound;
      if (path === "/items/by-id/p9") {
        return { status: 200, body: { ...item("prayer", "new-name", "p9"), title: "New Name" } };
      }
      return website(path, query);
    };
    await pass();
    expect(useFavorites.getState().items).toEqual([
      expect.objectContaining({ id: "p9", type: "prayer", slug: "new-name", title: "New Name" }),
    ]);
    expect(useReminders.getState().items[0]!.prayer).toEqual({
      type: "prayer",
      slug: "new-name",
      title: "New Name",
      id: "p9",
    });
    expect(await kept("/items/prayer/new-name")).toBe(true);
    // The question by id is not a page of its own on the phone.
    expect(await kept("/items/by-id/p9")).toBe(false);
  });

  it("the website's own 404 without an id known: kept as it is", async () => {
    useFavorites.setState({ items: [favorite("prayer", "gone", { id: "" })] } as never);
    mockSite = (path, query) => (path === "/items/prayer/gone" ? notFound : website(path, query));
    await pass();
    expect(paths().some((p) => p.startsWith("/items/by-id/"))).toBe(false);
    expect(useFavorites.getState().items).toEqual([favorite("prayer", "gone", { id: "" })]);
  });

  it("marked 'no longer listed' and answering after all: listed again", async () => {
    useFavorites.setState({
      items: [favorite("prayer", "memorare", { withdrawn: { reason: null } } as never)],
    } as never);
    await pass();
    expect(useFavorites.getState().items[0]).not.toHaveProperty("withdrawn");
  });

  it("withdrawn by the website (its own 410): marked so", async () => {
    useFavorites.setState({ items: [favorite("prayer", "old-devotion")] } as never);
    mockSite = (path, query) =>
      path === "/items/prayer/old-devotion"
        ? { status: 410, body: { error: { code: "withdrawn", message: "Withdrawn." } } }
        : website(path, query);
    await pass();
    expect(useFavorites.getState().items[0]!.withdrawn).toBeTruthy();
  });
});

describe("pure helpers", () => {
  it("dueAgain: never kept, its time come, or a clock put back", () => {
    expect(dueAgain(undefined, 10, 5)).toBe(true);
    expect(dueAgain(100, 10, 105)).toBe(false);
    expect(dueAgain(100, 10, 110)).toBe(true);
    expect(dueAgain(100, 10, 50)).toBe(true);
  });

  it("savedThings: each once, with the id known", () => {
    useFavorites.setState({ items: [favorite("prayer", "angelus")] } as never);
    useReminders.setState({
      items: [prayerReminder("angelus", "id-angelus"), prayerReminder("memorare")] as never,
    });
    useSettings.setState({ myParish: { id: "par-1", slug: "st-mary", title: "St Mary" } } as never);
    expect(savedThings()).toEqual([
      { type: "prayer", slug: "angelus", id: "id-angelus", withdrawn: false },
      { type: "prayer", slug: "memorare" },
      { type: "parish", slug: "st-mary", id: "par-1" },
    ]);
  });

  it("the lists' questions: the sacraments on one page, the rest thirty at a time", () => {
    expect(sectionPageSize("sacraments")).toBe(60);
    expect(sectionListQuery("prayers", null)).toEqual({ filter: undefined, pageSize: 30 });
    expect(sectionListQuery("saints", "martyrs")).toEqual({ filter: "martyrs", pageSize: 30 });
    expect(historyListQuery(null, "oldest")).toEqual({
      theme: undefined,
      order: "oldest",
      pageSize: 60,
    });
    expect(sectionListPath("saints")).toBe("/sections/saints/items");
  });
});
