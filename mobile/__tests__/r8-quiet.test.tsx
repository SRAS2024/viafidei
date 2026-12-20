/**
 * Round 8, lane quiet (1.5), from the round-7 device checks of 9834a751:
 *
 * - Nothing is said over a prayer (iOS should-fix-1, Android A2): a page whose first answer fails
 *   while Pray along prays (Via Fidei silent: after about 46 s) draws "Not saved on this device"
 *   and its sentence, and neither moves the screen reader nor says anything; once the prayer
 *   pauses or ends the sentence is said once, if that page is still in front, else never.
 * - iOS should-fix-2 (Android A4): a page that said for itself that the phone was offline, then
 *   the phone back online while a prayer's page was in front, kept every later "offline" unsaid
 *   (the line and "You're back online."). The device saw it as a race with "Preparing the audio";
 *   the steps before it (Hail Mary, a prayer's page, after the never-opened page) were the cause.
 * - Android A1 / iOS nit-1: a page never opened, Via Fidei silent, the phone offline at 5 s: the
 *   line said "Showing saved copies" at the 8 s cap, and the page its own sentence when the
 *   question ended. One sentence now, fitting the page.
 */
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { usePlayer } from "@/audio";
import { SUPPORTED_LOCALES, translate } from "@/i18n";
import { OFFLINE_AFTER_MS, resetConnection } from "@/offline/network";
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
 * - `zz-fail46`: no answer, online or not; the question ends after 46 s as one that got none
 *   (Via Fidei silent; or the network lost meanwhile, the question ending only then);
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
        if (path.includes("zz-fail46")) {
          await wait(46_000);
          throw new ApiError("offline", 0);
        }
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

jest.setTimeout(120_000);

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const LINE = "You're offline. Showing saved copies.";
const BACK = "You're back online.";
const NOTHING = en("offline.nothingSaved");
const NO_ANSWER = en("noAnswer.nothingSaved");
const NOT_FOUND = en("notFound.body");
const hidden = { includeHiddenElements: true };
const was = Platform.OS;

describe.each(["ios", "android"] as const)("round 8, lane quiet, on %s", (os) => {
  beforeEach(async () => {
    resetConnection();
    mockOnline = true;
    mockLost = [];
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
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    mockOnline = true;
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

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
  const player = (state: string) => act(async () => usePlayer.setState({ state } as never));
  const times = (words: string) => said().filter((s) => s === words).length;
  const steps = async (ms: number) => {
    await passing(ms, 50);
    await spoken();
  };
  const focusMoves = () => heardAll().filter((h) => h.startsWith("focus:"));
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
  const readAs = (words: string) =>
    screen.queryAllByText(words).length + screen.queryAllByLabelText(words).length;

  describe("1. nothing is said over a prayer: a page's first answer fails while Pray along prays", () => {
    /** Pray along prays; a page never opened is opened, and its first answer fails at 46 s. */
    const failsWhilePraying = async (state = "playing") => {
      await start();
      await player(state);
      await act(async () => router.push("/saints/zz-fail46" as never));
      await steps(1500);
      // The page is named as it was opened (the member opened it): "Loading".
      expect(focusMoves()).toEqual(["focus:screen-title"]);
      quiet();
      await steps(48_000);
      // Drawn: the page's name and its sentence, with Try again.
      expect(screen.getByTestId("load-problem")).toHaveTextContent(NO_ANSWER, { exact: false });
      // Nothing said over the prayer, and the screen reader was not moved.
      expect(heardAll()).toEqual([]);
    };

    it("the prayer ends: the sentence once, the reader not moved", async () => {
      await failsWhilePraying();
      await player("finished");
      await steps(1500);
      expect(heardAll()).toEqual([`said:${NO_ANSWER}`]);
      await player("idle");
      await steps(3000);
      expect(times(NO_ANSWER)).toBe(1);
    });

    it("the prayer pauses: the sentence once then, not again as it goes on or ends", async () => {
      await failsWhilePraying();
      await player("paused");
      await steps(1500);
      expect(said()).toEqual([NO_ANSWER]);
      await player("playing");
      await steps(3000);
      await player("idle");
      await steps(3000);
      expect(said()).toEqual([NO_ANSWER]);
    });

    // Round 8 repair: "Preparing the audio" is part of the prayer too (src/audio/index.ts).
    it("it fails while the prayer is still being prepared: held the same, then once", async () => {
      await failsWhilePraying("preparing");
      await player("playing");
      await steps(3000);
      expect(heardAll()).toEqual([]);
      await player("finished");
      await steps(1500);
      expect(heardAll()).toEqual([`said:${NO_ANSWER}`]);
    });

    // Round 8 repair: "This page isn't in Via Fidei" comes with the page's answer: drawn while it
    // prays, said once when the prayer ends.
    it("a page not in Via Fidei, opened while it prays: its notice once, when the prayer ends", async () => {
      await start();
      await player("playing");
      await act(async () => router.push("/saints/saint-nobody" as never));
      await steps(3000);
      expect(screen.getByTestId("not-found")).toHaveTextContent(NOT_FOUND, { exact: false });
      expect(times(NOT_FOUND)).toBe(0);
      quiet();
      await player("finished");
      await steps(1500);
      expect(said()).toEqual([NOT_FOUND]);
      await player("idle");
      await steps(3000);
      expect(said()).toEqual([NOT_FOUND]);
    });

    it("another page is in front when the prayer ends: dropped, and not said on coming back", async () => {
      await failsWhilePraying();
      await go("/favorites", "navigate");
      quiet();
      await player("idle");
      await steps(3000);
      expect(times(NO_ANSWER)).toBe(0);
      await act(async () => router.back());
      await steps(3000);
      expect(times(NO_ANSWER)).toBe(0);
    });
  });

  describe("2. back online over a prayer's page ends a page's own telling (iOS should-fix-2)", () => {
    it("the device's steps: the next time offline is said on a kept page, and back once", async () => {
      await start();
      // Run 1 (F4 never): offline, Pray along on the kept Litany, Stop, a page never opened: its
      // own sentence is the telling.
      await go("/prayers/litany-of-humility");
      await player("playing");
      await net(false);
      await player("stopped");
      await settle(2000);
      await act(async () => router.push("/saints/zz-late" as never));
      await steps(6000);
      expect(said()).toEqual([NOTHING]);
      // Then a prayer's page (Hail Mary on the device), and back online while it is in front.
      await go("/prayers/litany-of-humility");
      await net(true);
      quiet();
      // Run 2 (F4 kept): offline, taken in the very moment Pray along is pressed (the device logged
      // both at the same ms), Stop, then a kept saint.
      mockOnline = false;
      await internet(false);
      await passing(OFFLINE_AFTER_MS - 25, 25);
      await act(async () => {
        usePlayer.setState({ state: "preparing" } as never);
        await jest.advanceTimersByTimeAsync(25);
      });
      await player("playing");
      await settle(3000);
      await player("stopped");
      await settle(2000);
      await act(async () => router.push("/saints/saint-kept" as never));
      await steps(6000);
      expect(said()).toEqual([LINE]);
      await net(true);
      expect(said()).toEqual([LINE, BACK]);
    });
  });

  describe("3. one offline sentence a page, fitting it (Android A1, iOS nit-1)", () => {
    it("Via Fidei silent on a page never opened, offline at 5 s: its own sentence once, never 'Showing saved copies'", async () => {
      await start();
      await act(async () => router.push("/saints/zz-fail46" as never));
      await steps(5000);
      mockOnline = false;
      await internet(false);
      await steps(OFFLINE_AFTER_MS + 4000);
      // The 8 s cap: the page still shows only "Loading", so nothing is kept for it.
      expect(said()).toEqual([NOTHING]);
      expect(linesOn("screen-item-saints")).toEqual([NOTHING]);
      // The question ends (46 s): the page's notice is that very sentence, drawn once, not said.
      await steps(40_000);
      expect(screen.getByTestId("load-problem")).toHaveTextContent(NOTHING, { exact: false });
      expect(linesOn("screen-item-saints")).toEqual([]);
      expect(screen.getAllByText(NOTHING, hidden)).toHaveLength(1);
      expect(readAs(NOTHING)).toBe(1);
      expect(said()).toEqual([NOTHING]);
      expect(times(LINE)).toBe(0);
      await net(true);
      expect(said()).toEqual([NOTHING, BACK]);
    });
  });
});

describe("the reminder's own Remove words (part v15r8quiet), in every language", () => {
  it.each(SUPPORTED_LOCALES)("%s: said apart from removing from Prayers & Devotions", (locale) => {
    const words = {
      action: translate(locale, "saved.action.removeReminder"),
      title: translate(locale, "saved.removeReminderTitle"),
      named: translate(locale, "saved.removeReminderNamed", { title: "Ave Maria" }),
    };
    expect(words.action).not.toBe("saved.action.removeReminder");
    expect(words.action).not.toBe(translate(locale, "saved.action.remove"));
    expect(words.title).not.toBe(translate(locale, "saved.removeTitle"));
    expect(words.named).toContain("Ave Maria");
    if (locale !== "en")
      expect(words.action).not.toBe(translate("en", "saved.action.removeReminder"));
    for (const w of Object.values(words)) expect(w).not.toMatch(/你/);
  });
});
