/**
 * Round 7, lane offline (1.5), from the final device checks of b835728c:
 *
 * - iOS final F1: "going offline is not said with a nothing-saved page lower in the same tab's
 *   stack". Only the page in front counts as one that says offline itself: a page with nothing
 *   saved under another page, or in another tab, keeps nothing from being said. What the device
 *   saw on the Litany is the rule for a prayer's page that shows its prayer: nothing is said over
 *   it, going offline nor coming back; going offline is said once the prayer is left, if the
 *   phone is still offline (the same with no page under it).
 * - iOS final F4: the line held over a prayer was said over the "Loading" of the next page, which
 *   then said its own offline sentence: two in a row. The line now waits for a page that shows
 *   only "Loading" to show what it has (PAGE_COMING_MS at most).
 * - iOS final F7: on a page with nothing saved, offline, the line and the page's notice drew the
 *   same sentence twice. It is drawn once, by the notice, which is the one element read.
 * - Android final (later list): a page never opened, the phone online and Via Fidei silent, showed
 *   only "Loading" for 45 to 75 s. After SLOW_ANSWER_MS it says once that Via Fidei is slow to
 *   answer and that the app is still trying: never "offline", never over a prayer.
 */
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { usePlayer } from "@/audio";
import { SUPPORTED_LOCALES, translate, type Locale } from "@/i18n";
import { OFFLINE_AFTER_MS, resetConnection } from "@/offline/network";
import { PAGE_COMING_MS } from "@/offline/OfflineLine";
import { SLOW_ANSWER_MS } from "@/offline/SlowAnswer";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { heardAll, listen, passing, quiet, said, settle, spoken } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

/** Whether the website can be reached (the phone's network, as the test sets it). */
let mockOnline = true;
/** Questions still waiting for an answer that the network's loss ends (as the system does). */
let mockLost: (() => void)[] = [];
type MockOpts = { query?: Record<string, string | number | null | undefined> };

/**
 * The website, by slug:
 * - `litany-of-humility` (a prayer) and `saint-kept` have a copy on this phone;
 * - `zz-silent`: online, no answer comes (Via Fidei silent, at once);
 * - `zz-late`: answered 1.5 s after it is asked (offline: nothing saved), as on the iPhone;
 * - `zz-slow`: online, the answer comes after 40 s, unless the network goes first;
 * - `zz-hang`: no answer ever, online or not (a page that shows "Loading" for good);
 * - anything else: online, not in Via Fidei (404); offline, nothing saved.
 */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  const LIBRARY = { items: [], page: { number: 1, size: 0, total: 0, count: 1 } };
  const language = { requested: "en", shown: "en", machineTranslated: false, pending: 0 };
  const item = (type: string, slug: string, title: string, body: unknown) => ({
    ...{ id: slug, type, slug, title, subtitle: null, related: [], language, body },
    url: `https://etviafidei.com/${type}s/${slug}`,
  });
  const variants = [
    { code: "en", label: "English", lang: "en", status: "received", text: "O Jesus." },
  ];
  const LITANY = item("prayer", "litany-of-humility", "Litany of Humility", {
    prayer: {
      slug: "litany-of-humility",
      title: "Litany of Humility",
      url: "",
      shown: "en",
      variants,
    },
  });
  const copyOf = (path: string, { query = {} }: MockOpts = {}) => {
    if (path === "/items/prayer/litany-of-humility") return LITANY;
    if (path === "/items/saint/saint-kept") return item("saint", "saint-kept", "Saint Kept", {});
    if (path === "/sections/prayers/items") return LIBRARY;
    if (path !== "/today") return null;
    return {
      date: query.date,
      calendar: { church: query.church, available: true, id: null, name: null },
      ...{ day: null, readings: null, saints: [], prayerOfTheDay: null },
    };
  };
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const answer = (path: string, opts?: MockOpts) => {
    const copy = copyOf(path, opts);
    if (!mockOnline) {
      if (copy)
        return { data: copy, source: "cache", stale: true, why: new ApiError("offline", 0) };
      throw new ApiError("offline", 0);
    }
    if (copy) return { data: copy, source: "network", stale: false };
    if (path.includes("zz-silent")) throw new ApiError("offline", 0);
    throw new ApiError("not_found", 404);
  };
  return {
    getApiClient: () => ({
      cached: async (path: string, opts?: MockOpts) => copyOf(path, opts),
      get: async (path: string, opts?: MockOpts) => {
        if (path.includes("zz-hang")) return new Promise(() => undefined);
        if (path.includes("zz-late")) await wait(1500);
        if (path.includes("zz-slow") && mockOnline) {
          return new Promise((done, fail) => {
            const lost = () => fail(new ApiError("offline", 0));
            mockLost.push(lost);
            setTimeout(() => {
              if (!mockLost.includes(lost)) return;
              mockLost = mockLost.filter((l) => l !== lost);
              done({
                data: item("saint", "zz-slow", "Saint Slow", {}),
                source: "network",
                stale: false,
              });
            }, 40_000);
          });
        }
        return answer(path, opts);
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

jest.setTimeout(90_000);

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const LINE = "You're offline. Showing saved copies.";
const BACK = "You're back online.";
const NOTHING = en("offline.nothingSaved");
const NO_ANSWER = en("noAnswer.nothingSaved");
const SLOW = en("noAnswer.slow");
const NOT_HERE = en("notFound.body");
const hidden = { includeHiddenElements: true };
/** Every offline or connection word the app has in English. */
const NETWORK_WORDS = /offline|internet|connection|online/i;
const was = Platform.OS;

describe.each(["ios", "android"] as const)("round 7, lane offline, on %s", (os) => {
  beforeEach(async () => {
    resetConnection();
    mockOnline = true;
    mockLost = [];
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
    mockOnline = true;
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  /** The network goes or comes, and the app takes it as such (OFFLINE_AFTER_MS). */
  const net = async (on: boolean) => {
    mockOnline = on;
    if (!on) for (const lost of mockLost.splice(0)) lost();
    await internet(on);
    await settle(OFFLINE_AFTER_MS + 500);
  };
  const go = async (url: string, how: "push" | "navigate" = "push") => {
    await act(async () => router[how](url as never));
    await settle(3000);
  };
  const start = async () => {
    await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle();
    quiet();
  };
  const times = (words: string) => said().filter((s) => s === words).length;
  /** `ms` of the phone's time in small steps, each drawn before the next (support/app passing). */
  const steps = async (ms: number) => {
    await passing(ms, 50);
    await spoken();
  };
  /** The lines drawn under the bar of the page whose screen is `testID` (the last: in front). */
  const linesOn = (testID: string) => {
    const page = screen.queryAllByTestId(testID, hidden).at(-1);
    if (!page) return [];
    return screen
      .queryAllByTestId("offline-line", hidden)
      .filter((line) => {
        for (let p = line.parent; p; p = p.parent) if (p === page) return true;
        return false;
      })
      .map((line) => line.props.accessibilityLabel as string);
  };
  /**
   * The elements the screen reader reads as `words`: texts in its reach (not hidden from it), and
   * elements whose label is those words.
   */
  const readAs = (words: string) =>
    screen.queryAllByText(words).length + screen.queryAllByLabelText(words).length;

  describe("F1: only the page in front says for itself that the phone is offline", () => {
    /** A page with nothing saved stays under the others: online, Via Fidei does not answer it. */
    const buried = async () => {
      await net(false);
      await go("/saints/zz-silent");
      expect(said()).toEqual([LINE, NOTHING]);
      await net(true);
      // Still nothing of it here: it stays as it is, with its notice.
      expect(screen.getByTestId("load-problem")).toBeTruthy();
      quiet();
    };

    it("the stack: another page pushed over it in the same tab; offline is said once there, and back", async () => {
      await start();
      await buried();
      await go("/saints/saint-kept");
      quiet();
      await net(false);
      expect(said()).toEqual([LINE]);
      expect(linesOn("screen-item-saints")).toEqual([LINE]);
      await net(true);
      expect(said()).toEqual([LINE, BACK]);
    });

    it("the tab switch: it stays in Explore, Saved is in front; offline is said once there, and back", async () => {
      await start();
      await buried();
      await go("/favorites", "navigate");
      quiet();
      await net(false);
      expect(said()).toEqual([LINE]);
      await net(true);
      expect(said()).toEqual([LINE, BACK]);
    });

    it("the page in front really has nothing saved: its own sentence once, never the line; nothing more", async () => {
      await start();
      // Opened online; the phone goes while it is still asked for (it shows "Loading").
      await act(async () => router.push("/saints/zz-late" as never));
      await settle(200);
      mockOnline = false;
      await internet(false);
      await steps(OFFLINE_AFTER_MS + 6000);
      expect(said()).toEqual([NOTHING]);
      // F7: drawn once, by the notice; no line over it.
      expect(linesOn("screen-item-saints")).toEqual([]);
      await go("/favorites", "navigate");
      await net(true);
      // The page was the telling: nothing more, and no "back online" after it.
      expect(said()).toEqual([NOTHING]);
    });

    it("the device's steps: a prayer shown in front (the Litany) holds it, with or without a page under it; it is said once the prayer is left", async () => {
      await start();
      await net(false);
      await go("/saints/zz-missing");
      await net(true);
      expect(screen.getByText(NOT_HERE)).toBeTruthy();
      await go("/prayers/litany-of-humility");
      expect(screen.getByTestId("prayer-text")).toBeTruthy();
      quiet();
      await net(false);
      // The line is drawn; nothing is said over the prayer.
      expect(linesOn("screen-item-prayers")).toEqual([LINE]);
      expect(said()).toEqual([]);
      await act(async () => router.back());
      await settle(3000);
      expect(said()).toEqual([LINE]);
      await net(true);
      expect(said()).toEqual([LINE, BACK]);
      // The same with no page under it.
      await go("/", "navigate");
      await go("/prayers/litany-of-humility");
      quiet();
      await net(false);
      expect(said()).toEqual([]);
      await act(async () => router.back());
      await settle(3000);
      expect(said()).toEqual([LINE]);
      await net(true);
      expect(said()).toEqual([LINE, BACK]);
    });
  });

  describe("F4: the line held over a prayer waits for the next page to show what it has", () => {
    const prayThenStop = async () => {
      await start();
      await go("/prayers/litany-of-humility");
      await act(async () => usePlayer.setState({ state: "playing" } as never));
      await net(false);
      await act(async () => usePlayer.setState({ state: "idle" } as never));
      await settle(3000);
      // Still on the prayer: nothing yet.
      expect(said()).toEqual([]);
    };

    it("a page never opened comes next: only its own sentence, never the line before it", async () => {
      await prayThenStop();
      await act(async () => router.push("/saints/zz-late" as never));
      await steps(6000);
      expect(heardAll().filter((h) => h.startsWith("said:"))).toEqual([`said:${NOTHING}`]);
      expect(times(LINE)).toBe(0);
      // F7: the sentence is drawn once, by the notice, and read there once.
      expect(linesOn("screen-item-saints")).toEqual([]);
      expect(screen.getAllByText(NOTHING, hidden)).toHaveLength(1);
      expect(readAs(NOTHING)).toBe(1);
      await net(true);
      expect(times(BACK)).toBe(0);
    });

    it("a page with this phone's copy comes next: the line once it shows it, and back once", async () => {
      await prayThenStop();
      await act(async () => router.push("/saints/saint-kept" as never));
      await steps(6000);
      expect(said()).toEqual([LINE]);
      await net(true);
      expect(said()).toEqual([LINE, BACK]);
    });

    it("a page that stays on 'Loading': the line is not held back past PAGE_COMING_MS", async () => {
      await prayThenStop();
      await act(async () => router.push("/saints/zz-hang" as never));
      await steps(PAGE_COMING_MS - 2000);
      expect(said()).toEqual([]);
      await steps(3000);
      // Round 8 (Android A1): in the words of a page that has nothing kept (it would show its copy
      // by then), never "Showing saved copies".
      expect(said()).toEqual([NOTHING]);
    });
  });

  describe("F7: a page with nothing saved, offline: the sentence is drawn once", () => {
    it("online, then offline: the notice draws it and is the one element read; no line over it", async () => {
      await start();
      await go("/saints/zz-silent");
      expect(said()).toEqual([NO_ANSWER]);
      quiet();
      await net(false);
      expect(said()).toEqual([NOTHING]);
      expect(linesOn("screen-item-saints")).toEqual([]);
      expect(screen.getAllByText(NOTHING, hidden)).toHaveLength(1);
      expect(readAs(NOTHING)).toBe(1);
      // A page that shows a saved copy keeps its line, read where it stands.
      await act(async () => router.back());
      await settle(3000);
      expect(linesOn("screen-explore")).toEqual([LINE]);
      expect(said()).toEqual([NOTHING]);
    });
  });

  describe("Via Fidei slow to answer a page never opened (Android final, later list)", () => {
    it("after SLOW_ANSWER_MS online it is said once, drawn under 'Loading', never offline; it goes with the answer", async () => {
      await start();
      await act(async () => router.push("/saints/zz-slow" as never));
      await steps(SLOW_ANSWER_MS - 1000);
      expect(screen.queryByTestId("slow-answer")).toBeNull();
      expect(said()).toEqual([]);
      await settle(2000);
      expect(screen.getByTestId("slow-answer")).toHaveTextContent(SLOW);
      expect(said()).toEqual([SLOW]);
      await steps(15_000);
      expect(said()).toEqual([SLOW]);
      for (const words of said()) expect(words).not.toMatch(NETWORK_WORDS);
      expect(screen.queryAllByTestId("offline-line", hidden)).toHaveLength(0);
      // The answer comes (40 s): the page is there, and the notice has gone.
      await steps(10_000);
      expect(screen.queryByTestId("slow-answer")).toBeNull();
      expect(said()).toEqual([SLOW]);
    });

    it("while Pray along prays: drawn, never said", async () => {
      await start();
      await act(async () => usePlayer.setState({ state: "playing" } as never));
      await act(async () => router.push("/saints/zz-slow" as never));
      await steps(SLOW_ANSWER_MS + 2000);
      expect(screen.getByTestId("slow-answer")).toHaveTextContent(SLOW);
      expect(said()).toEqual([]);
      await act(async () => usePlayer.setState({ state: "idle" } as never));
      await settle(5000);
      expect(times(SLOW)).toBe(0);
    });

    it("the phone goes offline while it waits: never drawn nor said; the page's own offline sentence once", async () => {
      await start();
      await act(async () => router.push("/saints/zz-slow" as never));
      await steps(5000);
      await net(false);
      await steps(SLOW_ANSWER_MS);
      expect(screen.queryByTestId("slow-answer")).toBeNull();
      expect(said()).toEqual([NOTHING]);
    });

    it("offline while the page still waits (no answer at all): not drawn, the app's line once; back online, drawn and not said", async () => {
      await start();
      await act(async () => router.push("/saints/zz-hang" as never));
      await steps(5000);
      await net(false);
      await steps(SLOW_ANSWER_MS);
      expect(screen.queryByTestId("slow-answer")).toBeNull();
      // Round 8 (Android A1): the line in the words of a page with nothing kept.
      expect(said()).toEqual([NOTHING]);
      await net(true);
      expect(screen.getByTestId("slow-answer")).toHaveTextContent(SLOW);
      expect(said()).toEqual([NOTHING, BACK]);
    });
  });
});

/** Each language's words for the connection and for being offline (r4-network-words.test.ts). */
const CONNECTION: Record<Locale, RegExp> = {
  en: /offline|internet|connection|online/i,
  de: /offline|Internet|Verbindung|online/i,
  es: /conexión|internet|sin conexión/i,
  fr: /hors ligne|internet|connexion|en ligne/i,
  it: /offline|internet|connessione|online/i,
  pt: /offline|internet|conexão/i,
  pl: /offline|połącz|internet|online/i,
  la: /conex|interret/i,
  tl: /offline|internet|koneksyon|online/i,
  vi: /ngoại tuyến|mạng|internet|kết nối/i,
  ko: /오프라인|인터넷|연결/,
  zh: /离线|网络|互联网|联网|连接/,
};

describe("the slow-answer sentence (part v15r7offline), in every language", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s: names Via Fidei, says nothing of the network, and is not the no-answer sentence",
    (locale) => {
      const words = translate(locale, "noAnswer.slow");
      expect(words).not.toBe("noAnswer.slow");
      expect(words).toContain("Via Fidei");
      expect(words.length).toBeGreaterThan(20);
      expect(CONNECTION[locale].test(words)).toBe(false);
      expect(words).not.toBe(translate(locale, "noAnswer.tryAgain"));
      if (locale !== "en") expect(words).not.toBe(translate("en", "noAnswer.slow"));
      if (locale === "zh") expect(words).not.toContain("你");
    },
  );
});
