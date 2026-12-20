/**
 * 1.5, offline A+ (lane app-data): while the phone is offline, one line under the bar of every
 * page says "You're offline. Showing saved copies." It is one plain text to the screen reader,
 * stands still, and grows with the text up to 200 %. Going offline while the app is used is said
 * once for the whole app, politely, never over a prayer; coming back is said once too. A moment
 * without a network (under two seconds) says nothing. What a page says of a saved copy is not
 * said a second time under the line. The words are in all twelve languages.
 *
 * Polish lane data, round 3: where no saved copies are shown (Log in, Create account), the line
 * drawn says the sign-in pages' own sentence instead. Round 4: the page says which (Screen's
 * `offline`), not the sign-in: signed out, the Terms & Conditions show this device's copy, and the
 * line said "Connect to the internet and try again" over it.
 */
import { render, renderHook, screen as drawn } from "@testing-library/react-native";
import { router } from "expo-router";
import { act, renderRouter, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo, Dimensions, Platform } from "react-native";

import type { Problem } from "@/api/errors";
import { usePlayer } from "@/audio";
import { useCopyShown } from "@/components/LoadProblem";
import { SUPPORTED_LOCALES, translate } from "@/i18n";
import {
  heardNetwork,
  OFFLINE_AFTER_MS,
  reachable,
  resetConnection,
  unmetered,
  useConnection,
} from "@/offline/network";
import { OfflineLine, prayedOn } from "@/offline/OfflineLine";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { landedOn, listen, press, quiet, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
/** What the app asks with (its query). */
type MockOpts = { query?: Record<string, string | number | null | undefined> };
/**
 * Whether this phone has saved copies of today (Explore), of the prayer library's list and of the
 * Our Father. Polish lane data: the line is not said over a page that has nothing saved, which
 * says so for itself ("this hasn't been saved on this device yet"); where it is said, it is said
 * on pages that show saved copies.
 */
let mockSaved = false;
/** Whether it has the Our Father saved, whatever else it has (round 4, round 3). */
let mockPrayerSaved = false;
/**
 * The website: nothing comes (the pages say so for themselves; the line is the phone's), but
 * what this phone has saved (`mockSaved`, `mockPrayerSaved`).
 */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  const LIBRARY = { items: [], page: { number: 1, size: 0, total: 0, count: 1 } };
  const language = { requested: "en", shown: "en", machineTranslated: false, pending: 0 };
  const text = "Our Father, who art in heaven.";
  const variants = [{ code: "en", label: "English", lang: "en", status: "received", text }];
  // Round 4, round 3: a prayer's page that shows its prayer, as "never over a prayer" means.
  const OUR_FATHER = {
    ...{ id: "p1", type: "prayer", slug: "our-father", title: "Our Father" },
    ...{ subtitle: null, url: "https://etviafidei.com/prayers/our-father", related: [], language },
    body: { prayer: { slug: "our-father", title: "Our Father", url: "", shown: "en", variants } },
  };
  const copyOf = (path: string, { query = {} }: MockOpts = {}) => {
    if (path === "/items/prayer/our-father" && (mockSaved || mockPrayerSaved)) return OUR_FATHER;
    if (!mockSaved) return null;
    if (path === "/sections/prayers/items") return LIBRARY;
    if (path !== "/today") return null;
    return {
      date: query.date,
      calendar: { church: query.church, available: true, id: null, name: null },
      ...{ day: null, readings: null, saints: [], prayerOfTheDay: null },
    };
  };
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

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const LINE = "You're offline. Showing saved copies.";
const BACK = "You're back online.";
const CHANGE =
  "You're offline. This change needs the internet, so nothing was changed. Connect to the internet and try again.";

beforeEach(() => {
  resetConnection();
  mockSaved = false;
  mockPrayerSaved = false;
});

describe("what the app takes from the network", () => {
  it("unknown counts as there; Wi-Fi and a cable cost nothing, a phone network does", () => {
    expect(reachable({ isConnected: true, isInternetReachable: null })).toBe(true);
    expect(reachable({ isConnected: false, isInternetReachable: null })).toBe(false);
    expect(reachable({ isConnected: true, isInternetReachable: false })).toBe(false);
    expect(unmetered({ type: "WIFI", isConnected: true, isInternetReachable: true })).toBe(true);
    expect(unmetered({ type: "ETHERNET", isConnected: true })).toBe(true);
    expect(unmetered({ type: "CELLULAR", isConnected: true, isInternetReachable: true })).toBe(
      false,
    );
    expect(unmetered({ type: "WIFI", isConnected: true, isInternetReachable: false })).toBe(false);
    expect(unmetered({ isConnected: true })).toBe(false);
  });

  describe("a change has to last two seconds", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    const state = () => useConnection.getState();

    it("a moment without the network is nothing; two seconds of it is offline, and back", () => {
      heardNetwork(true);
      heardNetwork(false);
      jest.advanceTimersByTime(OFFLINE_AFTER_MS - 1);
      expect(state().offline).toBe(false);
      heardNetwork(true);
      jest.advanceTimersByTime(60_000);
      expect(state()).toEqual({ offline: false, sinceLaunch: false });
      heardNetwork(false);
      jest.advanceTimersByTime(OFFLINE_AFTER_MS);
      // Lost while the app was used.
      expect(state()).toEqual({ offline: true, sinceLaunch: false });
      heardNetwork(true);
      jest.advanceTimersByTime(OFFLINE_AFTER_MS - 1);
      expect(state().offline).toBe(true);
      jest.advanceTimersByTime(1);
      expect(state()).toEqual({ offline: false, sinceLaunch: false });
    });

    it("offline since the app opened is told apart from offline in use", () => {
      heardNetwork(false);
      jest.advanceTimersByTime(OFFLINE_AFTER_MS);
      expect(state()).toEqual({ offline: true, sinceLaunch: true });
      heardNetwork(true);
      jest.advanceTimersByTime(OFFLINE_AFTER_MS);
      expect(state()).toEqual({ offline: false, sinceLaunch: false });
      heardNetwork(false);
      jest.advanceTimersByTime(OFFLINE_AFTER_MS);
      expect(state()).toEqual({ offline: true, sinceLaunch: false });
    });
  });
});

describe("the line", () => {
  beforeEach(() => {
    useSettings.setState({ locale: "en" });
    // Inside the app, where saved copies are shown.
    signedInForTests();
  });
  afterEach(async () => {
    const window = { width: 390, height: 844, scale: 3, fontScale: 1 };
    await act(async () => Dimensions.set({ window, screen: window }));
    useAccount.setState({ user: null });
  });

  const cloud = () => drawn.getByTestId("offline-line-cloud", { includeHiddenElements: true });

  it("is not there online; offline it is one plain text, its cloud hidden from the reader", async () => {
    await render(<OfflineLine />);
    expect(drawn.queryByTestId("offline-line")).toBeNull();
    await act(async () => useConnection.setState({ offline: true }));
    const line = drawn.getByTestId("offline-line");
    expect(line.props).toMatchObject({
      accessible: true,
      accessibilityRole: "text",
      accessibilityLabel: LINE,
    });
    // Never a button, never a live region: it is read where it stands, and said once (below).
    expect(line.props.accessibilityLiveRegion).toBeUndefined();
    expect(line.props.onPress).toBeUndefined();
    expect(drawn.getByText(LINE)).toBeTruthy();
    expect(cloud().props).toMatchObject({
      accessible: false,
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
    });
    await act(async () => useConnection.setState({ offline: false }));
    expect(drawn.queryByTestId("offline-line")).toBeNull();
  });

  it("grows with the text, its cloud up to twice its size (200 %)", async () => {
    useConnection.setState({ offline: true });
    const sizes: number[] = [];
    for (const fontScale of [1, 1.5, 2, 3]) {
      const window = { width: 390, height: 844, scale: 3, fontScale };
      Dimensions.set({ window, screen: window });
      const { unmount } = await render(<OfflineLine />);
      sizes.push(cloud().props.width as number);
      await unmount();
    }
    expect(sizes).toEqual([18, 27, 36, 36]);
  });

  it("in every language", async () => {
    useConnection.setState({ offline: true });
    for (const locale of SUPPORTED_LOCALES) {
      useSettings.setState({ locale });
      const { unmount } = await render(<OfflineLine />);
      expect(drawn.getByTestId("offline-line").props.accessibilityLabel).toBe(
        translate(locale, "offline.line"),
      );
      await unmount();
    }
  });

  it("on a page that shows no saved copy: what holds there instead, in every language, signed in or out (round 4)", async () => {
    useConnection.setState({ offline: true });
    for (const user of [null, { id: "u1" }]) {
      await act(async () => useAccount.setState({ user: user as never }));
      for (const locale of SUPPORTED_LOCALES) {
        useSettings.setState({ locale });
        const { unmount } = await render(<OfflineLine words="connect" />);
        const line = drawn.getByTestId("offline-line");
        expect(line.props).toMatchObject({
          accessible: true,
          accessibilityRole: "text",
          accessibilityLabel: translate(locale, "account.offline"),
        });
        expect(translate(locale, "account.offline")).not.toBe(translate(locale, "offline.line"));
        await unmount();
      }
    }
  });

  it("signed out, a page that shows saved copies says so: the sign-in does not pick the words (round 4)", async () => {
    useConnection.setState({ offline: true });
    await act(async () => useAccount.setState({ user: null }));
    for (const words of [undefined, "saved"] as const) {
      const { unmount } = await render(<OfflineLine words={words} />);
      expect(drawn.getByTestId("offline-line").props.accessibilityLabel).toBe(LINE);
      // Signed in meanwhile: the same page, the same words.
      await act(async () => signedInForTests());
      expect(drawn.getByTestId("offline-line").props.accessibilityLabel).toBe(LINE);
      await act(async () => useAccount.setState({ user: null }));
      await unmount();
    }
  });
});

describe("the words, in all twelve languages", () => {
  const KEYS = ["offline.line", "offline.backOnline", "offline.changesNeedInternet"] as const;

  it("in English", () => {
    expect(KEYS.map(en)).toEqual([LINE, BACK, CHANGE]);
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))("%s has its own", (locale) => {
    for (const key of KEYS) {
      const words = translate(locale, key);
      expect(words.trim()).not.toBe("");
      expect(words).not.toBe(key);
      expect(words).not.toBe(en(key));
    }
    // Three different sentences.
    expect(new Set(KEYS.map((k) => translate(locale, k))).size).toBe(3);
  });
});

describe("a page's own saved-copy notice", () => {
  it("is not said a second time under the line; what the line does not say still is", async () => {
    const { result, rerender } = await renderHook(
      ({ copy }: { copy: Problem | null }) => useCopyShown(copy),
      { initialProps: { copy: "offline" } },
    );
    expect(result.current).toBe(true);
    await act(async () => useConnection.setState({ offline: true }));
    expect(result.current).toBe(false);
    await rerender({ copy: "server" });
    expect(result.current).toBe(true);
    await rerender({ copy: null });
    expect(result.current).toBe(false);
  });
});

describe("prayedOn", () => {
  it("is a prayer's page or an Hour, not a list", () => {
    const at = (...s: string[]) => prayedOn(["(tabs)", "(explore)", ...s]);
    expect(at("prayers", "[slug]")).toBe(true);
    expect(at("novenas", "[slug]")).toBe(true);
    expect(at("devotions", "[slug]")).toBe(true);
    expect(at("guides", "[slug]")).toBe(true);
    expect(at("hours", "[hour]")).toBe(true);
    expect(at("explore")).toBe(false);
    expect(at("explore", "[section]")).toBe(false);
    expect(at("saints", "[slug]")).toBe(false);
    expect(prayedOn([])).toBe(false);
  });
});

const was = Platform.OS;

describe.each(["ios", "android"] as const)("the whole app on %s", (os) => {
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
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  const offline = async () => {
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 500);
  };
  const backOnline = async () => {
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 500);
  };
  /**
   * The lines drawn on the page in front (not on a tab or a page out of reach). Round 7 (iOS final
   * F7): none where a part of the page draws its own offline sentence (until then the line was drawn
   * there too, hidden from the screen reader).
   */
  const outOfReach = (el: { parent: unknown; props?: Record<string, unknown> }): boolean => {
    for (let p = el.parent as typeof el | null; p; p = p.parent as typeof el | null) {
      const props = p.props ?? {};
      if (props.accessibilityElementsHidden === true) return true;
      if (props.importantForAccessibility === "no-hide-descendants") return true;
      if (props["aria-hidden"] === true) return true;
    }
    return false;
  };
  const lines = () =>
    screen
      .queryAllByTestId("offline-line", { includeHiddenElements: true })
      .filter((l) => !outOfReach(l as never));
  const times = (words: string) => said().filter((s) => s === words).length;

  async function open(url = "/") {
    const app = await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle();
    if (url !== "/") {
      await act(async () => router.navigate(url as never));
      await settle();
    }
    quiet();
    return app;
  }

  it("offline in use: the line under the bar, said once for the whole app, and back once", async () => {
    mockSaved = true;
    await open();
    expect(lines()).toHaveLength(0);
    await offline();
    expect(lines()).toHaveLength(1);
    expect(lines()[0]!.props.accessibilityLabel).toBe(LINE);
    expect(said()).toEqual([LINE]);
    // Another page shows the line as well, and does not say it again.
    await act(async () => router.navigate("/favorites"));
    await settle(3000);
    expect(lines()).toHaveLength(1);
    expect(times(LINE)).toBe(1);
    await backOnline();
    expect(lines()).toHaveLength(0);
    expect(times(BACK)).toBe(1);
    expect(times(LINE)).toBe(1);
  });

  /**
   * Round 5: the page for an address the app does not have shows no saved copy, so its line says
   * what holds there, signed in too; nothing more is said (the app's line was said once, in the
   * tabs), and back in the tabs the line is the app's own.
   */
  it("an address the app does not have: its line says what holds there; back in the tabs, the app's own (round 5)", async () => {
    mockSaved = true;
    await open();
    await offline();
    expect(said()).toEqual([LINE]);
    await act(async () => router.navigate("/nowhere-at-all" as never));
    await settle(3000);
    expect(screen.getByText(en("notFound.body"))).toBeTruthy();
    // The line of the page in front (the tabs under it keep their own).
    expect(lines().at(-1)!.props.accessibilityLabel).toBe(en("account.offline"));
    expect(said()).toEqual([LINE]);
    await act(async () => router.back());
    await settle(3000);
    expect(screen.queryByText(en("notFound.body"))).toBeNull();
    expect(lines().at(-1)!.props.accessibilityLabel).toBe(LINE);
    expect(said()).toEqual([LINE]);
  });

  it("a moment without the network says nothing and shows nothing", async () => {
    await open();
    await internet(false);
    await settle(OFFLINE_AFTER_MS - 500);
    await internet(true);
    await settle(10_000);
    expect(lines()).toHaveLength(0);
    expect([times(LINE), times(BACK)]).toEqual([0, 0]);
  });

  /**
   * Round 4: online, the page's own words said that Via Fidei was not answering (no answer came),
   * never that the phone was offline. Going offline then is said once, by the line; the page's
   * words now say so where they stand, and are not said again. Round 2 (verifier, new problem 1):
   * the line is said in the page's own offline words, never "Showing saved copies" over a page
   * that shows nothing saved (polish lane data, held-line-over-unsaved-page).
   */
  it("offline in use on a page with nothing saved: online, Via Fidei is not answering; offline, the line says the page's own words once (round 4)", async () => {
    await open();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      new RegExp(`^${en("noAnswer.nothingSaved")}`),
    );
    await offline();
    // Round 5 (verify r4-offline r3, nit 3), round 7 (iOS final F7): the notice draws and reads
    // this sentence, with Try again; no line draws it a second time above it.
    expect(lines()).toHaveLength(0);
    expect(said()).toEqual([en("offline.nothingSaved")]);
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      new RegExp(`^${en("offline.nothingSaved")}`),
    );
    await backOnline();
    expect([times(LINE), times(en("offline.nothingSaved")), times(BACK)]).toEqual([0, 1, 1]);
  });

  // Round 4, round 2: the same page, the line held over Pray along and said when the prayer ends.
  it("offline in use on a page with nothing saved, held over Pray along: said in the page's own words as the prayer ends, never 'Showing saved copies' (round 4)", async () => {
    await open();
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    await offline();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      new RegExp(`^${en("offline.nothingSaved")}`),
    );
    // Never over a prayer.
    expect(said()).toEqual([]);
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await settle(4000);
    expect(said()).toEqual([en("offline.nothingSaved")]);
    expect(times(LINE)).toBe(0);
  });

  it("offline in use on a page with nothing saved: its own words told it; the line is not said", async () => {
    await open();
    await internet(false);
    // Asked again before the line comes: the page's own words say that the phone is offline.
    await press("load-retry");
    await settle(OFFLINE_AFTER_MS + 500);
    // Round 7 (iOS final F7): the notice draws the sentence; no line over it.
    expect(lines()).toHaveLength(0);
    expect(said()).toEqual([en("offline.nothingSaved")]);
    await backOnline();
    expect([times(LINE), times(BACK)]).toEqual([0, 0]);
  });

  it("never over a prayer: the line shows, and it is said once the prayer is left", async () => {
    mockSaved = true;
    await open("/prayers/our-father");
    // The prayer is shown (this phone's copy).
    expect(screen.getByTestId("prayer-text")).toBeTruthy();
    await offline();
    expect(lines()).toHaveLength(1);
    expect(said()).toEqual([]);
    await act(async () => router.back());
    await settle(3000);
    expect(times(LINE)).toBe(1);
    await backOnline();
    expect(times(BACK)).toBe(1);
  });

  // Round 4, round 3: a page with nothing saved under it (Explore) does not end the wait.
  it("never over a prayer, with a page that shows nothing saved under it: said once the prayer is left, in that page's words (round 4, round 3)", async () => {
    mockPrayerSaved = true;
    await open("/prayers/our-father");
    expect(screen.getByTestId("prayer-text")).toBeTruthy();
    await offline();
    expect(said()).toEqual([]);
    await act(async () => router.back());
    await settle(3000);
    expect(said()).toEqual([en("offline.nothingSaved")]);
  });

  it("over by the time the prayer is left: nothing is said at all", async () => {
    mockSaved = true;
    await open("/prayers/our-father");
    expect(screen.getByTestId("prayer-text")).toBeTruthy();
    await offline();
    await backOnline();
    expect(lines()).toHaveLength(0);
    await act(async () => router.back());
    await settle(3000);
    expect([times(LINE), times(BACK)]).toEqual([0, 0]);
  });

  /**
   * The line under the bar of the page whose screen is `testID` (in front or under another); null
   * where none is drawn (round 7, iOS final F7: a page whose notice draws its own offline sentence).
   */
  const lineOf = (testID: string) => {
    const hidden = { includeHiddenElements: true };
    const page = screen.getByTestId(testID, hidden);
    const line = within(page).queryByTestId("offline-line", hidden);
    return line ? (line.props.accessibilityLabel as string) : null;
  };
  const NOTHING = en("offline.nothingSaved");

  /**
   * Round 4, round 3 (verifier, nit): a prayer's page that shows no prayer, for nothing of it is
   * saved, has no prayer to wait for. Going offline there, the line is said on it, once, in the
   * page's own words (the page said until then that Via Fidei was not answering). Until now it was
   * held there as over a prayer, and said only once the page was left. Its return is said too.
   */
  it("a prayer's page that shows no prayer (nothing saved): the line is said there, in the page's words, once (round 4, round 3)", async () => {
    mockSaved = true;
    await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle();
    quiet();
    await act(async () => router.navigate("/prayers/zz-never-saved" as never));
    await settle(3000);
    expect(said()).toEqual([en("noAnswer.nothingSaved")]);
    quiet();
    await offline();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(new RegExp(`^${NOTHING}`));
    expect(said()).toEqual([NOTHING]);
    expect(lineOf("screen-item-prayers")).toBeNull();
    // Nothing more on the way back, nor on another page.
    await act(async () => router.back());
    await settle(3000);
    expect(said()).toEqual([NOTHING]);
    expect(lineOf("screen-explore")).toBe(LINE);
    await backOnline();
    expect([times(LINE), times(NOTHING), times(BACK)]).toEqual([0, 1, 1]);
  });

  // The same page while Pray along prays (another prayer): held until it ends, then said there.
  it("a prayer's page that shows no prayer, while Pray along prays: said there in its words as the prayer ends (round 4, round 3)", async () => {
    mockSaved = true;
    await open("/prayers/zz-never-saved");
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    await offline();
    expect(said()).toEqual([]);
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await settle(4000);
    expect(said()).toEqual([NOTHING]);
    expect(lineOf("screen-item-prayers")).toBeNull();
  });

  /**
   * Round 4, round 3 (verifier, new problem): the line drawn under the bar of a page that shows
   * nothing saved said "Showing saved copies" while the page's notice, and the line said, said
   * that nothing is saved. It said the page's own words then, as the line said there; a page that
   * shows saved copies keeps "Showing saved copies". Round 7 (iOS final F7): the page's notice
   * draws that sentence, so no line is drawn over it (the sentence is drawn once).
   */
  it.each([
    ["a saint's page never opened", "/saints/zz-never-saved", "screen-item-saints"],
    ["a list never opened", "/explore/saints", "screen-section-saints"],
  ])(
    "%s, offline: the page's own words, drawn once by its notice and said once; no line over them (round 4, round 3; round 7)",
    async (_what, url, page) => {
      mockSaved = true;
      await open(url);
      await offline();
      expect(screen.getByTestId("load-problem")).toHaveTextContent(new RegExp(`^${NOTHING}`));
      expect(said()).toEqual([NOTHING]);
      expect(lineOf(page)).toBeNull();
      // Explore, under it, shows its saved day: its own line.
      expect(lineOf("screen-explore")).toBe(LINE);
      await act(async () => router.back());
      await settle(3000);
      expect(lineOf("screen-explore")).toBe(LINE);
      expect(said()).toEqual([NOTHING]);
      await backOnline();
      expect(lines()).toHaveLength(0);
      expect(said()).toEqual([NOTHING, BACK]);
    },
  );

  /**
   * Round 4, round 3 (verifier, nit): a page's own words are said only with that page in front. The
   * line held over a prayer on a page with nothing saved, and said on another page that shows
   * saved copies, is that page's line; and a page with nothing saved under another page of its
   * tab gives its words to nothing above it.
   */
  it("held over a prayer on a page with nothing saved, said on Saved: Saved's line, never the other page's words (round 4, round 3)", async () => {
    await open();
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    await offline();
    await act(async () => router.navigate("/favorites"));
    await settle(3000);
    expect(said()).toEqual([]);
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await settle(4000);
    expect(said()).toEqual([LINE]);
    expect(lineOf("screen-favorites")).toBe(LINE);
  });

  it("a page pushed over a list with nothing saved (Downloads): the line said and drawn there is its own (round 4, round 3)", async () => {
    await open("/explore/prayers");
    await act(async () => router.push("/downloads"));
    await settle(3000);
    quiet();
    await offline();
    expect(said()).toEqual([LINE]);
    expect(lineOf("screen-downloads")).toBe(LINE);
    // The list under it keeps its own words: its notice draws them, with no line over it (round 7).
    expect(lineOf("screen-section-prayers")).toBeNull();
  });

  it("opened offline: the line shows, and the page says for itself what it has", async () => {
    await internet(false);
    await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle(OFFLINE_AFTER_MS + 2000);
    expect(landedOn()).toBeDefined();
    // Round 5, round 7 (iOS final F7): the page's own notice draws and reads it; no line over it.
    expect(lines()).toHaveLength(0);
    expect(times(LINE)).toBe(0);
    await backOnline();
    expect(lines()).toHaveLength(0);
    expect(times(BACK)).toBe(0);
  });
});
