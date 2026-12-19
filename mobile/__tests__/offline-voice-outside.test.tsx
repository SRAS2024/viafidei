/**
 * Polish lane data (landing-offline-line): signed out, with no internet, 1.5 said "You're
 * offline. Showing saved copies." on the landing, where no saved copy is shown, and in use on
 * the sign-in pages too. The line is said only on a page of the tabs now, where saved copies are
 * shown: not on the landing, nor on Log in or Create account; and once the member is inside, it
 * is said there, once, after the name of the first page. Coming back online says nothing where
 * the line was never said. The whole app, on iOS (VoiceOver) and Android (TalkBack).
 */
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { skipBootForTests } from "@/account";
import { OFFLINE_AFTER_MS } from "@/offline/network";
import { useGate } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { heardAll, listen, press, said, settle } from "./support/app";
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
const MEMBER = {
  ...{ id: "test-member", email: "emma.dawson@example.com", emailVerified: true },
  ...{ firstName: "Emma", lastName: "Dawson" },
};
const BACK = "You're back online.";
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
  });

  it("gone offline in use, on Log in: no line", async () => {
    await launch(false);
    await press("landing-login");
    await settle(3000);
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 3000);
    expect(screen.getByTestId("sign-in-email")).toBeTruthy();
    expect(holding(LINE)).toBe(0);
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
    await settle(5000);
    expect(holding(LINE)).toBe(1);
    // Back online: said once.
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 2000);
    expect(holding(BACK)).toBe(1);
  });
});
