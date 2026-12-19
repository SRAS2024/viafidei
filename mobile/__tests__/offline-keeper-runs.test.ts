/**
 * 1.5 review (lane data): the offline keeper (src/offline/keep.ts) as the root layout starts it,
 * over hours in front, against a website in memory, with the app's own client and cache.
 *
 * - A Saved item that the website withdrew is asked for once, then at most once a day, also in
 *   the next run; the keeper's own marks ("no longer listed") never start it again, and all the
 *   rest is kept (1.5 asked for it about twice a second, for as long as the app was in front).
 * - One page that fails by itself (a 500) is passed over and rests, longer each time; the rest is
 *   kept. Only many failures in a row stop the pass.
 * - The library stops when the phone leaves Wi-Fi, and goes on where it was when it is back.
 * - Every question of the keeper says that it is asked ahead of time (X-VF-Prefetch: 1); a page
 *   a member opens does not.
 * - The library is kept in the language the app is read in. Polish lane data: that of another
 *   language goes only once the app has not been read in it for a month, and then only what the
 *   keeper kept by itself: every page the member opened stays, and what is Saved. Back in it within
 *   the month, nothing has gone and nothing is asked. (1.5 let it go at once, opened pages too.)
 */
import { AppState, type AppStateStatus } from "react-native";

import { MemoryCache, SqliteCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import {
  AT_ONCE,
  CORE,
  FAILS_IN_A_ROW,
  keepNow,
  keyOfItems,
  languagesToLetGo,
  LET_GO_AFTER_MS,
  libraryCopyIn,
  NOT_THERE_EVERY_MS,
  resetKeeping,
  REST_MS,
  startKeeping,
} from "@/offline/keep";
import { HISTORY_LIST_PATH } from "@/offline/lists";
import { resetConnection, useConnection, watchConnection } from "@/offline/network";
import { useFavorites, type Favorite } from "@/store/favorites";
import { storesRead, whenStoresRead } from "@/store/phone";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

jest.mock(
  "expo-sqlite",
  () => jest.requireActual<typeof import("./support/sqlite")>("./support/sqlite").expoSqlite,
);

type NetworkState = { isConnected: boolean; isInternetReachable: boolean; type: string };
/** The phone's network, and what hears of its changes (watchConnection). */
let mockNetwork: NetworkState = { isConnected: true, isInternetReachable: true, type: "CELLULAR" };
let mockHearing: ((state: NetworkState) => void)[] = [];
jest.mock("expo-network", () => ({
  addNetworkStateListener: (run: (state: NetworkState) => void) => {
    mockHearing.push(run);
    return { remove: () => void (mockHearing = mockHearing.filter((r) => r !== run)) };
  },
  getNetworkStateAsync: async () => mockNetwork,
}));

const BASE = "https://etviafidei.com/api/v1";
type Reply = { status: number; body: unknown; headers?: Record<string, string> };
let mockSite: (path: string, query: URLSearchParams) => Reply;
/** Every question, as "lang path?query", in order, with the headers it went with. */
let mockAsked: string[] = [];
let mockHeaders: Headers[] = [];
let mockOut = 0;
let mockLanguage = "en";
const mockCopies = new MemoryCache();
const mockClient = new ApiClient({
  baseUrl: () => BASE,
  locale: () => mockLanguage,
  cache: mockCopies,
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url, init) => {
    const u = new URL(url);
    const lang = u.searchParams.get("lang") ?? "";
    u.searchParams.delete("lang");
    u.searchParams.sort();
    const path = u.pathname.replace("/api/v1", "");
    const query = u.searchParams.toString();
    mockAsked.push(`${lang} ${path}${query ? `?${query}` : ""}`);
    mockHeaders.push(new Headers(init?.headers));
    mockOut++;
    try {
      // An answer takes a moment, as over a phone network.
      await new Promise((resolve) => setTimeout(resolve, 200));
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

jest.setTimeout(120_000);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const item = (type: string, slug: string) => ({
  ...{ id: `id-${slug}`, type, slug, title: slug, subtitle: null },
  ...{ url: `https://etviafidei.com/${slug}`, body: {} },
});
const page = <T>(items: T[], number = 1, count = 1) => ({
  items,
  page: { number, size: items.length, total: items.length, count },
});
const notFound: Reply = { status: 404, body: { error: { code: "not_found", message: "No." } } };
const withdrawn: Reply = {
  status: 410,
  body: { error: { code: "withdrawn", message: "This item was withdrawn." } },
};
const broken: Reply = {
  status: 500,
  body: { error: { code: "server_error", message: "Something went wrong." } },
};
const CATALOG = {
  sections: [
    { key: "prayers", title: "Prayers", filters: [] },
    { key: "saints", title: "Saints", defaultFilter: "feast-today", filters: [] },
    { key: "history", title: "Church History", filters: [] },
  ],
};
/** The library: two pages of a hundred, the first holding ten prayers of CORE. */
const LIBRARY = [
  ...CORE.slice(0, 10).map((at) => at.slug),
  ...Array.from({ length: 140 }, (_, i) => `library-prayer-${i}`),
].map((slug) => ({ type: "prayer", slug, title: slug }));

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
  if (at && at[1] !== "by-id") {
    return { status: 200, body: item(at[1]!, decodeURIComponent(at[2]!)) };
  }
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

/** What was asked, without the language; how often one page was. */
const paths = () => mockAsked.map((a) => a.slice(a.indexOf(" ") + 1));
const times = (path: string) => paths().filter((p) => p === path).length;
/** Whether this phone keeps its copy of `path` in `lang` for good. */
const keptIn = async (lang: string, path: string) =>
  (await mockCopies.get(`${path}?lang=${lang}`))?.kept ?? false;
const kept = (path: string) => keptIn(mockLanguage, path);
const OLD = "/items/prayer/old-devotion";

/** Time goes by with the app in front, as on a phone: each answer in its moment. */
async function during(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 10_000) {
    await jest.advanceTimersByTimeAsync(Math.min(10_000, left));
  }
}
/** The keeper has nothing out, and has not been asked to begin. */
async function quiet(): Promise<void> {
  for (let i = 0; i < 2000 && mockOut > 0; i++) await jest.advanceTimersByTimeAsync(50);
}
/** One pass, to its end. */
async function pass(): Promise<void> {
  let over = false;
  void keepNow().finally(() => (over = true));
  for (let i = 0; i < 20_000 && !over; i++) await jest.advanceTimersByTimeAsync(50);
  expect(over).toBe(true);
}

/** What hears that the app comes to the front (AppState). */
let front: ((state: AppStateStatus) => void)[] = [];
const comesToFront = () => {
  for (const f of [...front]) f("background");
  for (const f of [...front]) f("active");
};
/** The phone joins a network of this kind, as the system tells the app. */
const joins = (type: string) => {
  mockNetwork = { isConnected: true, isInternetReachable: true, type };
  for (const hear of [...mockHearing]) hear(mockNetwork);
};

beforeAll(async () => {
  if (!storesRead()) await new Promise<void>((resolve) => whenStoresRead(resolve));
});

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask", "nextTick"] });
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  front = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((type, run) => {
    const listener = run as (state: AppStateStatus) => void;
    if (type === "change") front.push(listener);
    return { remove: () => void (front = front.filter((f) => f !== listener)) } as never;
  });
  await mockCopies.clear();
  mockSite = website;
  mockAsked = [];
  mockHeaders = [];
  mockLanguage = "en";
  mockNetwork = { isConnected: true, isInternetReachable: true, type: "CELLULAR" };
  mockHearing = [];
  resetKeeping();
  resetConnection();
  useSettings.setState({ locale: "en", myParish: null });
  useFavorites.setState({ items: [], pending: [] } as never);
  useReminders.setState({ items: [] });
});
afterEach(async () => {
  resetKeeping();
  resetConnection();
  await quiet();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("a Saved item that the website withdrew", () => {
  const SAVED = [
    favorite("prayer", "hail-mary"),
    favorite("prayer", "old-devotion"),
    favorite("saint", "saint-joseph"),
    favorite("prayer", "memorare"),
  ];
  beforeEach(() => {
    useFavorites.setState({ items: SAVED } as never);
    mockSite = (path, query) => (path === OLD ? withdrawn : website(path, query));
  });

  it("is asked for once, marked, and all the rest is kept", async () => {
    startKeeping();
    await during(5 * MINUTE);
    expect(times(OLD)).toBe(1);
    expect(useFavorites.getState().items[1]!.withdrawn).toEqual({ reason: null });
    // Nothing is asked twice, and the keeper got past Saved: the lists and every prayer of CORE.
    expect(new Set(paths()).size).toBe(paths().length);
    expect(await kept("/catalog")).toBe(true);
    for (const at of CORE) expect(await kept(`/items/${at.type}/${at.slug}`)).toBe(true);
    for (const f of SAVED.filter((s) => s.slug !== "old-devotion")) {
      expect(await kept(`/items/${f.type}/${f.slug}`)).toBe(true);
    }
  });

  it("hours in front: asked no more until a day has gone by, then once", async () => {
    startKeeping();
    await during(5 * MINUTE);
    mockAsked = [];
    // The app comes back to the front, the internet comes and goes, a heart is pressed.
    for (let hour = 0; hour < 6; hour++) {
      await during(40 * MINUTE);
      comesToFront();
      await during(10 * MINUTE);
      useConnection.setState({ offline: true });
      useConnection.setState({ offline: false });
      await during(10 * MINUTE);
    }
    useFavorites.setState({ items: [...SAVED, favorite("devotion", "first-fridays")] } as never);
    await during(5 * MINUTE);
    expect(paths()).toEqual(["/items/devotion/first-fridays"]);
    // A day after it was asked: once more, and it is still marked.
    mockAsked = [];
    await during(NOT_THERE_EVERY_MS - 6 * HOUR);
    comesToFront();
    await during(5 * MINUTE);
    expect(paths()).toEqual([OLD]);
    expect(useFavorites.getState().items[1]!.withdrawn).toEqual({ reason: null });
  });

  it("the next run of the app asks for it no sooner either", async () => {
    startKeeping();
    await during(5 * MINUTE);
    expect(times(OLD)).toBe(1);
    // The app is closed and opened again an hour later.
    resetKeeping();
    await during(HOUR);
    startKeeping();
    await during(5 * MINUTE);
    expect(times(OLD)).toBe(1);
  });

  it("listed again (the website answers): the mark goes, and nothing begins again for it", async () => {
    useFavorites.setState({
      items: SAVED.map((f) =>
        f.slug === "old-devotion" ? { ...f, withdrawn: { reason: null } } : f,
      ),
    } as never);
    mockSite = website;
    startKeeping();
    await during(5 * MINUTE);
    expect(times(OLD)).toBe(1);
    expect(useFavorites.getState().items[1]).not.toHaveProperty("withdrawn");
    expect(new Set(paths()).size).toBe(paths().length);
  });
});

describe("what the keeper marks itself", () => {
  it("starts nothing: a mark, a mark taken back, a title that changed", async () => {
    useFavorites.setState({ items: [favorite("prayer", "memorare")] } as never);
    startKeeping();
    await during(5 * MINUTE);
    mockAsked = [];
    useFavorites.getState().markWithdrawn("prayer", "memorare", null);
    await during(5 * MINUTE);
    useFavorites.getState().clearWithdrawn("prayer", "memorare");
    await during(5 * MINUTE);
    useFavorites.setState({
      items: [favorite("prayer", "memorare", { title: "The Memorare" })],
    } as never);
    await during(5 * MINUTE);
    expect(mockAsked).toEqual([]);
  });

  it("the store writes nothing for a mark that is there already, or a move to where it is", () => {
    useFavorites.setState({
      items: [favorite("prayer", "memorare"), favorite("prayer", "angelus")],
    } as never);
    const { markWithdrawn, moveTo } = useFavorites.getState();
    markWithdrawn("prayer", "memorare", "closed");
    const marked = useFavorites.getState().items;
    markWithdrawn("prayer", "memorare", "closed");
    expect(useFavorites.getState().items).toBe(marked);
    // Another reason is another mark.
    markWithdrawn("prayer", "memorare", null);
    expect(useFavorites.getState().items).not.toBe(marked);
    const angelus = {
      id: "id-angelus",
      type: "prayer" as const,
      slug: "angelus",
      title: "angelus",
    };
    const before = useFavorites.getState().items;
    moveTo({ type: "prayer", slug: "angelus" }, angelus);
    expect(useFavorites.getState().items).toBe(before);
    moveTo({ type: "prayer", slug: "angelus" }, { ...angelus, slug: "the-angelus" });
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["memorare", "the-angelus"]);
  });

  it("keyOfItems: what is kept, whatever the order, marks or titles", () => {
    const a = [favorite("prayer", "a"), favorite("saint", "b")];
    const b = [
      favorite("saint", "b", { title: "B" }),
      favorite("prayer", "a", { withdrawn: { reason: null } }),
    ];
    expect(keyOfItems(a)).toBe(keyOfItems(b));
    expect(keyOfItems(a)).not.toBe(keyOfItems([favorite("prayer", "a")]));
  });
});

describe("one page that fails by itself", () => {
  const BROKEN = "/items/prayer/broken-one";
  beforeEach(() => {
    useFavorites.setState({
      items: [favorite("prayer", "broken-one"), favorite("prayer", "memorare")],
    } as never);
    mockSite = (path, query) => (path === BROKEN ? broken : website(path, query));
  });

  it("is passed over: the rest of Saved, the lists and CORE are kept", async () => {
    await pass();
    expect(times(BROKEN)).toBe(1);
    expect(await kept("/items/prayer/memorare")).toBe(true);
    expect(await kept("/catalog")).toBe(true);
    for (const at of CORE) expect(await kept(`/items/${at.type}/${at.slug}`)).toBe(true);
  });

  it("rests, longer each time, and is kept once it answers", async () => {
    await pass();
    mockAsked = [];
    // Right away: it rests, and nothing else is asked for.
    await pass();
    expect(mockAsked).toEqual([]);
    // After its rest: once.
    await during(REST_MS);
    await pass();
    expect(paths()).toEqual([BROKEN]);
    // Its rest is longer now.
    mockAsked = [];
    await during(REST_MS);
    await pass();
    expect(mockAsked).toEqual([]);
    await during(REST_MS);
    mockSite = website;
    await pass();
    expect(paths()).toEqual([BROKEN]);
    expect(await kept(BROKEN)).toBe(true);
    // Kept whole now: nothing more.
    mockAsked = [];
    await pass();
    expect(mockAsked).toEqual([]);
  });

  it("two hours in front, as the app starts it: it is asked a few times, never more", async () => {
    startKeeping();
    await during(5 * MINUTE);
    for (let i = 0; i < 4; i++) {
      await during(30 * MINUTE);
      comesToFront();
    }
    await during(5 * MINUTE);
    expect(times(BROKEN)).toBeLessThanOrEqual(4);
    for (const at of CORE) expect(await kept(`/items/${at.type}/${at.slug}`)).toBe(true);
  });

  it("failures at the end of one pass are not counted in the next (polish lane data)", async () => {
    // A pass with everything kept, then two new Saved pages that each fail by themselves, the last
    // questions of their pass: two failures in a row when that pass ends.
    useFavorites.setState({ items: [] } as never);
    mockSite = (path, query) => (/\/broken-/.test(path) ? broken : website(path, query));
    await pass();
    useFavorites.setState({
      items: [favorite("prayer", "broken-one"), favorite("prayer", "broken-two")],
    } as never);
    mockAsked = [];
    await pass();
    expect(paths().sort()).toEqual(["/items/prayer/broken-one", "/items/prayer/broken-two"]);
    // The next pass: one more page fails by itself, first, then four that answer. One failure is
    // not three in a row: the pass goes on, and keeps them all (1.5 stopped at the first).
    const GOOD = ["saved-one", "saved-two", "saved-three", "saved-four"];
    useFavorites.setState({
      items: [
        favorite("prayer", "broken-three"),
        ...GOOD.map((slug) => favorite("prayer", slug)),
        favorite("prayer", "broken-one"),
        favorite("prayer", "broken-two"),
      ],
    } as never);
    mockAsked = [];
    await pass();
    expect(times("/items/prayer/broken-three")).toBe(1);
    for (const slug of GOOD) expect(await kept(`/items/prayer/${slug}`)).toBe(true);
    // The two that failed before still rest.
    expect(times("/items/prayer/broken-one") + times("/items/prayer/broken-two")).toBe(0);
  });

  it("when every page fails, the website is in trouble: the pass stops after a few", async () => {
    mockSite = () => broken;
    await pass();
    expect(mockAsked.length).toBeLessThanOrEqual(FAILS_IN_A_ROW + AT_ONCE - 1);
    // Asked again later by itself, as when nobody answers.
    mockSite = website;
    mockAsked = [];
    await during(10 * MINUTE + 1000);
    await quiet();
    await during(2 * MINUTE);
    expect(await kept("/catalog")).toBe(true);
  });
});

describe("the library on Wi-Fi", () => {
  const library = () => paths().filter((p) => p.startsWith("/items/prayer/library-prayer-"));

  it("stops as the phone leaves Wi-Fi, and goes on where it was when it is back", async () => {
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "WIFI" };
    watchConnection();
    let leftAt = -1;
    mockSite = (path, query) => {
      // The member walks out of the house once the library has begun.
      if (leftAt < 0 && path.startsWith("/items/prayer/library-prayer-")) {
        leftAt = mockAsked.length;
        joins("CELLULAR");
      }
      return website(path, query);
    };
    startKeeping();
    await during(10 * MINUTE);
    expect(leftAt).toBeGreaterThan(0);
    // What was out when it left, and nothing more.
    expect(library().length).toBeLessThanOrEqual(AT_ONCE);
    // An hour on the phone network, the app coming to the front: nothing of the library.
    const before = library().length;
    await during(40 * MINUTE);
    comesToFront();
    await during(20 * MINUTE);
    expect(library().length).toBe(before);
    // Home again: the rest of the library comes, each prayer once.
    joins("WIFI");
    await during(15 * MINUTE);
    for (const p of LIBRARY) expect(await kept(`/items/prayer/${p.slug}`)).toBe(true);
    expect(new Set(library()).size).toBe(library().length);
    expect(library()).toHaveLength(LIBRARY.length - 10);
  });

  it("a network that cannot be read counts as a phone network", async () => {
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "UNKNOWN" };
    await pass();
    expect(paths().some((p) => p.includes("pageSize=100"))).toBe(false);
    expect(library()).toEqual([]);
  });
});

describe("every question of the keeper", () => {
  it("says it is asked ahead of time (X-VF-Prefetch: 1); a page a member opens does not", async () => {
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "WIFI" };
    useFavorites.setState({
      items: [favorite("prayer", "memorare"), favorite("prayer", "old-name", { id: "p9" })],
    } as never);
    mockSite = (path, query) => {
      if (path === "/items/prayer/old-name") return notFound;
      if (path === "/items/by-id/p9") return { status: 200, body: item("prayer", "new-name") };
      return website(path, query);
    };
    await pass();
    expect(paths()).toContain("/items/by-id/p9");
    expect(paths()).toContain("/sections/prayers/items?page=1&pageSize=100");
    expect(mockHeaders).toHaveLength(mockAsked.length);
    expect(mockHeaders.every((h) => h.get("X-VF-Prefetch") === "1")).toBe(true);
    // A page opened by a member files its demand as before.
    mockHeaders = [];
    const opened = mockClient.get("/items/prayer/angelus", { keep: true });
    await jest.advanceTimersByTimeAsync(500);
    await opened;
    expect(mockHeaders).toHaveLength(1);
    expect(mockHeaders[0]!.get("X-VF-Prefetch")).toBeNull();
  });
});

describe("the library in the language the app is read in", () => {
  beforeEach(() => {
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "WIFI" };
    useFavorites.setState({ items: [favorite("prayer", "library-prayer-3")] } as never);
  });
  const read = (lang: "en" | "es") => {
    useSettings.setState({ locale: lang });
    mockLanguage = lang;
  };

  /** The phone's clock goes on by `ms` (days, between two passes). */
  const daysLater = (ms: number) => jest.setSystemTime(Date.now() + ms);
  /** A page the member opens, as an item's page asks for it. */
  const opens = async (path: string) => {
    const opened = mockClient.get(path, { keep: true });
    await jest.advanceTimersByTimeAsync(500);
    await opened;
  };

  it("another language: the other's library stays a month, then goes; what the member opened and Saved stays (polish lane data)", async () => {
    await pass();
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(true);
    await opens("/items/prayer/library-prayer-7");
    read("es");
    await pass();
    expect(await keptIn("es", "/items/prayer/library-prayer-5")).toBe(true);
    // A day short of a month in Spanish: the English library is all here, kept.
    daysLater(LET_GO_AFTER_MS - DAY);
    await pass();
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(true);
    expect(await keptIn("en", "/items/prayer/our-father")).toBe(true);
    // A month: the English library, CORE's prayers and guides with it, is let go.
    daysLater(DAY);
    await pass();
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(false);
    expect(await keptIn("en", "/items/prayer/our-father")).toBe(false);
    expect(await keptIn("en", "/items/guide/how-to-pray-the-rosary")).toBe(false);
    // The page the member opened stays; what is Saved too, in every language; the lists are no library.
    expect(await keptIn("en", "/items/prayer/library-prayer-7")).toBe(true);
    expect(await keptIn("en", "/items/prayer/library-prayer-3")).toBe(true);
    expect((await mockCopies.get("/catalog?lang=en"))?.kept).toBe(true);
    // Back in English: kept anew; the Spanish one, read in until now, stays.
    read("en");
    await pass();
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(true);
    expect(await keptIn("en", "/items/prayer/our-father")).toBe(true);
    expect(await keptIn("es", "/items/prayer/library-prayer-5")).toBe(true);
  });

  it("back within the month: nothing of it has gone, and nothing is asked for it (polish lane data)", async () => {
    await pass();
    read("es");
    await pass();
    daysLater(2 * DAY);
    mockAsked = [];
    read("en");
    await pass();
    expect(mockAsked).toEqual([]);
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(true);
    expect(await keptIn("en", "/items/guide/how-to-pray-the-rosary")).toBe(true);
    // And to and fro: neither is let go, nothing is asked.
    read("es");
    await pass();
    read("en");
    await pass();
    expect(mockAsked).toEqual([]);
    expect(await keptIn("es", "/items/prayer/library-prayer-5")).toBe(true);
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(true);
  });

  it("let go also offline, and what has gone by then is asked for again", async () => {
    await pass();
    read("es");
    daysLater(LET_GO_AFTER_MS);
    mockNetwork = { isConnected: false, isInternetReachable: false, type: "NONE" };
    await pass();
    expect(mockAsked.every((a) => a.startsWith("en "))).toBe(true);
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(false);
    // The copy has gone meanwhile (the cache let it go in its time).
    await mockCopies.delete("/items/prayer/library-prayer-5?lang=en");
    read("en");
    mockNetwork = { isConnected: true, isInternetReachable: true, type: "WIFI" };
    mockAsked = [];
    await pass();
    // A month on, the library's time has come too: each page once, that one with them.
    expect(times("/items/prayer/library-prayer-5")).toBe(1);
    expect(await keptIn("en", "/items/prayer/library-prayer-5")).toBe(true);
  });

  it("languagesToLetGo: a month unread; one without a time, or a clock put back, counts from now", () => {
    const now = Date.UTC(2026, 11, 18);
    const { stamps, others } = languagesToLetGo(
      {
        en: { core: now - DAY, used: now - DAY },
        es: { library: now - 40 * DAY, used: now - LET_GO_AFTER_MS },
        fr: { used: now - LET_GO_AFTER_MS + 1 },
        it: { core: now - 50 * DAY },
        pt: { used: now + 5 * DAY },
      },
      "de",
      now,
    );
    expect([...others]).toEqual(["es"]);
    expect(stamps).toEqual({
      en: { core: now - DAY, used: now - DAY },
      fr: { used: now - LET_GO_AFTER_MS + 1 },
      it: { core: now - 50 * DAY, used: now },
      pt: { used: now },
      de: { used: now },
    });
    // The language read in now is never let go, however long since.
    expect(languagesToLetGo({ en: { used: now - 90 * DAY } }, "en", now)).toEqual({
      stamps: { en: { used: now } },
      others: new Set(),
    });
  });

  it("libraryCopyIn: a prayer's or one of CORE's guides' page in a language let go", () => {
    const langs = new Set(["en"]);
    const stay = new Set(["/items/prayer/kept-one"]);
    expect(libraryCopyIn("/items/prayer/memorare?lang=en", langs, stay)).toBe(true);
    expect(libraryCopyIn("/items/guide/how-to-go-to-confession?lang=en", langs, stay)).toBe(true);
    expect(libraryCopyIn("/items/prayer/memorare?lang=es", langs, stay)).toBe(false);
    expect(libraryCopyIn("/items/prayer/kept-one?lang=en", langs, stay)).toBe(false);
    expect(libraryCopyIn("/items/guide/how-to-fast?lang=en", langs, stay)).toBe(false);
    expect(libraryCopyIn("/items/saint/saint-joseph?lang=en", langs, stay)).toBe(false);
    expect(libraryCopyIn("/items/prayer/memorare/offline?chosen=la&lang=en", langs, stay)).toBe(
      false,
    );
    expect(libraryCopyIn("/items/prayer/memorare", langs, stay)).toBe(false);
  });

  it("in the phone's database too: a copy let go is no longer kept, and goes in its time", async () => {
    const db = new SqliteCache();
    // Kept by the keeper alone (polish lane data: only such a copy is let go).
    const row = (key: string, kept: boolean) => ({
      key,
      etag: null,
      body: "{}",
      fetchedAt: Date.UTC(2026, 11, 1),
      kept,
      keeper: kept,
    });
    await db.put(row("/items/prayer/a?lang=en", true));
    await db.put(row("/items/prayer/b?lang=en", true));
    await db.put(row("/items/prayer/c?lang=en", false));
    // One the member opened.
    await db.put({ ...row("/items/prayer/d?lang=en", true), keeper: false });
    await db.release([
      ...["/items/prayer/a?lang=en", "/items/prayer/c?lang=en", "/items/prayer/d?lang=en"],
      "/nothing",
    ]);
    expect((await db.get("/items/prayer/a?lang=en"))?.kept).toBe(false);
    expect((await db.get("/items/prayer/b?lang=en"))?.kept).toBe(true);
    expect((await db.get("/items/prayer/c?lang=en"))?.kept).toBe(false);
    expect((await db.get("/items/prayer/d?lang=en"))?.kept).toBe(true);
    // Asked for again later, as an opened page is: kept again.
    await db.put({ ...row("/items/prayer/a?lang=en", true), fetchedAt: Date.UTC(2026, 11, 2) });
    expect((await db.get("/items/prayer/a?lang=en"))?.kept).toBe(true);
    // Many at once.
    const many = Array.from({ length: 450 }, (_, i) => `/items/prayer/p${i}?lang=en`);
    for (const key of many) await db.put(row(key, true));
    await db.release(many);
    const still = await Promise.all(many.map((key) => db.get(key)));
    expect(still.filter((r) => r?.kept)).toEqual([]);
  });
});
