/**
 * Round 4, lane offline (NIT): on Android, the offline line that waits for "Welcome, Emma. You're
 * logged in." to be heard waited 2.5 s from when TalkBack began it, the English sentence's time.
 * In Italian, Spanish, Tagalog or German, or with a longer first name, the line came while the
 * welcome was still being said, and TalkBack cut its end off. Now it waits as long as the app
 * reckons the sentence takes (src/a11y/heard.ts: 400 ms and 60 ms a letter), never less than 2.5 s.
 * Round 2 (verifier): a Hangul or Chinese character is a whole syllable, 220 ms; counted as a
 * letter, the Korean welcome (twice as long to say as the English one) got the English 2.5 s.
 *
 * The whole app on Android (TalkBack): let in with the screen reader on, the connection gone a
 * second later.
 */
import { act, renderRouter } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { skipBootForTests } from "@/account";
import { translate, type Locale } from "@/i18n";
import { useGate } from "@/onboarding/gate";
import { WELCOME_HEARD_ANDROID_MS } from "@/onboarding/welcome";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { listen, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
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
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const MEMBER = {
  ...{ id: "test-member", email: "emma.dawson@example.com", emailVerified: true },
  ...{ firstName: "Emma", lastName: "Dawson" },
};
const was = Platform.OS;

describe("let in on Android with TalkBack, the connection gone a second later (round 4)", () => {
  beforeEach(async () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    jest.useFakeTimers();
    listen();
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
    await act(async () => useSettings.setState({ locale: "en" } as never));
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  /** TalkBack is on; what is given to it, and when (Android tells nothing of the end). */
  function readerOn(): { text: string; at: number }[] {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const when: { text: string; at: number }[] = [];
    const announced = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
    const heardBy = announced.getMockImplementation();
    announced.mockImplementation((text, options) => {
      when.push({ text, at: Date.now() });
      heardBy?.(text, options as never);
    });
    return when;
  }

  /**
   * The sentence's time, reckoned here on its own: 400 ms, 60 ms a letter, 220 ms for a Hangul or
   * Chinese character (a syllable).
   */
  const takesMs = (text: string) =>
    [...text].reduce((ms, ch) => ms + (/[\uac00-\ud7a3\u4e00-\u9fff]/.test(ch) ? 220 : 60), 400);

  it.each([
    ["it", "Emma"],
    ["es", "Emma"],
    ["tl", "Emma"],
    ["de", "Emma"],
    ["en", "Maximiliana"],
    // Round 2: Korean with a short and a long first name, and Chinese with the long one.
    ["ko", "Emma"],
    ["ko", "Maximiliana"],
    ["zh", "Maximiliana"],
  ] as const)(
    "%s, %s: the line comes only once the whole welcome has been heard, and is said once",
    async (locale, name) => {
      const when = readerOn();
      await act(async () => useSettings.setState({ locale: locale as Locale } as never));
      await internet(true);
      await renderRouter(routesOn("android"), { initialUrl: "/" });
      for (let i = 0; i < 8; i++) await settle(1000);
      await act(async () => useAccount.setState({ user: { ...MEMBER, firstName: name } }));
      for (let t = 0; t < 1000; t += 250) await settle(250);
      await internet(false);
      for (let i = 0; i < 16; i++) await settle(1000);
      const welcome = translate(locale as Locale, "landing.welcome", { name });
      const line = translate(locale as Locale, "offline.line");
      const words = when.map((w) => w.text);
      expect(words.filter((w) => w === welcome)).toHaveLength(1);
      expect(words.filter((w) => w === line)).toHaveLength(1);
      const w = words.indexOf(welcome);
      const l = words.indexOf(line);
      expect(l).toBeGreaterThan(w);
      // Longer than the English sentence's 2.5 s (src/a11y/heard.ts): as long as this one takes.
      const takes = takesMs(welcome);
      expect(takes).toBeGreaterThan(WELCOME_HEARD_ANDROID_MS);
      expect(when[l]!.at - when[w]!.at).toBeGreaterThanOrEqual(takes);
    },
  );
});
