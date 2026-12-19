/**
 * Polish lane data (landing-offline-line): signed out, with no internet, 1.5 said "You're
 * offline. Showing saved copies." on the landing, where no saved copy is shown, and in use on
 * the sign-in pages too. The line is said only on a page of the tabs now, where saved copies are
 * shown: not on the landing, nor on Log in or Create account; and once the member is inside, it
 * is said there, once, after the name of the first page. Coming back online says nothing where
 * the line was never said. The whole app, on iOS (VoiceOver) and Android (TalkBack).
 *
 * Repair round: let in with a screen reader on, the line waits until "Welcome, Emma. You're
 * logged in." has been heard (said on its heels, TalkBack cut the line off for it, and the line is
 * said once), and under a question of the first entry until it is answered.
 *
 * Round 3: on Android the welcome is heard a phrase's time after TalkBack begins it, not after it
 * was given to the voice (which held it behind the page's name: the line came 2.06 to 2.31 s
 * after it, the connection gone part way through the entry). Signed out, the line drawn on Log in
 * and Create account says only what holds there (no saved copies are shown). Signed out again a
 * moment after coming in, the welcome is not said on the landing.
 *
 * Round 5: the page for an address the app does not have draws what holds there too.
 */
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { skipBootForTests } from "@/account";
import { OFFLINE_AFTER_MS } from "@/offline/network";
import { useGate } from "@/onboarding/gate";
import { useOnboarding } from "@/onboarding/plan";
import {
  cancelWelcome,
  WELCOME_HEARD_ANDROID_MS,
  WELCOME_HEARD_CAP_MS,
  welcomePending,
} from "@/onboarding/welcome";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { heardAll, listen, press, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
/** Location was never asked on this phone: the first entry asks for it (else as the preset has it). */
let mockNeverAsked = false;
jest.mock("expo-location", () => {
  const actual = jest.requireActual("expo-location");
  const answer = (status: string) => ({ granted: false, status, canAskAgain: status !== "denied" });
  return {
    ...actual,
    getForegroundPermissionsAsync: (...a: unknown[]) =>
      mockNeverAsked
        ? Promise.resolve(answer("undetermined"))
        : actual.getForegroundPermissionsAsync(...a),
    requestForegroundPermissionsAsync: (...a: unknown[]) =>
      mockNeverAsked
        ? Promise.resolve(answer("denied"))
        : actual.requestForegroundPermissionsAsync(...a),
  };
});
/** What the app asks with (its query). */
type MockOpts = { query?: Record<string, string | number | null | undefined> };
/** The website cannot be reached; this phone has a saved copy of today (Explore). */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  const today = ({ query = {} }: MockOpts) => ({
    date: query.date,
    calendar: { church: query.church, available: true, id: null, name: null },
    ...{ day: null, readings: null, saints: [], prayerOfTheDay: null },
  });
  const copyOf = (path: string, opts: MockOpts = {}) => (path === "/today" ? today(opts) : null);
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
      registrationToken: async () => {
        throw new ApiError("offline", 0);
      },
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const LINE = "You're offline. Showing saved copies.";
/** The line as it is drawn while signed out (round 3): the sentence of the sign-in pages. */
const OFFLINE_HERE = "You're offline. Connect to the internet and try again.";
const MEMBER = {
  ...{ id: "test-member", email: "emma.dawson@example.com", emailVerified: true },
  ...{ firstName: "Emma", lastName: "Dawson" },
};
const BACK = "You're back online.";
const WELCOME = "Welcome, Emma. You're logged in.";
/** VoiceOver has said a sentence to its end by then, and tells so. */
const SENTENCE_MS = 2000;
const was = Platform.OS;

describe.each(["ios", "android"] as const)("signed out, on %s", (os) => {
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
      useAccount.setState({ user: null, agreementRequired: false });
      useGate.setState({ resolved: true, entered: false, tabsMounted: false });
      skipBootForTests();
    });
  });
  afterEach(async () => {
    await internet(true);
    await settle(5000);
    await act(async () => useAccount.setState({ user: null }));
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  /** Whatever was said that holds `words` (TalkBack may hear two in one). */
  const holding = (words: string) => said().filter((s) => s.includes(words)).length;
  /** What the offline line drawn on each page says, to the eye and to the screen reader. */
  const drawnLines = () =>
    screen
      .getAllByTestId("offline-line", { includeHiddenElements: true })
      .flatMap((line) => [line.props.accessibilityLabel as string, textOf(line)]);
  const textOf = (el: { children: unknown[] }): string =>
    el.children.map((c) => (typeof c === "string" ? c : textOf(c as typeof el))).join("");
  const firstFocus = () => heardAll().findIndex((h) => h.startsWith("focus:"));

  async function launch(offline: boolean) {
    await internet(!offline);
    await renderRouter(routesOn(os), { initialUrl: "/" });
    for (let i = 0; i < 8; i++) await settle(1000);
    await settle(OFFLINE_AFTER_MS + 2000);
  }

  it("opened offline on the landing: its name, and no line", async () => {
    await launch(true);
    expect(heardAll()[firstFocus()]).toBe("focus:landing-heading");
    expect(screen.getByTestId("landing-heading")).toBeTruthy();
    expect(holding(LINE)).toBe(0);
    // Back online: nothing was said of it, and nothing is said now.
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 2000);
    expect([holding(LINE), holding(BACK)]).toEqual([0, 0]);
  });

  it.each([
    ["Log in", "landing-login", "sign-in-email"],
    ["Create account", "landing-create", "sign-up-email"],
  ])("%s: no line", async (_, button, field) => {
    await launch(true);
    await press(button);
    await settle(3000);
    expect(screen.getByTestId(field)).toBeTruthy();
    expect(holding(LINE)).toBe(0);
    // Drawn, it says only what holds there: no saved copies are shown (round 3).
    expect(new Set(drawnLines())).toEqual(new Set([OFFLINE_HERE]));
  });

  // Round 5: the page for an address the app does not have shows no saved copy either (after
  // round 4 it said "Showing saved copies" again, signed out).
  it("an address the app does not have: the line there says what holds, and nothing is said of saved copies (round 5)", async () => {
    await launch(true);
    await act(async () => router.navigate("/nowhere-at-all" as never));
    await settle(3000);
    expect(screen.getByText("This page isn't in Via Fidei. It may have moved.")).toBeTruthy();
    // The line of the page in front (a page under it keeps its own).
    const front = screen.getAllByTestId("offline-line", { includeHiddenElements: true }).at(-1)!;
    expect([front.props.accessibilityLabel, textOf(front)]).toEqual([OFFLINE_HERE, OFFLINE_HERE]);
    expect(holding(LINE)).toBe(0);
    expect(holding(OFFLINE_HERE)).toBe(0);
  });

  it("gone offline in use, on Log in: no line", async () => {
    await launch(false);
    await press("landing-login");
    await settle(3000);
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 3000);
    expect(screen.getByTestId("sign-in-email")).toBeTruthy();
    expect(holding(LINE)).toBe(0);
    expect(new Set(drawnLines())).toEqual(new Set([OFFLINE_HERE]));
  });

  it("inside after that, still offline: said there once, after the first page's name", async () => {
    await launch(true);
    expect(holding(LINE)).toBe(0);
    // The sign-in went through just before the connection dropped: in through the doors.
    await act(async () => useAccount.setState({ user: MEMBER }));
    for (let i = 0; i < 10; i++) await settle(1000);
    expect(screen.getByTestId("home-title")).toBeTruthy();
    expect(holding(LINE)).toBe(1);
    const named = heardAll().indexOf("focus:home-title");
    expect(named).toBeGreaterThan(firstFocus());
    expect(heardAll().findIndex((h) => h.includes(LINE))).toBeGreaterThan(named);
    // Inside, where saved copies are shown, the line drawn says so (round 3: as before).
    expect(new Set(drawnLines())).toEqual(new Set([LINE]));
    await settle(5000);
    expect(holding(LINE)).toBe(1);
    // Back online: said once.
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 2000);
    expect(holding(BACK)).toBe(1);
  });

  /**
   * A screen reader is on: the welcome is waited for only then. VoiceOver tells when a sentence
   * has been said to its end; TalkBack tells nothing. What is announced, and when.
   */
  function readerOn(): { text: string; at: number }[] {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const toldOfTheEnd = new Set<(e: { announcement: string }) => void>();
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((event, run) => {
      const listener = run as unknown as (e: { announcement: string }) => void;
      if (event === "announcementFinished") toldOfTheEnd.add(listener);
      return { remove: () => void toldOfTheEnd.delete(listener) } as never;
    });
    const when: { text: string; at: number }[] = [];
    const announced = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
    const heardBy = announced.getMockImplementation();
    announced.mockImplementation((text, options) => {
      when.push({ text, at: Date.now() });
      heardBy?.(text, options as never);
      if (os !== "ios") return;
      setTimeout(() => {
        for (const tell of [...toldOfTheEnd]) tell({ announcement: text });
      }, SENTENCE_MS);
    });
    return when;
  }
  /**
   * The welcome, then the line, each by itself, with nothing between them or with them; the
   * line not before the welcome has been heard (TalkBack would cut the one off for the other).
   */
  function welcomeThenLine(when: { text: string; at: number }[]) {
    const words = when.map((w) => w.text);
    const welcome = words.indexOf(WELCOME);
    expect(welcome).toBeGreaterThanOrEqual(0);
    expect(words.slice(welcome)).toEqual([WELCOME, LINE]);
    const gap = when[welcome + 1]!.at - when[welcome]!.at;
    expect(gap).toBeGreaterThanOrEqual(os === "ios" ? SENTENCE_MS : WELCOME_HEARD_ANDROID_MS);
    expect(gap).toBeLessThan(WELCOME_HEARD_CAP_MS);
  }

  it("let in with the screen reader on, still offline: the welcome, then the line, each by itself (repair round)", async () => {
    const when = readerOn();
    await launch(true);
    await act(async () => useAccount.setState({ user: MEMBER }));
    for (let i = 0; i < 12; i++) await settle(1000);
    expect(screen.getByTestId("home-title")).toBeTruthy();
    welcomeThenLine(when);
    // After the first page's name, as before.
    const named = heardAll().indexOf("focus:home-title");
    expect(named).toBeGreaterThan(firstFocus());
    expect(heardAll().findIndex((h) => h.includes(LINE))).toBeGreaterThan(named);
    await settle(5000);
    expect(holding(LINE)).toBe(1);
  });

  it("let in online, the connection gone a moment later: the line still waits for the welcome (repair round)", async () => {
    const when = readerOn();
    await launch(false);
    await act(async () => useAccount.setState({ user: MEMBER }));
    await internet(false);
    for (let i = 0; i < 14; i++) await settle(1000);
    welcomeThenLine(when);
    expect(holding(LINE)).toBe(1);
  });

  it.each([1000, 2000, 3000, 3250])(
    "let in online, the connection gone %i ms into the entry: the line waits until the welcome has been heard (round 3)",
    async (dropAt) => {
      const when = readerOn();
      await launch(false);
      await act(async () => useAccount.setState({ user: MEMBER }));
      for (let t = 0; t < dropAt; t += 250) await settle(250);
      await internet(false);
      for (let i = 0; i < 16; i++) await settle(1000);
      // From when it was said, not when it was given to the voice (welcomeThenLine).
      welcomeThenLine(when);
      expect(holding(LINE)).toBe(1);
    },
  );

  it.each([0, 250, 750])(
    "signed out again just before the welcome (%i ms after the tabs took over): it is never said (round 3)",
    async (afterTabs) => {
      readerOn();
      // Nothing of an earlier test's welcome is waited for: this one is.
      cancelWelcome();
      await launch(false);
      await act(async () => useAccount.setState({ user: MEMBER }));
      // In through the doors: the tabs take over, and the welcome is on its way.
      for (let t = 0; t < 10_000 && !welcomePending(); t += 50) await settle(50);
      expect(welcomePending()).toBe(true);
      await settle(afterTabs);
      expect(holding(WELCOME)).toBe(0);
      await act(async () => useAccount.setState({ user: null }));
      for (let i = 0; i < 10; i++) await settle(1000);
      expect(screen.getByTestId("landing-heading")).toBeTruthy();
      expect(holding(WELCOME)).toBe(0);
      expect(welcomePending()).toBe(false);
    },
  );

  it("let in on a new phone, offline: the welcome, the question, and the line once it is answered (repair round)", async () => {
    const when = readerOn();
    const was = {
      settings: { ...useSettings.getState() },
      onboarding: { ...useOnboarding.getState() },
    };
    // Location was never asked on this phone: the first entry asks for it over the tabs.
    mockNeverAsked = true;
    try {
      await act(async () => {
        useSettings.setState({ onboardingDone: false, onboardingAnswered: [] });
        useOnboarding.setState({ plan: null, step: null });
      });
      await launch(true);
      await act(async () => useAccount.setState({ user: MEMBER }));
      for (let i = 0; i < 12; i++) await settle(1000);
      // The welcome, then the question's heading; nothing of saved copies over the question.
      expect(screen.getByTestId("onboarding-location")).toBeTruthy();
      expect(heardAll().slice(-3)).toEqual(["focus:home-title", `said:${WELCOME}`, "focus:?"]);
      expect(holding(LINE)).toBe(0);
      await press("onboarding-continue");
      for (let i = 0; i < 8; i++) await settle(1000);
      // Answered: the tabs are named again, and the line follows, once, whole.
      expect(screen.queryByTestId("first-entry")).toBeNull();
      expect(heardAll().slice(-2)).toEqual(["focus:home-title", `said:${LINE}`]);
      expect(when.map((w) => w.text)).toEqual([WELCOME, LINE]);
    } finally {
      mockNeverAsked = false;
      await act(async () => {
        useSettings.setState({
          onboardingDone: was.settings.onboardingDone,
          onboardingAnswered: was.settings.onboardingAnswered,
        });
        useOnboarding.setState({ plan: was.onboarding.plan, step: was.onboarding.step });
      });
    }
  });
});
