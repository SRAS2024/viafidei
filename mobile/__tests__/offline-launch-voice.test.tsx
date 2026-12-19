/**
 * 1.5 review (launch-offline-copy-not-told-to-screen-reader): the app opened while the phone has
 * no internet (airplane mode, a church without signal). The line under the bar says "You're
 * offline. Showing saved copies.", and the page's own saved-copy notice gives way to it; but the
 * screen reader is put on the heading, after the line, and 1.5 never said it. Now VoiceOver and
 * TalkBack hear it exactly once, after the name of the page that is in front by then, and never
 * over a prayer; coming back is said once too. A page that says for itself that the phone is
 * offline (nothing of it saved: heard-whole.test.tsx) is the telling, as in use. The whole app,
 * on iOS and Android.
 *
 * Polish lane data (held-line-over-unsaved-page): the line that waited over a prayer, opened
 * offline or gone offline in use, is not said on the page that comes next when nothing of it is
 * saved: "Showing saved copies" would contradict "this hasn't been saved on this device yet",
 * which is the telling there. 1.5 said both.
 */
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { OFFLINE_AFTER_MS } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { usePlayer } from "@/audio";
import { useSettings } from "@/store/settings";
import { heardAll, listen, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
/** What the app asks with (its query). */
type MockOpts = { query?: Record<string, string | number | null | undefined> };
/**
 * The website cannot be reached; this phone has saved copies of today (Explore), of the prayer
 * library's list, of a saint and of a prayer.
 */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  const language = { requested: "en", shown: "en", machineTranslated: false, pending: 0 };
  const COPIES: Record<string, object> = {
    "/items/saint/saint-joseph": {
      ...{ id: "s1", type: "saint", slug: "saint-joseph", title: "Saint Joseph" },
      ...{ subtitle: "Spouse of Mary", url: "https://etviafidei.com/saints/saint-joseph" },
      ...{ body: { lede: "Guardian of the Redeemer." }, related: [], language },
    },
    "/items/prayer/our-father": {
      ...{ id: "p1", type: "prayer", slug: "our-father", title: "Our Father" },
      ...{ subtitle: null, url: "https://etviafidei.com/prayers/our-father" },
      ...{ body: { text: "Our Father, who art in heaven." }, related: [], language },
    },
  };
  const today = ({ query = {} }: MockOpts) => ({
    date: query.date,
    calendar: { church: query.church, available: true, id: null, name: null },
    ...{ day: null, readings: null, saints: [], prayerOfTheDay: null },
  });
  const LIBRARY = { items: [], page: { number: 1, size: 0, total: 0, count: 1 } };
  const copyOf = (path: string, opts: MockOpts = {}) =>
    path === "/today"
      ? today(opts)
      : path === "/sections/prayers/items"
        ? LIBRARY
        : (COPIES[path] ?? null);
  return {
    getApiClient: () => ({
      cached: async (path: string, opts?: MockOpts) => copyOf(path, opts),
      get: async (path: string, opts?: MockOpts) => {
        const copy = copyOf(path, opts);
        if (copy) {
          return { data: copy, source: "cache", stale: true, why: new ApiError("offline", 0) };
        }
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
      keep: async () => undefined,
      copies: async () => [],
      cacheKey: (p: string) => p,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const LINE = "You're offline. Showing saved copies.";
const BACK = "You're back online.";
const NOTHING_SAVED = "You're offline, and this hasn't been saved on this device yet.";
const was = Platform.OS;

describe.each(["ios", "android"] as const)("opened offline, on %s", (os) => {
  beforeEach(async () => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.useFakeTimers();
    listen();
    // Android's own call says the same words.
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) =>
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
      );
    await act(async () => {
      useSettings.setState({ locale: "en", onboarded: true, myParish: null } as never);
      signedInForTests();
    });
  });
  afterEach(async () => {
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  const times = (words: string) => said().filter((s) => s === words).length;
  const lines = () => screen.queryAllByTestId("offline-line");
  /** Where in what was heard the first page was named, and where `words` were said. */
  const firstFocus = () => heardAll().findIndex((h) => h.startsWith("focus:"));
  const whereSaid = (words: string) => heardAll().indexOf(`said:${words}`);

  async function launch(url: string) {
    await internet(false);
    await renderRouter(routesOn(os), { initialUrl: url });
    await settle(OFFLINE_AFTER_MS + 3000);
  }

  it("Explore with today's saved copy: said once, after its name; not again; back once", async () => {
    await launch("/");
    expect(lines()).toHaveLength(1);
    expect(times(LINE)).toBe(1);
    expect(firstFocus()).toBeGreaterThanOrEqual(0);
    expect(whereSaid(LINE)).toBeGreaterThan(firstFocus());
    // A saved copy's page: the line is there, and is not said again.
    await act(async () => router.navigate("/saints/saint-joseph"));
    await settle(3000);
    expect(screen.getByText("Saint Joseph")).toBeTruthy();
    expect(lines()).toHaveLength(1);
    expect(times(LINE)).toBe(1);
    // Back online: said once.
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 1000);
    expect(lines()).toHaveLength(0);
    expect(times(BACK)).toBe(1);
    expect(times(LINE)).toBe(1);
  });

  it("opened on a saved copy's page itself (a link): said once, after its name", async () => {
    await launch("/saints/saint-joseph");
    expect(screen.getByText("Saint Joseph")).toBeTruthy();
    expect(times(LINE)).toBe(1);
    expect(whereSaid(LINE)).toBeGreaterThan(firstFocus());
    expect(firstFocus()).toBeGreaterThanOrEqual(0);
  });

  it("opened on a prayer (a reminder): nothing over it; said once the prayer is left", async () => {
    await launch("/prayers/our-father");
    expect(screen.getByText("Our Father")).toBeTruthy();
    expect(lines()).toHaveLength(1);
    expect(said()).toEqual([]);
    await act(async () => router.navigate("/favorites"));
    await settle(3000);
    expect(times(LINE)).toBe(1);
    expect(whereSaid(LINE)).toBeGreaterThan(heardAll().lastIndexOf("focus:screen-title"));
  });

  it("while Pray along prays, it waits too", async () => {
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    await launch("/");
    expect(times(LINE)).toBe(0);
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await settle(2000);
    expect(times(LINE)).toBe(1);
  });

  it("back online before it was said: nothing is said at all", async () => {
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    await launch("/");
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 1000);
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await settle(2000);
    expect([times(LINE), times(BACK)]).toEqual([0, 0]);
  });
});

describe.each(["ios", "android"] as const)("the line waited over a prayer, on %s", (os) => {
  beforeEach(async () => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.useFakeTimers();
    listen();
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) =>
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
      );
    await act(async () => {
      useSettings.setState({ locale: "en", onboarded: true, myParish: null } as never);
      signedInForTests();
    });
  });
  afterEach(async () => {
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  /** Whatever was said that holds `words` (TalkBack may hear two in one). */
  const holding = (words: string) => said().filter((s) => s.includes(words)).length;

  it("gone offline in use: the next page has nothing saved, and says only its own words", async () => {
    await internet(true);
    await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle(3000);
    await act(async () => router.navigate("/prayers/our-father"));
    await settle(3000);
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 3000);
    expect(said()).toEqual([]);
    await act(async () => router.navigate("/saints/no-copy-here"));
    await settle(4000);
    expect(said()).toEqual([NOTHING_SAVED]);
    // The page's words were the telling: not said again on a saved copy's page, nor when back.
    await act(async () => router.navigate("/saints/saint-joseph"));
    await settle(3000);
    expect(screen.getByText("Saint Joseph")).toBeTruthy();
    expect(holding(LINE)).toBe(0);
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 1000);
    expect(said()).toEqual([NOTHING_SAVED]);
  });

  it("opened offline on the prayer: the same", async () => {
    await internet(false);
    await renderRouter(routesOn(os), { initialUrl: "/prayers/our-father" });
    await settle(OFFLINE_AFTER_MS + 3000);
    expect(said()).toEqual([]);
    await act(async () => router.navigate("/saints/no-copy-here"));
    await settle(4000);
    expect(said()).toEqual([NOTHING_SAVED]);
  });

  it("a saved copy's page next: the line is said there, once", async () => {
    await internet(true);
    await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle(3000);
    await act(async () => router.navigate("/prayers/our-father"));
    await settle(3000);
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 3000);
    await act(async () => router.navigate("/saints/saint-joseph"));
    await settle(4000);
    expect(said()).toEqual([LINE]);
    // On a page with nothing saved after that, its own words are said as it opens.
    await act(async () => router.navigate("/saints/no-copy-here"));
    await settle(4000);
    expect(holding(LINE)).toBe(1);
    expect(holding(NOTHING_SAVED)).toBe(1);
  });
});
