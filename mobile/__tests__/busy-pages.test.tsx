/**
 * Too many requests at once: everybody behind one internet address (a parish hall's Wi-Fi, a phone
 * company) asks the website in one minute, and it says in how many seconds to ask again (429,
 * docs/api-v1.md §1.6). Every page then says so in the app's words, and comes by itself as soon as
 * it may; a reader who has the page before them is told nothing. And nobody asks for more than is
 * needed: the prayer library, eleven pages, once for each day, however often Explore is opened.
 *
 * The whole app is drawn, and the real client answers over a website made here.
 */
import { router } from "expo-router";
import { act, renderRouter, screen, within } from "expo-router/testing-library";

import { MemoryCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import { getPlayer, usePlayer } from "@/audio";
import { useHours } from "@/hours/availability";
import { translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { signedInForTests } from "@/onboarding/gate";
import { resetParishChecks } from "@/screens/myParish";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { APP, landedOn, listen, openAt, press, quiet, said, settle, type } from "./support/app";

const mockClient: { now: ApiClient | null } = { now: null };
jest.mock("@/api/index", () => ({
  getApiClient: () => mockClient.now!,
  getAccountApi: () => ({
    agreement: async () => null,
    agreementCheck: async () => ({ doc: null, state: "unknown" }),
    savedAgreement: async () => null,
    me: async () => null,
  }),
  getSession: () => ({ signedIn: async () => false }),
  setOnSignedOut: () => undefined,
  accountErrorKey: () => "site:auth.error.generic",
}));
jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: async () => ({ status: "granted", canAskAgain: true }),
  getCurrentPositionAsync: async () => ({ coords: { latitude: 37.1, longitude: -88.6 } }),
  getLastKnownPositionAsync: async () => null,
}));

jest.setTimeout(60_000);

/**
 * The file's clock starts at one fixed hour, far from the website's day changing at 00:00 UTC, and
 * runs on from test to test (renderRouter keeps it): Explore takes a new day as a new day's
 * library, so a run that crossed midnight UTC (18:00 in Chicago) asked for it again, and "asks
 * nothing more" failed. The last part sets its own days.
 */
beforeAll(() => {
  jest.useFakeTimers({ now: new Date("2026-12-18T15:00:00Z") });
});

const SOON = "Too many requests. This page will try again by itself in a moment.";
const WAIT = "Too many requests. Please wait a moment and try again.";

const page = (number: number, count = 1) => ({ number, size: 30, total: 30 * count, count });
const prayer = (n: number) => ({
  id: `p${n}`,
  type: "prayer",
  slug: `prayer-${n}`,
  title: `Prayer ${n}`,
  url: "",
});
const parish = (n: number) => ({
  id: `pa${n}`,
  type: "parish",
  slug: `rosary-chapel-${n}`,
  title: `Rosary Chapel ${n}`,
  designationLabel: "Chapel",
  place: "Paducah, KY",
  country: "United States",
  url: "",
});
const LIBRARY_PAGES = 11;

/** What the website answers when it can: `at` without its query, and the query. */
function contents(at: string, q: URLSearchParams): unknown {
  const n = Number(q.get("page") ?? 1);
  switch (at) {
    case "/today":
      return {
        date: q.get("date"),
        calendar: { church: "roman", available: true, id: "roman-us", name: "Roman Calendar" },
        day: {
          date: q.get("date"),
          celebration: "A day of the Church",
          color: "green",
          season: "ordinary",
          seasonLabel: "Ordinary Time",
          lang: "en",
        },
        saints: [],
        prayerOfTheDay: null,
      };
    case "/sections/prayers/items":
      return {
        section: "prayers",
        items: [prayer(n)],
        page: { number: n, size: 100, total: LIBRARY_PAGES, count: LIBRARY_PAGES },
      };
    case "/sections/novenas/items":
      return {
        section: "novenas",
        items: [
          { id: `n${n}`, type: "novena", slug: `novena-${n}`, title: `Novena ${n}`, url: "" },
        ],
        page: page(n, 2),
      };
    case "/history/events":
      return {
        theme: "all",
        era: null,
        items: [
          {
            slug: "pentecost",
            type: "history-event",
            title: "Pentecost",
            year: 33,
            dateLabel: "c. 33",
            kindLabel: "Event",
            location: "Jerusalem",
            context: "The Holy Spirit descends on the Apostles.",
            links: [],
            url: "",
          },
        ],
        page: page(1),
      };
    case "/parishes":
      return { items: [parish(n)], page: page(n, 2) };
    case "/parishes/near":
      return { items: [parish(7)], widened: false, radiusKm: 40 };
    case "/search":
      return { q: q.get("q"), items: [{ ...prayer(n), tier: 1 }], page: page(n, 2) };
    case "/items/prayer/hail-mary":
      return {
        id: "cmabc12345",
        type: "prayer",
        slug: "hail-mary",
        title: "Hail Mary",
        url: "",
        body: {
          prayer: {
            slug: "hail-mary",
            title: "Hail Mary",
            url: "",
            shown: "en",
            variants: [
              { code: "en", label: "English", lang: "en", text: "Hail Mary, full of grace" },
            ],
          },
        },
        prayAlong: { kind: "prayer", slug: "hail-mary" },
        language: { requested: "en", shown: "en", machineTranslated: false },
      };
    case "/items/parish/st-mary":
      return {
        id: "cmpar12345",
        type: "parish",
        slug: "st-mary",
        title: "Saint Mary",
        url: "",
        body: { name: "Saint Mary", designation: "parish", addressLines: ["Roma"], website: null },
      };
    case "/pray-along":
      return {
        title: "Hail Mary",
        album: null,
        lang: "en",
        voice: "female",
        rate: 1,
        total: 1,
        ready: 1,
        missing: 0,
        items: [{ type: "clip", url: "https://etviafidei.com/clip/1?v=1", ready: true }],
      };
    case "/sources":
      return { items: [], page: 1, pages: 1 };
    case "/items/by-id/cmabc12345/sources":
      return { uses: [] };
    case "/hours/morning":
      return {
        hour: "morning",
        date: q.get("date"),
        parts: [{ heading: "Psalm 63", body: [{ kind: "p", text: "O God, you are my God" }] }],
      };
    default:
      return null;
  }
}

let asked: string[];
/** The addresses refused just now, and for how long (s). */
let busy: { at: RegExp; seconds: number } | null;
const tooMany = (at: RegExp, seconds = 30) => {
  busy = { at, seconds };
};
const reads = (at: string | RegExp) =>
  asked.filter((url) => (typeof at === "string" ? url.split("?")[0] === at : at.test(url)));

beforeEach(async () => {
  asked = [];
  busy = null;
  mockClient.now = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "en",
    cache: new MemoryCache(),
    random: () => 0,
    fetch: async (url) => {
      const path = url.replace("https://etviafidei.com/api/v1", "");
      asked.push(path);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (busy?.at.test(path)) {
        return new Response(JSON.stringify({ error: { code: "rate_limited" } }), {
          status: 429,
          headers: { ...headers, "Retry-After": String(busy.seconds) },
        });
      }
      const [at = "", query] = path.split("?");
      const body = contents(at, new URLSearchParams(query));
      return new Response(JSON.stringify(body ?? { error: { code: "not_found" } }), {
        status: body ? 200 : 404,
        headers,
      });
    },
  });
  listen();
  resetParishChecks();
  await act(async () => {
    useHours.setState({ available: true } as never);
    useSettings.setState({
      appearance: "light",
      locale: "en",
      church: "roman",
      myParish: null,
      parishNotice: null,
    });
    signedInForTests();
  });
});
afterEach(async () => {
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

/** The half minute is over, and what comes then is drawn. */
const later = async () => {
  await settle(36_000);
  await settle();
};
/** How often the page in front says it: the pages under it are there too. */
const told = (words: string) => said().filter((w) => w === words).length;
const tryAgain = () => screen.queryAllByRole("button", { name: "Try again" });

describe("a page that is refused says so, stays as it is, and comes by itself", () => {
  const MINE = { id: "cmpar12345", slug: "st-mary", title: "Saint Mary", url: "" };
  it.each<[string, string, RegExp, () => unknown, string | undefined]>([
    [
      "a list",
      "/explore/novenas",
      /^\/sections\/novenas/,
      () => screen.getByText("Novena 1"),
      "screen-title",
    ],
    [
      "the history",
      "/explore/history",
      /^\/history/,
      () => screen.getByTestId("event-pentecost"),
      "screen-title",
    ],
    [
      "the parish directory",
      "/parishes",
      /^\/parishes/,
      () => screen.getByText("Rosary Chapel 1"),
      "screen-title",
    ],
    [
      "a day of the Calendar",
      "/calendar",
      /^\/today/,
      () => screen.getByTestId("celebration"),
      // The reader may be at the week's days, or at another control of the Calendar.
      undefined,
    ],
    [
      "a prayer",
      "/prayers/hail-mary",
      /^\/items\/prayer/,
      () => screen.getByText(/full of grace/),
      "screen-title",
    ],
    [
      "the list of sources",
      "/(tabs)/(profile)/sources",
      /^\/sources/,
      () => screen.getByTestId("sources-list"),
      "screen-title",
    ],
    [
      "an item's sources",
      "/(tabs)/(explore)/sources/for/cmabc12345",
      /^\/items\/by-id/,
      () => screen.getByTestId("item-sources"),
      "screen-title",
    ],
    [
      "an Hour",
      "/hours/morning",
      /^\/hours/,
      () => screen.getByText("O God, you are my God"),
      "screen-title",
    ],
    [
      "My Parish",
      "/parish",
      /^\/items\/parish/,
      () => screen.getByTestId("parish-no-website"),
      "my-parish-title",
    ],
  ])("%s", async (what, url, at, here, heading) => {
    if (what === "My Parish") await act(async () => useSettings.setState({ myParish: MINE }));
    tooMany(at);
    await openAt(url);
    await settle();
    expect(told(SOON)).toBe(1);
    expect(screen.getByText(SOON)).toBeTruthy();
    expect(tryAgain().length).toBeGreaterThan(0);
    expect(here).toThrow();
    const before = reads(at).length;

    // Still too many: it goes on saying so, without saying it again.
    await later();
    expect(reads(at).length).toBeGreaterThan(before);
    expect(screen.getByText(SOON)).toBeTruthy();
    expect(told(SOON)).toBe(1);

    busy = null;
    quiet();
    await later();
    expect(here()).toBeTruthy();
    expect(screen.queryByText(SOON)).toBeNull();
    expect(landedOn()).toBe(heading);
    const after = asked.length;
    await settle(120_000);
    expect(asked).toHaveLength(after);
  });

  it("Try again asks at once, and puts the screen reader on the page's heading", async () => {
    tooMany(/^\/sections\/novenas/);
    await openAt("/explore/novenas");
    busy = null;
    quiet();
    await act(async () => screen.getByRole("button", { name: "Try again" }).props.onClick?.());
    await settle();
    expect(screen.getByText("Novena 1")).toBeTruthy();
    expect(landedOn()).toBe("screen-title");
  });

  it("when it will last, the reader is asked to wait, and the page does not come by itself", async () => {
    tooMany(/^\/sections\/novenas/, 600);
    await openAt("/explore/novenas");
    expect(screen.getByText(WAIT)).toBeTruthy();
    busy = null;
    await settle(900_000);
    expect(screen.getByText(WAIT)).toBeTruthy();
    expect(told(WAIT)).toBe(1);
  });

  it("in front of another page it comes too, and leaves the screen reader where it is", async () => {
    tooMany(/^\/sections\/novenas/);
    await openAt("/explore/novenas");
    await act(async () => router.push("/prayers/hail-mary"));
    await settle();
    busy = null;
    quiet();
    await later();
    expect(reads("/sections/novenas/items").length).toBe(2);
    expect(landedOn()).toBeUndefined();
    await act(async () => router.back());
    await settle();
    expect(screen.getByText("Novena 1")).toBeTruthy();
  });

  it.each(["error.busyNow", "prayAlong.busy"] as const)("%s is there in every language", (key) => {
    const words = SUPPORTED_LOCALES.map((l) => translate(l, key));
    expect(new Set(words).size).toBe(SUPPORTED_LOCALES.length);
  });
});

describe("a part of a page, and a search, which says itself what it found", () => {
  /** Refused, Try again (still refused), then here by itself: the screen reader stays where it is. */
  async function walk(at: RegExp, here: () => unknown) {
    expect(screen.getByText(SOON)).toBeTruthy();
    quiet();
    await act(async () => tryAgain().at(-1)!.props.onClick?.());
    await settle();
    expect(told(SOON)).toBe(1);
    expect(landedOn()).toBeUndefined();
    expect(here).toThrow();
    busy = null;
    quiet();
    await later();
    expect(here()).toBeTruthy();
    expect(screen.queryByText(SOON)).toBeNull();
    // Where the reader has it meanwhile: in the hero, in another section, in the field.
    expect(landedOn()).toBeUndefined();
    expect(reads(at).length).toBe(3);
  }

  it("Explore's day", async () => {
    tooMany(/^\/today/);
    await renderRouter(APP, { initialUrl: "/" });
    await settle();
    expect(told(SOON)).toBe(1);
    await walk(/^\/today/, () => screen.getByTestId("home-celebration"));
  });

  it("Search", async () => {
    tooMany(/^\/search/);
    await openAt("/search?q=rosary");
    await settle();
    await walk(/^\/search/, () => screen.getByText("Prayer 1"));
    expect(said()).toEqual(["60 results for “rosary”"]);
  });

  it("the search for one's parish", async () => {
    tooMany(/^\/parishes/);
    await openAt("/parish");
    await type("parish-search", "rosary");
    await settle();
    await walk(/^\/parishes/, () => screen.getByText("Rosary Chapel 1"));
    expect(said()).toEqual(["60 results for “rosary”"]);
  });

  it("another search meanwhile is asked at once, and the first is asked no more", async () => {
    tooMany(/^\/search\?.*q=rosary/);
    await openAt("/search?q=rosary");
    await settle();
    expect(screen.getByText(SOON)).toBeTruthy();
    await type("search-field", "novena");
    await settle();
    expect(screen.queryByText(SOON)).toBeNull();
    expect(screen.getByText("Prayer 1")).toBeTruthy();
    await later();
    expect(reads(/q=rosary/).length).toBe(1);
  });
});

describe("what is asked for by a press", () => {
  it.each<[string, string, RegExp, string, string]>([
    ["of a list", "/explore/novenas", /^\/sections\/novenas.*page=2/, "", "Novena 2"],
    ["of the directory", "/parishes", /^\/parishes.*page=2/, "", "Rosary Chapel 2"],
    ["of a search", "/search?q=rosary", /^\/search.*page=2/, "", "Prayer 2"],
    [
      "of the search for one's parish",
      "/parish",
      /^\/parishes.*page=2/,
      "rosary",
      "Rosary Chapel 2",
    ],
  ])("Show more %s says why nothing came, and brings it at the next press", async (...row) => {
    const [, url, at, typed, next] = row;
    tooMany(at);
    await openAt(url);
    if (typed) await type("parish-search", typed);
    await settle();
    quiet();
    const more = () => screen.getByRole("button", { name: "Show more" });
    await act(async () => more().props.onClick?.());
    await settle();
    expect(within(screen.getByTestId("more-failed")).getByText(WAIT)).toBeTruthy();
    expect(told(WAIT)).toBe(1);
    busy = null;
    await act(async () => more().props.onClick?.());
    await settle();
    expect(screen.getByText(next)).toBeTruthy();
    expect(screen.queryByTestId("more-failed")).toBeNull();
  });

  it("Download for offline", async () => {
    tooMany(/^\/items\/prayer\/hail-mary\/offline/, 600);
    await openAt("/prayers/hail-mary");
    quiet();
    await press("download");
    await settle();
    expect(said()).toEqual([WAIT]);
  });

  it.each([
    ["the directory", "/parishes", "use-my-location"],
    ["My Parish", "/parish", "near-me"],
  ])("the parishes near me, in %s", async (_where, url, button) => {
    tooMany(/^\/parishes\/near/);
    await openAt(url);
    await press(button);
    await settle();
    expect(screen.getByText(WAIT)).toBeTruthy();
    expect(told(WAIT)).toBe(1);
    busy = null;
    await act(async () => screen.getByRole("button", { name: "Try again" }).props.onClick?.());
    await settle();
    expect(screen.getByText("Rosary Chapel 7")).toBeTruthy();
  });
});

describe("Pray along, in a hall that prays together", () => {
  const status = () => screen.getByTestId("pray-along-status", { includeHiddenElements: true });
  const SOON_PRAYED = "Too many requests. The prayer will begin by itself in a moment.";
  beforeEach(async () => {
    await openAt("/prayers/hail-mary");
    tooMany(/^\/pray-along/);
    quiet();
  });
  afterEach(() => act(async () => getPlayer().stop()));

  it("the prayer begins by itself when its turn has come, and says what it waits for once", async () => {
    await press("pray-along-main");
    await settle();
    expect(said()).toEqual(["Preparing the audio for Hail Mary", SOON_PRAYED]);
    expect(status()).toHaveTextContent(SOON_PRAYED);
    expect(screen.getByTestId("pray-along-main")).toHaveProp(
      "accessibilityLabel",
      "Stop praying along: Hail Mary",
    );
    quiet();
    busy = null;
    await later();
    expect(said()).toEqual(["Praying along."]);
    expect(usePlayer.getState()).toMatchObject({ state: "playing", busy: false });
    expect(reads("/pray-along")).toHaveLength(2);
  });

  it("prayed here before, it begins at once, from this phone's copy of what is in it", async () => {
    busy = null;
    await press("pray-along-main");
    await settle();
    await act(async () => getPlayer().stop());
    await settle();
    tooMany(/^\/pray-along/);
    quiet();
    await press("pray-along-main");
    await settle();
    expect(said()).toEqual(["Preparing the audio for Hail Mary", "Praying along."]);
  });

  it("when it will last, the reader is asked to wait", async () => {
    tooMany(/^\/pray-along/, 600);
    await press("pray-along-main");
    await settle();
    expect(status()).toHaveTextContent(WAIT);
    expect(told(WAIT)).toBe(1);
    busy = null;
    await press("pray-along-main");
    await settle();
    expect(status()).toHaveTextContent("Praying along.");
  });
});

describe("a reader who has the page before them", () => {
  it("is told nothing when it is refused for a moment, and the new one comes by itself", async () => {
    await openAt("/explore/novenas");
    await act(async () => router.back());
    tooMany(/^\/sections\/novenas/);
    quiet();
    await act(async () => router.push("/explore/novenas"));
    await settle();
    expect(screen.getByText("Novena 1")).toBeTruthy();
    expect(screen.queryByText(SOON)).toBeNull();
    busy = null;
    const before = reads("/sections/novenas/items").length;
    await later();
    expect(reads("/sections/novenas/items").length).toBe(before + 1);
    expect(said()).toEqual([]);
  });
});

/** What pulling down the page that holds `testID` runs. */
function pulledDown(testID: string): () => void {
  let part = screen.getByTestId(testID).parent;
  while (part && !part.props.refreshControl) part = part.parent;
  return (part!.props.refreshControl as { props: { onRefresh: () => void } }).props.onRefresh;
}

describe("what the opening of Explore asks for", () => {
  const library = () => reads("/sections/prayers/items").length;
  const openExplore = async () => {
    const app = await renderRouter(APP, { initialUrl: "/" });
    await settle();
    return app;
  };

  it("the prayer library once for each of the website's days, and again when it is refreshed", async () => {
    jest.setSystemTime(new Date("2026-12-12T15:00:00Z"));
    const first = await openExplore();
    expect(library()).toBe(LIBRARY_PAGES);
    const featured = () =>
      screen.getAllByTestId(/^home-featured-prayer-/).map((n) => n.props.testID as string);
    const six = featured();
    expect(six).toHaveLength(6);
    await first.unmount();

    // The same day, opened again: from this phone, the same six.
    jest.setSystemTime(new Date("2026-12-12T23:30:00Z"));
    asked = [];
    const second = await openExplore();
    expect(library()).toBe(0);
    expect(asked.length).toBeLessThanOrEqual(3);
    expect(featured()).toEqual(six);
    await second.unmount();

    // The next day of the website: asked once, and six others.
    jest.setSystemTime(new Date("2026-12-13T00:30:00Z"));
    asked = [];
    await openExplore();
    expect(library()).toBe(LIBRARY_PAGES);
    expect(featured()).not.toEqual(six);

    asked = [];
    await act(async () => pulledDown("home-page")());
    await settle();
    expect(library()).toBe(LIBRARY_PAGES);
  });

  it("refused in the middle of the library, it goes on with the pages that are missing", async () => {
    tooMany(/^\/sections\/prayers\/items.*page=(7|9)\b/);
    await openExplore();
    expect(library()).toBe(LIBRARY_PAGES);
    // Meanwhile the website's own three, as without a connection.
    expect(screen.queryAllByTestId(/^home-featured-prayer-/)).toHaveLength(0);
    busy = null;
    asked = [];
    await later();
    expect(reads(/^\/sections\/prayers\/items/).map((u) => /page=(\d+)/.exec(u)![1])).toEqual([
      "7",
      "9",
    ]);
    expect(screen.getAllByTestId(/^home-featured-prayer-/)).toHaveLength(6);
  });
});
