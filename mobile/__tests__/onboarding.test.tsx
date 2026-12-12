/**
 * The 1.2 sign-in wall (stream B): signed out, only the landing; a sign-in plays the entering
 * and lets the person in; a launch signed in opens the tabs at once; signing out brings the
 * landing back. Then, once per device, the two 1.1 pre-alerts right after the first entry.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { render, renderHook } from "@testing-library/react-native";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import fs from "node:fs";
import path from "node:path";
import { AccessibilityInfo, Animated, AppState, BackHandler, StyleSheet, Text } from "react-native";

import { deleteAccount, resetBootForTests, signOut } from "@/account";
import { translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "../app.config";
import {
  holdCodePage,
  holdLink,
  opensNow,
  routeNow,
  takeCodePage,
  takeHeldLink,
} from "@/onboarding/heldLink";
import { redirectSystemPath } from "../app/+native-intent";
import {
  endOf,
  ENTERING,
  ENTERING_SETTLE_MS,
  GENTLE,
  MARK_START_SCALE,
  OPENING,
  SPLASH,
  STILL_FADE_MS,
  type Beat,
} from "@/onboarding/landingMotion";
import { resetSplashForTests, SPLASH_HAND_OFF_MAX_MS, splashUp } from "@/onboarding/splash";
import {
  accountPresentation,
  gatePhase,
  keptPresentation,
  landingAllowed,
  launchStep,
  markTabsMounted,
  notificationState,
  permissionState,
  resetGate,
  resolveLaunch,
  signedInForTests,
  tabsShowing,
  useAccountHeader,
  useGate,
  type AccountPresentation,
} from "@/onboarding/gate";
import {
  nextStep,
  readPlan,
  stepsOf,
  useOnboarding,
  type OnboardingPlan,
  type PlanSources,
} from "@/onboarding/plan";
import { useReveal } from "@/onboarding/reveal";
import { ACCOUNT_STORAGE_KEY, useAccount } from "@/store/account";
import { FAVORITES_STORAGE_KEY } from "@/store/favorites";
import { REMINDERS_STORAGE_KEY, useReminders } from "@/store/reminders";
import {
  migrateSettings,
  readSettings,
  SETTINGS_STORAGE_KEY,
  useSettings,
  V1_STORE_KEYS,
} from "@/store/settings";

// Hoisted above the imports with the mock that reads it: no other top-level names here.
const FIXTURES: Record<string, unknown> = {
  "/today": {
    date: "2026-12-05",
    calendar: { church: "roman", available: true, id: "roman-us", name: "Roman Calendar" },
    day: {
      date: "2026-12-05",
      celebration: "Saturday of the First Week of Advent",
      color: "violet",
      seasonLabel: "Advent",
      rankLabel: "Weekday",
      lang: "en",
    },
  },
  "/catalog": { sections: [] },
  "/items/prayer/hail-mary": {
    id: "p1",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: "Marian prayer",
    url: "https://etviafidei.com/prayers/hail-mary",
    body: {},
    language: { requested: "en", shown: "en", machineTranslated: false },
  },
};

const mockSession = { signedIn: false };
const mockEmma = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};
/** The Agreement the server asks for at the next sign-in (null: none to accept). */
const mockAgreement: { doc: unknown } = { doc: null };

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts: { query?: { date?: string } } = {}) => {
        if (!(p in FIXTURES)) throw new ApiError("not_found", 404);
        const data = FIXTURES[p] as { date?: string; day?: object };
        const date = opts.query?.date;
        if (p === "/today" && date) {
          return { data: { ...data, date, day: { ...data.day, date } }, source: "network" };
        }
        return { data, source: "network", stale: false };
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({
      me: async () => ({ user: mockEmma, agreement: null }),
      logout: async () => undefined,
      settings: async () => null,
      favorites: async () => [],
      savedReadings: async () => [],
      // The Log in page's own request; with an Agreement waiting, it is still to accept.
      login: async () => ({
        user: mockEmma,
        agreement: mockAgreement.doc ? { required: true } : null,
      }),
      agreement: async () => mockAgreement.doc,
      agreementCheck: async () =>
        mockAgreement.doc
          ? { doc: mockAgreement.doc, state: "live" }
          : { doc: null, state: "absent" },
      savedAgreement: async () => null,
      acceptAgreement: async () => {
        mockAgreement.doc = null;
        return { agreement: { required: false } };
      },
      registrationToken: async () => null,
      deleteAccount: async () => undefined,
    }),
    getSession: () => ({ signedIn: async () => mockSession.signedIn, whose: async () => null }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.mock("expo-location", () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Location = require("expo-location") as {
  getForegroundPermissionsAsync: jest.Mock;
  requestForegroundPermissionsAsync: jest.Mock;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Notifications = require("expo-notifications") as {
  getPermissionsAsync: jest.Mock;
  requestPermissionsAsync: jest.Mock;
};

const APP = path.join(__dirname, "..", "app");
const UNDETERMINED = { granted: false, status: "undetermined", canAskAgain: true };
const DENIED = { granted: false, status: "denied", canAskAgain: false };
const GRANTED = { granted: true, status: "granted", canAskAgain: true };

/**
 * This device: by default a fresh install (nothing saved, the system never asked), signed
 * out, with Reduce Motion on (the landing is whole at once) and no screen reader. `saved` +
 * `kept` make it signed in (the account saved here and its sign-in in the Keychain); `reader`
 * runs VoiceOver or TalkBack.
 */
async function device({
  location = UNDETERMINED,
  notifications = UNDETERMINED,
  saved = null as typeof mockEmma | null,
  kept = false,
  firstEntryDone = false,
  still = true,
  reader = false,
} = {}) {
  mockSession.signedIn = kept;
  mockAgreement.doc = null;
  // The preset's own mock (spyOn would hand it back and keep what is set here): set for every
  // test, so none inherits another's screen reader.
  (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockImplementation(() =>
    Promise.resolve(reader),
  );
  Location.getForegroundPermissionsAsync.mockClear();
  Location.requestForegroundPermissionsAsync.mockClear();
  Location.getForegroundPermissionsAsync.mockResolvedValue(location);
  Location.requestForegroundPermissionsAsync.mockResolvedValue(DENIED);
  Notifications.getPermissionsAsync.mockResolvedValue(notifications);
  Notifications.requestPermissionsAsync.mockClear();
  Notifications.requestPermissionsAsync.mockResolvedValue(DENIED);
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(still);
  await act(async () => {
    resetGate();
    resetBootForTests();
    resetSplashForTests();
    useOnboarding.setState({ plan: null, step: null });
    // Stores save as they change: the device is emptied after, then the settings read again.
    await AsyncStorage.clear();
    await useSettings.persist.rehydrate();
    useAccount.setState({ user: saved, agreementRequired: false });
    if (firstEntryDone) useSettings.setState({ onboardingDone: true });
  });
  expect(useSettings.getState().onboardingDone).toBe(firstEntryDone);
}

/** The root stack's screens, by route name (under expo-router's own root). */
function rootStack(r: { getRouterState: () => unknown }): string[] {
  const root = r.getRouterState() as { routes: { state?: { routes: { name: string }[] } }[] };
  return (root.routes[0]?.state?.routes ?? []).map((x) => x.name);
}

/** What VoiceOver was told (announcements). */
function said(): string[] {
  const calls = [
    ...(AccessibilityInfo.announceForAccessibility as unknown as jest.Mock).mock.calls,
    ...((AccessibilityInfo as unknown as { announceForAccessibilityWithOptions: jest.Mock })
      .announceForAccessibilityWithOptions?.mock?.calls ?? []),
  ];
  return calls.map((c) => String(c[0]));
}

/** The entering's one accessible element (1.3.1, A2.2), and what it says. */
const DOORS = "The cathedral doors are opening.";
const DOORS_HINT = "Double-tap to skip.";
const WELCOME = "Welcome, Emma. You're logged in.";

/** Log in from the landing: the page slides in; the account is set; the page goes back. */
async function logIn(r: { getPathname(): string }) {
  await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
  await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
  await act(async () => useAccount.getState().setUser(mockEmma));
  // Nothing happens under the page: the doors wait for the landing.
  expect(useGate.getState().entered).toBe(false);
  expect(tabsShowing()).toBe(false);
  await act(async () => router.back());
}

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  jest
    .spyOn(
      AccessibilityInfo as unknown as { announceForAccessibilityWithOptions: () => void },
      "announceForAccessibilityWithOptions",
    )
    .mockImplementation(() => undefined);
});

afterEach(async () => {
  takeHeldLink();
  takeCodePage();
  jest.restoreAllMocks();
  // Leave the device as every other test expects it: the first entry done, signed out.
  await act(async () => {
    useSettings.setState({ onboardingDone: true });
    useAccount.setState({ user: null });
  });
  // renderRouter installs fake timers and leaves them on; the next test starts on real ones.
  jest.useRealTimers();
});

describe("the gate: who sees what", () => {
  it("signed in and through the doors: the tabs; anything else: the landing", () => {
    expect(gatePhase(false, false)).toBe("landing");
    expect(gatePhase(false, true)).toBe("landing");
    // Signed in on an account page: the landing stays until its entering is over.
    expect(gatePhase(true, false)).toBe("landing");
    expect(gatePhase(true, true)).toBe("in");
  });

  it("the landing stays under the tabs' cross-fade until the tabs are mounted", () => {
    expect(landingAllowed(true, true, false)).toBe(true);
    expect(landingAllowed(true, true, true)).toBe(false);
    expect(landingAllowed(false, false, true)).toBe(true);
  });

  it("a launch: the saved account and the Keychain agree, or the server is asked first", () => {
    expect(launchStep(true, true)).toBe("in");
    expect(launchStep(false, false)).toBe("landing");
    // An account saved here whose sign-in is gone, or a sign-in kept after a reinstall.
    expect(launchStep(true, false)).toBe("boot");
    expect(launchStep(false, true)).toBe("boot");
  });

  it("resolves a launch: signed in opens the tabs at once; a kept sign-in finds its account", async () => {
    let user: object | null = null;
    const sources = (saved: object | null, kept: boolean, found: object | null) => {
      user = saved;
      return {
        savedUser: () => user !== null,
        keptSignIn: async () => kept,
        boot: jest.fn(async () => {
          user = found;
        }),
      };
    };
    let s = sources(mockEmma, true, null);
    await resolveLaunch(s);
    expect(s.boot).not.toHaveBeenCalled();
    expect(useGate.getState()).toMatchObject({ resolved: true, entered: true });
    s = sources(null, true, mockEmma);
    await resolveLaunch(s);
    expect(s.boot).toHaveBeenCalledTimes(1);
    expect(useGate.getState().entered).toBe(true);
    s = sources(mockEmma, false, null);
    await resolveLaunch(s);
    expect(useGate.getState().entered).toBe(false);
    s = sources(null, false, null);
    await resolveLaunch(s);
    expect(s.boot).not.toHaveBeenCalled();
    expect(useGate.getState().entered).toBe(false);
    // A Keychain or a server that does not answer in time never holds the splash.
    const slow = {
      savedUser: () => false,
      keptSignIn: () => new Promise<boolean>((r) => setTimeout(() => r(true), 50)),
      boot: () => new Promise<void>(() => undefined),
    };
    await resolveLaunch(slow, { read: 10, boot: 10 });
    expect(useGate.getState()).toMatchObject({ resolved: true, entered: false });
    resetGate();
  });

  it("signed out, the account pages slide in from the right with Back; inside, the 1.1 modal", () => {
    expect(accountPresentation(false, false, "ios")).toEqual({
      presentation: "card",
      gestureEnabled: true,
      animation: "slide_from_right",
    });
    expect(accountPresentation(false, true, "android")).toMatchObject({ animation: "fade" });
    expect(accountPresentation(true, false, "ios")).toEqual({ presentation: "modal" });
    expect(accountPresentation(true, false, "android")).toEqual({
      presentation: "modal",
      animation: "slide_from_bottom",
    });
  });

  it("an account page keeps the presentation and header it was opened with, signed out under it", async () => {
    const seen = new Map<string, AccountPresentation>();
    const sheet = accountPresentation(true, false, "ios");
    expect(keptPresentation(seen, "account-1", sheet)).toBe(sheet);
    // Signed out while the sheet is on screen: it stays a sheet until it is dismissed...
    expect(keptPresentation(seen, "account-1", accountPresentation(false, false, "ios"))).toBe(
      sheet,
    );
    // ...and the next time the group opens, it is a page of the landing.
    expect(keptPresentation(seen, "account-2", accountPresentation(false, false, "ios"))).toEqual(
      expect.objectContaining({ presentation: "card" }),
    );
    signedInForTests();
    const { result } = await renderHook(() => useAccountHeader());
    expect(result.current).toBe("modal");
    await act(async () => useAccount.setState({ user: null }));
    expect(result.current).toBe("modal");
    resetGate();
  });
});

describe("the plan: which first-entry pre-alerts this device needs", () => {
  const sources = (o: Partial<PlanSources> = {}): PlanSources => ({
    location: async () => "undetermined",
    notifications: async () => "undetermined",
    os: "ios",
    osVersion: 0,
    ...o,
  });
  const all: OnboardingPlan = { location: true, notifications: true };

  it("a fresh iPhone: location, then notifications", async () => {
    expect(await readPlan(sources())).toEqual(all);
    expect(stepsOf(all)).toEqual(["location", "notifications"]);
  });

  it("an answered permission is never asked again", async () => {
    expect(
      await readPlan(
        sources({ location: async () => "denied", notifications: async () => "granted" }),
      ),
    ).toEqual({ location: false, notifications: false });
  });

  it("Android 12 and below have no notification prompt; Android 13 and later do", async () => {
    expect((await readPlan(sources({ os: "android", osVersion: 32 }))).notifications).toBe(false);
    expect((await readPlan(sources({ os: "android", osVersion: 33 }))).notifications).toBe(true);
    expect((await readPlan(sources({ os: "android", osVersion: 35 }))).location).toBe(true);
  });

  it("an answer that does not come in time, or fails, counts as never asked", async () => {
    const never = () => new Promise<never>(() => undefined);
    const plan = await readPlan(
      sources({
        location: never,
        notifications: async () => {
          throw new Error("unavailable");
        },
      }),
      20,
    );
    expect(plan).toEqual(all);
  });

  it("a step already answered here is never asked again (a relaunch in the middle)", async () => {
    expect(await readPlan(sources({ answered: ["location"] }))).toEqual({
      ...all,
      location: false,
    });
    expect(
      await readPlan(sources({ os: "android", osVersion: 35, answered: ["notifications"] })),
    ).toEqual({ ...all, notifications: false });
  });

  it("Android 13+ calls a notification permission it never asked for denied: it counts as not asked", () => {
    const neverAsked = { granted: false, status: "denied", canAskAgain: true };
    expect(notificationState(neverAsked, "android", 35)).toBe("undetermined");
    expect(notificationState({ ...neverAsked, canAskAgain: false }, "android", 35)).toBe("denied");
    expect(notificationState(GRANTED, "android", 35)).toBe("granted");
    // iOS (and Android 12, which never prompts) say what they mean.
    expect(notificationState(neverAsked, "ios", 0)).toBe("denied");
    expect(notificationState(UNDETERMINED, "ios", 0)).toBe("undetermined");
    expect(notificationState(neverAsked, "android", 32)).toBe("denied");
  });

  it("reads expo's answers as one word", () => {
    expect(permissionState(UNDETERMINED)).toBe("undetermined");
    expect(permissionState(DENIED)).toBe("denied");
    expect(permissionState(GRANTED)).toBe("granted");
    // iOS provisional notifications count as answered.
    expect(permissionState({ granted: false, status: "undetermined", ios: { status: 3 } })).toBe(
      "granted",
    );
    expect(permissionState(undefined)).toBe("unknown");
    expect(permissionState({ status: 7 })).toBe("unknown");
  });

  it("steps go in order, each answers once, and the last one ends the first entry", async () => {
    await act(async () => useSettings.setState({ onboardingAnswered: [] }));
    const plan = { location: false, notifications: true };
    expect(nextStep(plan, null)).toBe("notifications");
    expect(nextStep(plan, "notifications")).toBeNull();
    expect(nextStep(all, "location")).toBe("notifications");
    await act(async () => useSettings.setState({ onboardingDone: false }));
    await act(async () => useOnboarding.getState().begin(all));
    expect(useOnboarding.getState().step).toBe("location");
    // A late second answer from another step changes nothing.
    await act(async () => useOnboarding.getState().advance("notifications"));
    expect(useOnboarding.getState().step).toBe("location");
    await act(async () => useOnboarding.getState().advance("location"));
    await act(async () => useOnboarding.getState().advance("location"));
    expect(useOnboarding.getState().step).toBe("notifications");
    await act(async () => useOnboarding.getState().advance("notifications"));
    expect(useOnboarding.getState().step).toBeNull();
    expect(useSettings.getState().onboardingDone).toBe(true);
    // Each answered step is kept on this device.
    expect(useSettings.getState().onboardingAnswered).toEqual(["location", "notifications"]);
    // With nothing left to ask, it ends at once.
    await act(async () => useSettings.setState({ onboardingDone: false }));
    await act(async () =>
      useOnboarding.getState().begin({ location: false, notifications: false }),
    );
    expect(useOnboarding.getState().step).toBeNull();
    expect(useSettings.getState().onboardingDone).toBe(true);
  });
});

describe("an upgrade from 1.0 or 1.1 never sees the first-entry pre-alerts", () => {
  it("the 1.0 stores are the ones 1.0 keeps", () => {
    expect([...V1_STORE_KEYS].sort()).toEqual(
      [
        FAVORITES_STORAGE_KEY,
        REMINDERS_STORAGE_KEY,
        ACCOUNT_STORAGE_KEY,
        "viafidei-downloads",
      ].sort(),
    );
    const downloads = fs.readFileSync(path.join(__dirname, "../src/offline/downloads.ts"), "utf8");
    expect(downloads).toContain('name: "viafidei-downloads"');
  });

  /** The device holds only `saved`; the settings are then read as at a launch. */
  async function launchWith(saved: Record<string, string>) {
    await act(async () => {
      useSettings.setState({ onboardingDone: false, appearance: "light" });
      await AsyncStorage.clear();
      for (const [key, value] of Object.entries(saved)) await AsyncStorage.setItem(key, value);
      await useSettings.persist.rehydrate();
    });
  }

  it.each([...V1_STORE_KEYS])("1.0's %s alone marks the upgrade", async (key) => {
    const v1 = JSON.stringify({ state: {}, version: 1 });
    await AsyncStorage.clear();
    await AsyncStorage.setItem(key, v1);
    const raw = await readSettings(SETTINGS_STORAGE_KEY);
    const stored = JSON.parse(String(raw)) as { state: object; version: number };
    expect(stored.version).toBeLessThan(3);
    expect(migrateSettings(stored.state, stored.version).onboardingDone).toBe(true);
    await launchWith({ [key]: v1 });
    expect(useSettings.getState().onboardingDone).toBe(true);
  });

  it("1.0's own settings mark it too; a fresh install has nothing", async () => {
    await AsyncStorage.clear();
    expect(await readSettings(SETTINGS_STORAGE_KEY)).toBeNull();
    await launchWith({});
    expect(useSettings.getState().onboardingDone).toBe(false);
    await launchWith({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ state: { appearance: "dark" }, version: 2 }),
    });
    expect(useSettings.getState()).toMatchObject({ appearance: "dark", onboardingDone: true });
  });
});

describe("a fresh install quit before it is signed in", () => {
  /** A launch: the settings are read again from what the device holds; nothing else changes. */
  const relaunch = () =>
    act(async () => {
      await useSettings.persist.rehydrate();
    });

  it("keeps its first entry to do, in the device's look, however often it is quit", async () => {
    await act(async () => {
      await AsyncStorage.clear();
    });
    // The first launch: nothing saved.
    await relaunch();
    expect(useSettings.getState()).toMatchObject({ onboardingDone: false, appearance: "system" });
    // Before any setting changes, the reminders save the time zone they scheduled in (as
    // startReminders does at every launch); then the app is quit on the location step.
    await act(async () => {
      useReminders.getState().setScheduledTz("America/Chicago");
      await Promise.resolve();
    });
    expect(await AsyncStorage.getItem(REMINDERS_STORAGE_KEY)).not.toBeNull();
    expect(await AsyncStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();
    await relaunch();
    expect(useSettings.getState()).toMatchObject({ onboardingDone: false, appearance: "system" });
    // Again, once the other stores 1.0 also kept hold something of this install's.
    await act(async () => {
      await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify({ state: {}, version: 1 }));
      await AsyncStorage.setItem("viafidei-downloads", JSON.stringify({ state: {}, version: 1 }));
      await AsyncStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify({ state: {}, version: 1 }));
    });
    await relaunch();
    expect(useSettings.getState()).toMatchObject({ onboardingDone: false, appearance: "system" });
    // A step answered before a quit stays answered; the flow is still not over.
    await act(async () => useSettings.getState().markOnboardingAnswered("location"));
    await relaunch();
    expect(useSettings.getState()).toMatchObject({
      onboardingDone: false,
      onboardingAnswered: ["location"],
      appearance: "system",
    });
  });

  it("a fresh install signed out opens on the landing, however often it is quit", async () => {
    await device();
    await act(async () => {
      useReminders.getState().setScheduledTz("America/Chicago");
      await Promise.resolve();
    });
    await relaunch();
    const r = await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(r.getPathname()).toBe("/landing");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(useSettings.getState().onboardingDone).toBe(false);
  });
});

describe("the sign-in wall, on the app", () => {
  it("signed out: the landing and only the landing (Via Fidei, the cathedral, Log in, Create account)", async () => {
    await device();
    const r = await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(r.getPathname()).toBe("/landing");
    // Log in across the bottom, Create account under it; nothing else to press.
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
      "Log in",
      "Create account",
    ]);
    // The heading is one element named "Via Fidei" (the wordmark is never spelled out).
    expect(screen.getAllByRole("header")).toHaveLength(1);
    expect(screen.queryByText("V")).toBeNull();
    // No tagline, no "Continue without an account".
    expect(screen.queryByText("The Way of Faith")).toBeNull();
    expect(screen.queryByText("Continue without an account")).toBeNull();
    // The cathedral is drawn but hidden from VoiceOver and TalkBack.
    expect(screen.queryByTestId("cathedral")).toBeNull();
    expect(screen.getByTestId("cathedral", { includeHiddenElements: true })).toBeTruthy();
    // At rest it is the line drawing, in the theme's ink (1.3); the owner's picture, its doors
    // and the light behind them wait for the entering, as does the night shade.
    const look = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);
    expect(look("cathedral-drawing")).toMatchObject({ tintColor: "#111111", opacity: 0.88 });
    expect(look("cathedral-picture").opacity).toBe(0);
    expect(look("cathedral-light").opacity).toBe(0);
    expect(look("cathedral-bloom").opacity).toBe(0);
    for (const side of ["left", "right"]) {
      expect(look(`cathedral-door-${side}`).transform).toContainEqual({ rotateY: "0deg" });
      // Each leaf turns inside a flat frame of its own that stays a real view: beside the
      // picture, iOS sorted the turning leaf by depth behind the picture's plane and it vanished
      // (and the light flickered); seen on the simulator, 1.3.
      const frame = screen.getByTestId(`cathedral-door-${side}-frame`, {
        includeHiddenElements: true,
      });
      expect(frame.props.collapsable).toBe(false);
      expect(StyleSheet.flatten(frame.props.style).transform).toBeUndefined();
      const leaf = screen.getByTestId(`cathedral-door-${side}`, { includeHiddenElements: true });
      expect(leaf.parent).toBe(frame);
    }
    expect(screen.queryByTestId("landing-night-shade", { includeHiddenElements: true })).toBeNull();
    expect(
      screen.queryByTestId("landing-letter-turn-0", { includeHiddenElements: true }),
    ).toBeNull();
    // The tabs are not mounted under it; any address leads back here.
    expect(screen.queryByRole("tab")).toBeNull();
    expect(tabsShowing()).toBe(false);
    await act(async () => router.push("/profile"));
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(tabsShowing()).toBe(false);
  });

  it("a launch signed out starts where the splash ends; the splash goes once that frame is drawn", async () => {
    await device({ still: false });
    const timing = jest.spyOn(Animated, "timing");
    // The opening's first beat: the crucifix holds while the splash's ivory gives way.
    const firstBeat = [expect.anything(), expect.objectContaining({ ...OPENING.mark, toValue: 1 })];
    await renderRouter(APP, { initialUrl: "/" });
    const heading = await screen.findByRole("header", { name: "Via Fidei" });
    const look = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);
    // The crucifix is already there at the splash's size (the image laid out at that size)...
    const mark = look("landing-mark");
    expect(mark.opacity).toBe(1);
    // ...its box laid out at the splash's size and drawn at scale 1, never enlarged (an
    // enlarged small box is painted soft).
    expect((mark.transform as Record<string, number>[]).some((t) => "scale" in t)).toBe(false);
    const art = look("landing-mark-art");
    expect(art.height).toBeCloseTo(SPLASH.markHeight, 5);
    expect(art.height / MARK_START_SCALE).toBeCloseTo(mark.height as number, 5);
    const scale = (art.transform as Record<string, number>[]).find((t) => "scale" in t)!.scale;
    expect(scale).toBe(1);
    // ...on the splash's ivory (in dark mode too), which gives way to the page as it holds.
    expect(look("landing-splash-ground")).toMatchObject({
      backgroundColor: SPLASH.ground,
      opacity: 1,
    });
    // The splash stays until the landing has drawn that first frame; nothing moves under it.
    expect(splashUp()).toBe(true);
    expect(timing).not.toHaveBeenCalledWith(...firstBeat);
    await act(async () => {
      fireEvent(heading, "layout", {
        nativeEvent: { layout: { x: 81, y: 83, width: 229, height: 60 } },
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(40);
    });
    expect(splashUp()).toBe(false);
    // Then the opening plays: the ivory gives way, the buttons come at its end.
    expect(await screen.findByRole("button", { name: "Log in" }, { timeout: 5000 })).toBeTruthy();
    expect(timing).toHaveBeenCalledWith(...firstBeat);
  });

  it("the splash never waits for the landing more than a second", async () => {
    await device({ still: false });
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(splashUp()).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_HAND_OFF_MAX_MS);
    });
    expect(splashUp()).toBe(false);
  });

  it("with Reduce Motion, the splash's crucifix cross-fades to the landing, whole", async () => {
    await device();
    const timing = jest.spyOn(Animated, "timing");
    const crossFade = [
      expect.anything(),
      expect.objectContaining({ toValue: 0, duration: STILL_FADE_MS }),
    ];
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    const cover = () =>
      StyleSheet.flatten(
        screen.getByTestId("landing-splash-cover", { includeHiddenElements: true }).props.style,
      );
    // Drawn again over the landing (which is already whole) while the splash is up...
    expect(cover()).toMatchObject({ backgroundColor: SPLASH.ground, opacity: 1 });
    expect(timing).not.toHaveBeenCalledWith(...crossFade);
    // ...it fades once the splash has gone.
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_HAND_OFF_MAX_MS);
    });
    expect(splashUp()).toBe(false);
    expect(timing).toHaveBeenCalledWith(...crossFade);
  });

  it("VoiceOver and TalkBack land on the heading", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await device();
    await renderRouter(APP, { initialUrl: "/" });
    const heading = await screen.findByRole("header", { name: "Via Fidei" });
    await waitFor(() => expect(focus).toHaveBeenCalledWith(expect.anything(), "focus"));
    expect(heading).toBeTruthy();
  });

  it("Log in and Create account open as pages with Back; Back returns to the landing", async () => {
    await device();
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    expect(await screen.findByRole("header", { name: "Log in" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    // Forgot password is reachable from it.
    expect(screen.getByRole("button", { name: "Forgot password?" })).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(r.getPathname()).toBe("/landing");
    await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-up"));
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(useGate.getState().entered).toBe(false);
  });

  it("Back from Log in or Create account puts the screen reader on that button again (F31)", async () => {
    await device();
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const r = await renderRouter(APP, { initialUrl: "/" });
    const focusedLabel = () =>
      (focus.mock.calls.at(-1)?.[0] as { props?: { accessibilityLabel?: string } } | undefined)
        ?.props?.accessibilityLabel;
    // The first arrival: the heading.
    await screen.findByRole("header", { name: "Via Fidei" });
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(focusedLabel()).toBe("Via Fidei");
    for (const [button, path] of [
      ["Log in", "/account/sign-in"],
      ["Create account", "/account/sign-up"],
    ] as const) {
      await fireEvent.press(screen.getByRole("button", { name: button }));
      await waitFor(() => expect(r.getPathname()).toBe(path));
      focus.mockClear();
      await act(async () => router.back());
      await waitFor(() => expect(r.getPathname()).toBe("/landing"));
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(focusedLabel()).toBe(button);
    }
  });

  it("with a screen reader, the first pre-alert waits until the welcome has been heard (F32)", async () => {
    await device({ notifications: GRANTED });
    // The preset's own mocks (spyOn would return them and keep what is set here): undone at
    // the end so the next tests run without a screen reader.
    const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
    const listen = AccessibilityInfo.addEventListener as unknown as jest.Mock;
    let finished: ((e: { announcement: string; success: boolean }) => void) | null = null;
    reader.mockImplementation(() => Promise.resolve(true));
    listen.mockImplementation((event: string, handler: never) => {
      if (event === "announcementFinished") finished = handler;
      return { remove: () => undefined };
    });
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      await logIn(r);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 3000 });
      await waitFor(() => expect(said()).toContain("Welcome, Emma. You're logged in."), {
        timeout: 3000,
      });
      // Queued behind the main page's heading, it has not been spoken through yet.
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(screen.queryByTestId("first-entry")).toBeNull();
      await act(async () => {
        finished?.({ announcement: "Welcome, Emma. You're logged in.", success: true });
      });
      expect(
        await screen.findByRole("header", { name: "Find parishes near you" }, { timeout: 3000 }),
      ).toBeTruthy();
    } finally {
      reader.mockImplementation(() => Promise.resolve(false));
      listen.mockImplementation(() => ({ remove: jest.fn() }));
    }
  });

  it("a sign-in goes back to the landing, through the doors, and into the tabs; the welcome is said", async () => {
    await device({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 3000 });
    expect(r.getPathname()).toBe("/");
    expect(r.getSegments()[0]).toBe("(tabs)");
    expect(screen.queryByTestId("landing")).toBeNull();
    await waitFor(() => expect(said()).toContain("Welcome, Emma. You're logged in."), {
      timeout: 3000,
    });
    // Both permissions were already answered on this device: nothing is asked.
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(screen.queryByTestId("first-entry")).toBeNull();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("with motion: the opening plays (a tap skips it), then the entering, then the tabs", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false });
    const r = await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    // The buttons are not in the tree (nor touchable) until they show.
    expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
    await fireEvent.press(screen.getByTestId("landing-skip", { includeHiddenElements: true }));
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
    const timing = jest.spyOn(Animated, "timing");
    await logIn(r);
    // The entering: the buttons leave the tree; its one element is the doors, over the whole
    // page, and a tap anywhere skips to the end.
    const skip = await screen.findByRole("button", { name: DOORS });
    expect(StyleSheet.flatten(skip.props.style)).toMatchObject({
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
    });
    expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
    expect(tabsShowing()).toBe(false);
    // Every beat plays, on the native driver.
    await waitFor(() =>
      expect(timing).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ ...ENTERING.zoom, useNativeDriver: true }),
      ),
    );
    for (const beat of Object.values(ENTERING)) {
      expect(timing).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ ...beat, useNativeDriver: true }),
      );
    }
    // The lockup stays legible over the night picture: the shade at the top, and each letter
    // again in the paper's colour over it (hidden from VoiceOver: the heading is "Via Fidei").
    expect(screen.getByTestId("landing-night-shade", { includeHiddenElements: true })).toBeTruthy();
    expect(
      screen.getByTestId("landing-letter-turn-0", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId("landing-letter-turn-0")).toBeNull();
    const v = screen.getAllByText("V", { includeHiddenElements: true });
    expect(v.map((letter) => StyleSheet.flatten(letter.props.style).color)).toEqual([
      "#111111",
      "#FBF8F1",
    ]);
    // No letter is ever cut to "…" (on Android the paper copy of the E was: "VIA FID…I"):
    // both copies of every letter clip instead.
    for (const letter of ["V", "I", "A", "F", "D", "E"]) {
      for (const copy of screen.getAllByText(letter, { includeHiddenElements: true })) {
        expect(copy.props.ellipsizeMode).toBe("clip");
      }
    }
    expect(screen.getAllByText("E", { includeHiddenElements: true })).toHaveLength(2);
    await fireEvent.press(skip);
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 3000 });
    expect(r.getPathname()).toBe("/");
  });

  it("signed out again during the entering: the landing comes back whole, with its buttons", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(
      await screen.findByTestId("landing-skip", { includeHiddenElements: true }),
    );
    await logIn(r);
    expect(await screen.findByRole("button", { name: DOORS })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
    // The server refuses the new sign-in at once.
    await act(async () => useAccount.setState({ user: null }));
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByTestId("landing-doors", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
    // The heading is back for the screen reader.
    expect(screen.getByRole("header", { name: "Via Fidei" })).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(r.getPathname()).toBe("/landing");
    expect(useGate.getState().entered).toBe(false);
    expect(tabsShowing()).toBe(false);
  });

  it("the entering, left to play, ends in the tabs", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(
      await screen.findByTestId("landing-skip", { includeHiddenElements: true }),
    );
    await logIn(r);
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 6000 });
    expect(r.getPathname()).toBe("/");
  }, 10000);

  it("the first entry on a fresh device: the two pre-alerts over the tabs, then never again", async () => {
    await device();
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    expect(
      await screen.findByRole("header", { name: "Find parishes near you" }, { timeout: 3000 }),
    ).toBeTruthy();
    // The tabs are mounted under it, hidden from the screen reader: one button, Continue.
    expect(tabsShowing()).toBe(true);
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
      "Continue",
    ]);
    expect(
      screen.getByText(
        "When you tap “Parishes near me” or “Use my location”, Via Fidei sends your approximate location (about 1 km) to find parishes near you. It is not linked to your account.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("You can change this later in your device's Settings.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1),
    );
    expect(
      await screen.findByRole("header", { name: "Daily readings and reminders" }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(Notifications.requestPermissionsAsync).toHaveBeenCalledWith({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      }),
    );
    await waitFor(() => expect(screen.queryByTestId("first-entry")).toBeNull());
    expect(useSettings.getState().onboardingDone).toBe(true);
    // Out and in again: straight to the tabs.
    await act(async () => {
      await signOut();
    });
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    await logIn(r);
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 3000 });
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(screen.queryByTestId("first-entry")).toBeNull();
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  }, 15000);

  it("the escape gesture (or Android Back) moves past a pre-alert without the system's alert", async () => {
    await device({ notifications: GRANTED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    await screen.findByRole("header", { name: "Find parishes near you" }, { timeout: 3000 });
    await fireEvent(screen.getByTestId("first-entry"), "accessibilityEscape");
    await waitFor(() => expect(screen.queryByTestId("first-entry")).toBeNull());
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(useSettings.getState()).toMatchObject({
      onboardingDone: true,
      onboardingAnswered: ["location"],
    });
  });

  it("a launch signed in opens the tabs at once: no landing, no animation", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    expect(r.getPathname()).toBe("/");
    expect(screen.queryByTestId("landing", { includeHiddenElements: true })).toBeNull();
    // The splash went as soon as the launch was resolved.
    expect(splashUp()).toBe(false);
  });

  it("a saved account whose sign-in is gone opens on the landing", async () => {
    await device({ saved: mockEmma, kept: false, firstEntryDone: true });
    const r = await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(r.getPathname()).toBe("/landing");
    expect(useAccount.getState().user).toBeNull();
  });

  /**
   * 1.4: the landing itself says what happened to the login, above Log in, and the screen
   * reader says it once (farewell.test.tsx has the details).
   */
  async function landingSays(key: "account.deleted" | "account.signedOut", earlier: number) {
    const text = translate("en", key);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByTestId("landing-farewell").props.children).toBe(text);
    await waitFor(() => expect(said().slice(earlier)).toContain(text), { timeout: 3000 });
    expect(
      said()
        .slice(earlier)
        .filter((s) => s === text),
    ).toHaveLength(1);
  }

  it("Delete account used as a member would (password, Delete): the landing alone; the outcome said", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false });
    const earlier = said().length;
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    await act(async () => {
      router.push("/account/delete");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/account/delete"));
    const field = await screen.findByLabelText(translate("en", "site:account.delete.password"));
    await fireEvent.changeText(field, "a-password");
    await fireEvent.press(
      screen.getByRole("button", { name: translate("en", "site:account.delete.submit") }),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(rootStack(r)).toEqual(["landing"]);
    expect(useAccount.getState().user).toBeNull();
    await fireEvent.press(screen.getByTestId("landing-skip", { includeHiddenElements: true }));
    await landingSays("account.deleted", earlier);
  });

  it("Delete account from the landing's Agreement (signed in, before the doors): back to the landing", async () => {
    await device({ location: DENIED, notifications: DENIED });
    const earlier = said().length;
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    // Signed in, the Agreement waiting; its "Delete instead" opens Delete account as a page.
    await act(async () => useAccount.getState().setUser(mockEmma, { required: true }));
    await act(async () => {
      router.push("/account/delete");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/account/delete"));
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    const field = await screen.findByLabelText(translate("en", "site:account.delete.password"));
    await fireEvent.changeText(field, "a-password");
    await fireEvent.press(
      screen.getByRole("button", { name: translate("en", "site:account.delete.submit") }),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(rootStack(r)).toEqual(["landing"]);
    expect(useAccount.getState().user).toBeNull();
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    await landingSays("account.deleted", earlier);
  });

  it("after Create account: the doors and the welcome first, then the code page as Profile's modal", async () => {
    await device({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Create account" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-up"));
    // What the page does once the account is made (sign-up.test.tsx): the account is set, the
    // code page is held, the page goes back to the landing.
    await act(async () => useAccount.getState().setUser({ ...mockEmma, emailVerified: false }));
    holdCodePage(true);
    await act(async () => router.back());
    await waitFor(() => expect(r.getPathname()).toBe("/account/verify-email"), {
      timeout: 4000,
    });
    expect(tabsShowing()).toBe(true);
    await waitFor(() => expect(said()).toContain("Welcome, Emma. You're logged in."), {
      timeout: 3000,
    });
    // Over the tabs, with Close (Not now goes on into the app).
    expect(await screen.findByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("Log out pressed in Profile: the landing alone; the outcome said", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false });
    const earlier = said().length;
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    await act(async () => {
      router.navigate("/profile");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await fireEvent.press(await screen.findByTestId("account-sign-out"));
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(rootStack(r)).toEqual(["landing"]);
    expect(useAccount.getState().user).toBeNull();
    await fireEvent.press(screen.getByTestId("landing-skip", { includeHiddenElements: true }));
    await landingSays("account.signedOut", earlier);
  });

  it("other suites can open the app signed in, on the tabs (signedInForTests)", async () => {
    await device({ firstEntryDone: true });
    signedInForTests();
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    expect(r.getPathname()).toBe("/");
    expect(screen.queryByTestId("landing")).toBeNull();
  });

  it("Log out in Profile ends on the landing alone, which plays its opening", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    await act(async () => {
      router.navigate("/profile");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await act(async () => {
      await signOut();
    });
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(rootStack(r)).toEqual(["landing"]);
    expect(screen.queryByTestId("native-tabs")).toBeNull();
    expect(tabsShowing()).toBe(false);
    expect(useGate.getState().entered).toBe(false);
    // The opening plays (no splash to start from: the crucifix appears, on the page's paper);
    // the buttons come at its end.
    expect(screen.getByTestId("landing-skip", { includeHiddenElements: true })).toBeTruthy();
    expect(
      screen.queryByTestId("landing-splash-ground", { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
    expect(await screen.findByRole("button", { name: "Log in" }, { timeout: 5000 })).toBeTruthy();
  });

  it("Delete account, from its page over the tabs, ends on the landing alone", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    await act(async () => {
      router.push("/account/delete");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/account/delete"));
    let showing: boolean | null = null;
    await act(async () => {
      await deleteAccount("a-password");
      // The tabs are going from that moment: a link that arrives now waits for the next ones.
      showing = tabsShowing();
    });
    expect(showing).toBe(false);
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    // The guard took the tabs; the gate took the account page that stood over them.
    expect(rootStack(r)).toEqual(["landing"]);
    expect(screen.queryByTestId("native-tabs")).toBeNull();
    expect(screen.getByTestId("landing-skip", { includeHiddenElements: true })).toBeTruthy();
    expect(useAccount.getState().user).toBeNull();
  });

  it("signed out from inside with Reduce Motion: the landing fades in, whole, its heading named", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true });
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    await act(async () => {
      router.push("/(tabs)/(profile)/profile/settings/name");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings/name"));
    await act(async () => {
      await signOut();
    });
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(rootStack(r)).toEqual(["landing"]);
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
    await waitFor(() => expect(focus).toHaveBeenCalledWith(expect.anything(), "focus"));
  });

  it("a content link that arrives signed out waits, then opens in its tab after the entry", async () => {
    await device({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "https://etviafidei.com/prayers/hail-mary" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(r.getPathname()).toBe("/landing");
    await logIn(r);
    await waitFor(() => expect(r.getPathname()).toContain("hail-mary"), { timeout: 4000 });
    expect(r.getSegments()[0]).toBe("(tabs)");
  });
});

describe("1.3.1 A2: the entering after every sign-in, a screen reader running too", () => {
  const AGREEMENT_DOC = {
    version: "2026-12-01",
    sha256: "a".repeat(64),
    locale: "en",
    screen: { title: "Via Fidei Agreement", englishShown: null },
  };

  /** How often a beat was played (Animated.timing with its delay and duration). */
  function played(timing: jest.SpyInstance, beat: Beat): number {
    return timing.mock.calls.filter(
      ([, c]: [unknown, { delay?: number; duration?: number }]) =>
        c.delay === beat.delay && c.duration === beat.duration,
    ).length;
  }

  /** A decorative part's own style (the cathedral is hidden from screen readers). */
  const look = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

  /** What the screen reader was put on, by label, in order. */
  function focused(focus: jest.SpyInstance): (string | undefined)[] {
    return focus.mock.calls
      .filter(([, kind]) => kind === "focus")
      .map(
        ([node]) =>
          (node as { props?: { accessibilityLabel?: string } } | null)?.props?.accessibilityLabel,
      );
  }

  /** Logs in on the Log in page itself, as a member does. */
  async function signInOnThePage(r: { getPathname(): string }) {
    await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    await fireEvent.changeText(screen.getByTestId("sign-in-email"), mockEmma.email);
    await fireEvent.changeText(screen.getByTestId("sign-in-password"), "a-password");
    await fireEvent.press(screen.getByTestId("sign-in-submit"));
  }

  /**
   * Listeners kept the way the system keeps them (the preset's mocks never forget one): who
   * listens to `mock` for `event` now, and a way to tell them all something.
   */
  function listeners<T>(mock: unknown, event: string) {
    const fn = mock as jest.Mock;
    const now = new Set<(value: T) => void>();
    const before = fn.getMockImplementation();
    fn.mockImplementation((name: string, handler: (value: T) => void) => {
      if (name === event) now.add(handler);
      return { remove: () => now.delete(handler) };
    });
    return {
      tell: (value: T) =>
        act(async () => {
          [...now].forEach((l) => l(value));
        }),
      undo: () => fn.mockImplementation(before ?? (() => ({ remove: jest.fn() }))),
    };
  }

  /** The app's state as the system reports it (A2.5). */
  function appState() {
    const app = AppState as unknown as { currentState: unknown };
    const before = app.currentState;
    const change = listeners<string>(AppState.addEventListener, "change");
    return {
      set: (state: string) => {
        app.currentState = state;
        return change.tell(state);
      },
      undo: () => {
        change.undo();
        app.currentState = before;
      },
    };
  }

  it("A2.1 every sign-in plays it: the first on this device, after Profile's Sign out, through the Agreement, and a new account", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const timing = jest.spyOn(Animated, "timing");
    const r = await renderRouter(APP, { initialUrl: "/" });
    let entered = 0;
    const throughTheDoors = async () => {
      expect(await screen.findByRole("button", { name: DOORS }, { timeout: 3000 })).toBeTruthy();
      entered += 1;
      expect(played(timing, ENTERING.zoom)).toBe(entered);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 6000 });
      await waitFor(() => expect(r.getPathname()).toBe("/"));
    };
    const signOutInProfile = async () => {
      await act(async () => {
        router.navigate("/profile");
      });
      await waitFor(() => expect(r.getPathname()).toBe("/profile"));
      await fireEvent.press(await screen.findByTestId("account-sign-out"));
      await waitFor(() => expect(r.getPathname()).toBe("/landing"));
      expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    };
    // The first sign-in on this device, on the Log in page.
    await signInOnThePage(r);
    await throughTheDoors();
    // Profile → Sign out → the landing → Log in: through the doors again.
    await signOutInProfile();
    await signInOnThePage(r);
    await throughTheDoors();
    // A sign-in with the Agreement to accept first: the doors once it is accepted.
    await signOutInProfile();
    mockAgreement.doc = AGREEMENT_DOC;
    await signInOnThePage(r);
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await fireEvent.press(await screen.findByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("agreement-submit"));
    await throughTheDoors();
    // A new account, made with its Agreement: what the page does once it is made
    // (sign-up.test.tsx): the account is set and the page goes back to the landing.
    await signOutInProfile();
    await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-up"));
    await act(async () => useAccount.getState().setUser(mockEmma, null));
    await act(async () => router.back());
    await throughTheDoors();
  }, 60000);

  it("A2.1 a launch already signed in plays none of it (a screen reader running)", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false, reader: true });
    const earlier = said().length;
    const timing = jest.spyOn(Animated, "timing");
    const r = await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(tabsShowing()).toBe(true));
    expect(r.getPathname()).toBe("/");
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByTestId("landing", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByRole("button", { name: DOORS })).toBeNull();
    for (const beat of [ENTERING.colour, ENTERING.zoom, ENTERING.doors, ENTERING.bloom]) {
      expect(played(timing, beat)).toBe(0);
    }
    expect(said().slice(earlier)).not.toContain(WELCOME);
  });

  it("A2.2 VoiceOver or TalkBack, Reduce Motion off: the full entering; the doors, its one element, take the screen reader; double-tap skips; the welcome once", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const earlier = said().length;
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const timing = jest.spyOn(Animated, "timing");
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    const doors = await screen.findByRole("button", { name: DOORS });
    expect(doors.props.accessibilityHint).toBe(DOORS_HINT);
    // The one element the screen reader meets: no heading, no Log in, the art hidden.
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("header")).toBeNull();
    expect(screen.queryByTestId("cathedral")).toBeNull();
    expect(screen.getByTestId("cathedral", { includeHiddenElements: true })).toBeTruthy();
    // It takes the screen reader as the doors begin.
    await waitFor(() => expect(focused(focus).at(-1)).toBe(DOORS));
    // Exactly as for sighted people: every beat, on the native driver, the lockup kept legible.
    for (const beat of Object.values(ENTERING)) {
      expect(timing).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ ...beat, useNativeDriver: true }),
      );
    }
    expect(screen.getByTestId("landing-night-shade", { includeHiddenElements: true })).toBeTruthy();
    // The whole picture comes in (its sky, its cobbles) for the zoom to spread over the screen:
    // nothing clips it, and its own edges melt into the paper.
    expect(look("cathedral-window").overflow).toBe("visible");
    expect(look("cathedral-feather")).toMatchObject({ left: 0, top: 0 });
    // Double-tap: straight to the end, the tabs' heading next, the welcome said once.
    focus.mockClear();
    await fireEvent.press(doors);
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 1500 });
    expect(r.getPathname()).toBe("/");
    await waitFor(() => expect(said().slice(earlier)).toContain(WELCOME), { timeout: 3000 });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(
      said()
        .slice(earlier)
        .filter((s) => s === WELCOME),
    ).toHaveLength(1);
    expect(focused(focus)).not.toContain(DOORS);
    const tabsHeading = focus.mock.calls.find(([, kind]) => kind === "focus")?.[0] as unknown as {
      props: { accessibilityRole?: string };
    };
    expect(tabsHeading.props.accessibilityRole).toBe("header");
  });

  it.each([
    ["the magic tap (iOS)", "magicTap"],
    ["the escape gesture (iOS)", "escape"],
    ["Android's Back (TalkBack)", "back"],
  ] as const)("A2.2 %s skips the entering to its end", async (_, how) => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const back = jest.spyOn(BackHandler, "addEventListener");
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    const doors = await screen.findByRole("button", { name: DOORS });
    expect(tabsShowing()).toBe(false);
    if (how === "magicTap") {
      // What lets iOS hand the tap to the view (patches/react-native+0.88.0.patch).
      expect(doors.props.onAccessibilityMagicTap).toBe(true);
      await fireEvent(doors, "magicTap");
    } else if (how === "escape") {
      await fireEvent(doors, "accessibilityEscape");
    } else {
      const [event, handler] = back.mock.calls.at(-1)!;
      expect(event).toBe("hardwareBackPress");
      let handled: boolean | null | undefined;
      await act(async () => {
        handled = (handler as () => boolean)();
      });
      // Handled here: Back never leaves the app part way.
      expect(handled).toBe(true);
    }
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 1500 });
    expect(r.getPathname()).toBe("/");
  });

  it("A2.2 a screen reader turned on part way: the opening ends at once, its buttons there; the entering plays on", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false });
    const reader = listeners<boolean>(AccessibilityInfo.addEventListener, "screenReaderChanged");
    const timing = jest.spyOn(Animated, "timing");
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
      await reader.tell(true);
      expect(screen.getByRole("button", { name: "Log in" })).toBeTruthy();
      expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
      await logIn(r);
      await screen.findByRole("button", { name: DOORS });
      await reader.tell(true);
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      // Still entering: nothing skipped it.
      expect(tabsShowing()).toBe(false);
      expect(screen.getByRole("button", { name: DOORS })).toBeTruthy();
      expect(played(timing, ENTERING.move)).toBe(1);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 6000 });
    } finally {
      reader.undo();
    }
  });

  it("A2.3 Reduce Motion: the gentle entering (the colour, the doors, the light; nothing zooms or flies), then the tabs, about 2 s", async () => {
    await device({ location: DENIED, notifications: DENIED, still: true });
    const earlier = said().length;
    const timing = jest.spyOn(Animated, "timing");
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    const doors = await screen.findByRole("button", { name: DOORS });
    expect(doors.props.accessibilityHint).toBe(DOORS_HINT);
    expect(screen.queryByRole("header")).toBeNull();
    for (const beat of Object.values(GENTLE)) {
      expect(timing).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ ...beat, useNativeDriver: true }),
      );
    }
    for (const beat of [ENTERING.colour, ENTERING.zoom, ENTERING.veil, ENTERING.move]) {
      expect(played(timing, beat)).toBe(0);
    }
    // The drawing colours in where it rests: the picture, its light and its leaves are clipped
    // to the drawing's own box, whose edges melt into the paper. The picture's night sky
    // (above the drawing) never reaches up behind the lockup, nor its cobbles down into the
    // buttons' place, so the lockup stays on the paper: no shade over the top, no letters in
    // the paper's colour.
    const stage = look("cathedral");
    expect(look("cathedral-window")).toMatchObject({
      left: 0,
      top: 0,
      width: stage.width,
      height: stage.height,
      overflow: "hidden",
    });
    const clip = screen.getByTestId("cathedral-window", { includeHiddenElements: true });
    const picture = screen.getByTestId("cathedral-picture", { includeHiddenElements: true });
    expect(picture.parent).toBe(clip);
    const whole = look("cathedral-picture");
    expect(whole.top).toBeLessThan(0);
    expect(Number(whole.top) + Number(whole.height)).toBeGreaterThan(Number(stage.height));
    // The feather lies on the drawing's own edges (in the picture's points: its sky above).
    const feather = look("cathedral-feather");
    expect(feather.left).toBeCloseTo(-Number(whole.left), 6);
    expect(feather.top).toBeCloseTo(-Number(whole.top), 6);
    expect([feather.width, feather.height]).toEqual([stage.width, stage.height]);
    expect(screen.queryByTestId("landing-night-shade", { includeHiddenElements: true })).toBeNull();
    expect(
      screen.queryByTestId("landing-letter-turn-0", { includeHiddenElements: true }),
    ).toBeNull();
    // Then the tabs cross-fade in (its length, about 2 s, is pinned in onboarding-motion.test.ts:
    // here a native-driver beat ends as soon as its delay has passed).
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 4000 });
    expect(r.getPathname()).toBe("/");
    await waitFor(() => expect(said().slice(earlier)).toContain(WELCOME), { timeout: 3000 });
  });

  it("A2.3 Reduce Motion with a screen reader: the same one element takes the screen reader; the escape gesture skips; the welcome once", async () => {
    await device({ location: DENIED, notifications: DENIED, still: true, reader: true });
    const earlier = said().length;
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const timing = jest.spyOn(Animated, "timing");
    const r = await renderRouter(APP, { initialUrl: "/" });
    await logIn(r);
    const doors = await screen.findByRole("button", { name: DOORS });
    expect(doors.props.accessibilityHint).toBe(DOORS_HINT);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("header")).toBeNull();
    await waitFor(() => expect(focused(focus).at(-1)).toBe(DOORS));
    expect(played(timing, GENTLE.colour)).toBe(1);
    expect(played(timing, ENTERING.zoom)).toBe(0);
    await fireEvent(doors, "accessibilityEscape");
    await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 1000 });
    expect(r.getPathname()).toBe("/");
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(
      said()
        .slice(earlier)
        .filter((s) => s === WELCOME),
    ).toHaveLength(1);
  });

  it("A2.4 a launch signed out with a screen reader: the opening plays, its buttons whole and working from the first frame; nothing over the page; the heading named", async () => {
    await device({ still: false, reader: true });
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const timing = jest.spyOn(Animated, "timing");
    const r = await renderRouter(APP, { initialUrl: "/" });
    // From the first frame, under the splash: both buttons in the tree, whole and touchable.
    const logInButton = await screen.findByRole("button", { name: "Log in" });
    expect(splashUp()).toBe(true);
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
    const actions = () => screen.getByTestId("landing-actions");
    expect(StyleSheet.flatten(actions().props.style).opacity).toBe(1);
    expect(actions().props.pointerEvents).toBe("box-none");
    // No full-screen skip target to take the screen reader.
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
    // The heading takes the screen reader, as before.
    await waitFor(() => expect(focused(focus)).toContain("Via Fidei"));
    // Once the splash has gone, only the decorative parts move, on the native driver.
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_HAND_OFF_MAX_MS);
    });
    expect(splashUp()).toBe(false);
    await waitFor(() => expect(played(timing, OPENING.art)).toBe(1));
    for (const beat of [OPENING.mark, OPENING.write, OPENING.rise, OPENING.art]) {
      expect(timing).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ ...beat, useNativeDriver: true }),
      );
    }
    expect(played(timing, OPENING.buttons)).toBe(0);
    // Part way through, the buttons are still whole, and Log in works.
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(StyleSheet.flatten(actions().props.style).opacity).toBe(1);
    await fireEvent.press(logInButton);
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
  });

  it.each([
    ["Reduce Motion", false],
    ["Reduce Motion and a screen reader", true],
  ])("A2.4 with %s the opening is unchanged: the landing whole at once", async (_, reader) => {
    await device({ reader });
    const timing = jest.spyOn(Animated, "timing");
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_HAND_OFF_MAX_MS);
    });
    for (const beat of Object.values(OPENING)) expect(played(timing, beat)).toBe(0);
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
  });

  it("A2.5 the entering waits while the app is not active (a sheet over it), then plays", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const app = appState();
    const timing = jest.spyOn(Animated, "timing");
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
      await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
      await act(async () => useAccount.getState().setUser(mockEmma));
      // iOS's "Save Password?" sheet comes over the app as the page goes.
      await app.set("inactive");
      await act(async () => router.back());
      await waitFor(() => expect(r.getPathname()).toBe("/landing"));
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(screen.queryByTestId("landing-doors", { includeHiddenElements: true })).toBeNull();
      expect(played(timing, ENTERING.colour)).toBe(0);
      expect(tabsShowing()).toBe(false);
      // The sheet is answered: the entering starts.
      await app.set("active");
      expect(await screen.findByRole("button", { name: DOORS })).toBeTruthy();
      expect(played(timing, ENTERING.colour)).toBe(1);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 6000 });
    } finally {
      app.undo();
    }
  });

  it("A2.5 the app stops being active while the entering gets ready (its settings still being read): it waits, then plays from the beginning", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const app = appState();
    const timing = jest.spyOn(Animated, "timing");
    const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
      await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
      await act(async () => useAccount.getState().setUser(mockEmma));
      // As the entering starts it reads the phone's settings: that answer is held.
      const answers: ((on: boolean) => void)[] = [];
      reader.mockImplementation(() => new Promise<boolean>((resolve) => answers.push(resolve)));
      await act(async () => router.back());
      await waitFor(() => expect(r.getPathname()).toBe("/landing"));
      await act(async () => {
        jest.advanceTimersByTime(ENTERING_SETTLE_MS + 50);
      });
      // It was due while the app was active, and is reading the settings...
      expect(answers.length).toBeGreaterThan(0);
      // ...when iOS's "Save Password?" sheet comes over the app; then the answer arrives.
      await app.set("inactive");
      reader.mockImplementation(() => Promise.resolve(true));
      await act(async () => answers.forEach((answer) => answer(true)));
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      // Nothing plays under the sheet.
      expect(played(timing, ENTERING.colour)).toBe(0);
      expect(played(timing, ENTERING.zoom)).toBe(0);
      expect(tabsShowing()).toBe(false);
      // The sheet is answered: the entering starts, from the beginning.
      await app.set("active");
      expect(played(timing, ENTERING.colour)).toBe(1);
      expect(screen.getByRole("button", { name: DOORS })).toBeTruthy();
      // Waiting was not one of its restarts: away again before half-way, it starts again once.
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      await app.set("inactive");
      await app.set("active");
      expect(played(timing, ENTERING.colour)).toBe(2);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 6000 });
      expect(r.getPathname()).toBe("/");
    } finally {
      app.undo();
    }
  });

  it("A2.5 away before half-way: it starts again from the beginning once the app is active (once only)", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const app = appState();
    const timing = jest.spyOn(Animated, "timing");
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      await logIn(r);
      await screen.findByRole("button", { name: DOORS });
      expect(played(timing, ENTERING.colour)).toBe(1);
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      await app.set("inactive");
      // Held at its beginning while the app is not active: nothing more plays.
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(tabsShowing()).toBe(false);
      expect(screen.getByRole("button", { name: DOORS })).toBeTruthy();
      expect(played(timing, ENTERING.colour)).toBe(1);
      // Active again: from the beginning.
      await app.set("active");
      expect(played(timing, ENTERING.colour)).toBe(2);
      // Away again before half-way: it has started again once already, so it plays on.
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      await app.set("inactive");
      await app.set("active");
      expect(played(timing, ENTERING.colour)).toBe(2);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 6000 });
      expect(r.getPathname()).toBe("/");
    } finally {
      app.undo();
    }
  });

  it("A2.5 away past half-way: it plays on to the end", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false, reader: true });
    const app = appState();
    const timing = jest.spyOn(Animated, "timing");
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      await logIn(r);
      await screen.findByRole("button", { name: DOORS });
      await act(async () => {
        jest.advanceTimersByTime(endOf(ENTERING) / 2 + 200);
      });
      await app.set("inactive");
      await app.set("active");
      expect(played(timing, ENTERING.colour)).toBe(1);
      await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 3000 });
      expect(r.getPathname()).toBe("/");
    } finally {
      app.undo();
    }
  });
});

describe("links that arrive while the app is open, signed out or entering", () => {
  const LINK = "https://etviafidei.com/prayers/hail-mary";

  it("on a half-filled Log in: the page stays; the link opens in its tab after the entry", async () => {
    await device({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    const before = rootStack(r);
    expect(await redirectSystemPath({ path: LINK, initial: false })).toBe("");
    expect(r.getPathname()).toBe("/account/sign-in");
    expect(rootStack(r)).toEqual(before);
    await act(async () => useAccount.getState().setUser(mockEmma));
    await act(async () => router.back());
    await waitFor(() => expect(r.getPathname()).toContain("hail-mary"), { timeout: 4000 });
    expect(r.getSegments()[0]).toBe("(tabs)");
    // No account page was left under the tabs.
    expect(rootStack(r)).toEqual(["(tabs)"]);
  });

  it("during the entering: the doors go on, the welcome is said once, then the link opens", async () => {
    await device({ location: DENIED, notifications: DENIED, still: false });
    // The preset's announcement mocks keep earlier tests' calls: count from here.
    const earlier = said().length;
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(
      await screen.findByTestId("landing-skip", { includeHiddenElements: true }),
    );
    await logIn(r);
    expect(await screen.findByRole("button", { name: DOORS })).toBeTruthy();
    expect(await redirectSystemPath({ path: LINK, initial: false })).toBe("");
    expect(rootStack(r)).toEqual(["landing"]);
    await waitFor(() => expect(r.getPathname()).toContain("hail-mary"), { timeout: 8000 });
    const welcome = "Welcome, Emma. You're logged in.";
    await waitFor(() => expect(said()).toContain(welcome), { timeout: 3000 });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(
      said()
        .slice(earlier)
        .filter((s) => s === welcome),
    ).toHaveLength(1);
  }, 15000);
});

describe("links while the tabs are not showing", () => {
  it("a content link is held; verify-email and the main page open at once", async () => {
    markTabsMounted(false);
    expect(routeNow("/(tabs)/(explore)/prayers/hail-mary")).toBe("/");
    expect(takeHeldLink()).toBe("/(tabs)/(explore)/prayers/hail-mary");
    expect(routeNow("/verify-email")).toBe("/verify-email");
    expect(routeNow("/")).toBe("/");
    expect(takeHeldLink()).toBeNull();
    // With the app open: held all the same, but nothing for the router to do.
    expect(routeNow("/(tabs)/(explore)/saints/st-joseph", false)).toBe("");
    expect(takeHeldLink()).toBe("/(tabs)/(explore)/saints/st-joseph");
    expect(routeNow("/", false)).toBe("");
    expect(routeNow("/verify-email?x=1", false)).toBe("/verify-email?x=1");
    expect(takeHeldLink()).toBeNull();
    // Signed in and through the doors, the tabs mounted: showing.
    useAccount.setState({ user: { ...mockEmma, emailVerified: false } });
    useGate.setState({ entered: true });
    markTabsMounted(true);
    expect(tabsShowing()).toBe(true);
    expect(opensNow()).toBe(true);
    expect(routeNow("/(tabs)/(parish)/parishes/holy-name")).toBe(
      "/(tabs)/(parish)/parishes/holy-name",
    );
    expect(takeHeldLink()).toBeNull();
    // While something is still asked over them (the code page to come, a question of the first
    // entry), a link waits; the email's own link never does.
    holdCodePage(true);
    expect(opensNow()).toBe(false);
    expect(routeNow("/calendar", false)).toBe("");
    expect(routeNow("/verify-email", false)).toBe("/verify-email");
    expect(takeCodePage()).toBe("/account/verify-email");
    // Once the address is verified the code page has nothing left to ask: it is not to come.
    holdCodePage(true);
    useAccount.setState({ user: mockEmma });
    expect(opensNow()).toBe(true);
    holdCodePage(true);
    expect(opensNow()).toBe(true);
    expect(takeCodePage()).toBeNull();
    useSettings.setState({ onboardingDone: false });
    expect(opensNow()).toBe(false);
    expect(routeNow("/(tabs)/(explore)/saints/st-joseph", false)).toBe("");
    // The last one asked for is the one that opens.
    expect(takeHeldLink()).toBe("/(tabs)/(explore)/saints/st-joseph");
    useSettings.setState({ onboardingDone: true });
    expect(opensNow()).toBe(true);
    // Signed out, the tabs no longer count as showing, though they take a moment to unmount.
    useAccount.setState({ user: null });
    expect(useGate.getState().tabsMounted).toBe(true);
    expect(tabsShowing()).toBe(false);
    expect(routeNow("/calendar")).toBe("/");
    expect(takeHeldLink()).toBe("/calendar");
    markTabsMounted(false);
    resetGate();
    holdLink("/calendar");
    expect(takeHeldLink()).toBe("/calendar");
  });
});

describe("the words", () => {
  it("the location pre-alert says the purpose string's sentence, in every language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const strings = JSON.parse(
        fs.readFileSync(path.join(__dirname, `../locales/${locale}.json`), "utf8"),
      ) as { ios: Record<string, string> };
      expect(translate(locale, "onboarding.location.body")).toBe(
        strings.ios.NSLocationWhenInUseUsageDescription,
      );
    }
  });

  it("and names both buttons that ask for the location, as each language writes them", () => {
    // My Parish (src/parish/ParishChooser.tsx) and the parish directory (src/screens/parishes.ts):
    // 1.3.1 named only the first, so the directory's button asked under words about another one.
    for (const locale of SUPPORTED_LOCALES) {
      const sentence = translate(locale, "onboarding.location.body");
      const buttons = [
        translate(locale, "parish.nearMe"),
        translate(locale, "site:parishes.locate.button"),
      ];
      expect(new Set(buttons).size).toBe(2);
      for (const button of buttons) {
        // In the language's own quotation marks, so a listener hears where each name ends.
        const at = sentence.indexOf(button);
        expect([locale, at > 0]).toEqual([locale, true]);
        expect(sentence.slice(0, at)).toMatch(/[“„«‘]\u202f?$/);
        expect(sentence.slice(at + button.length)).toMatch(/^\u202f?[”“»’]/);
      }
    }
  });

  it("every first-entry and landing word is translated (only English says it in English)", () => {
    const keys = [
      "onboarding.location.title",
      "onboarding.notifications.title",
      "onboarding.notifications.body",
      "onboarding.changeLater",
      "landing.welcomeNoName",
      // 1.3.1: the entering's one element, and its hint.
      "landing.doorsOpening",
      "landing.doorsOpeningHint",
    ] as const;
    for (const key of keys) {
      const english = translate("en", key);
      for (const locale of SUPPORTED_LOCALES.filter((l) => l !== "en")) {
        expect(translate(locale, key)).not.toBe(english);
      }
    }
    for (const locale of SUPPORTED_LOCALES) {
      expect(translate(locale, "landing.welcome", { name: "Emma" })).toContain("Emma");
    }
  });
});

describe("motion on the first-entry pages", () => {
  function Probe({ seen }: { seen: (values: Animated.Value[]) => void }) {
    const values = useReveal([
      { delay: 0, duration: 300 },
      { delay: 150, duration: 600 },
    ]);
    seen(values);
    return <Text>probe</Text>;
  }
  const level = (v: Animated.Value) => (v as unknown as { __getValue(): number }).__getValue();

  it.each([
    ["Reduce Motion", "isReduceMotionEnabled"],
    ["a screen reader", "isScreenReaderEnabled"],
  ] as const)("with %s everything is simply there: nothing fades or rises", async (_name, flag) => {
    jest.spyOn(AccessibilityInfo, flag).mockResolvedValue(true);
    let values: Animated.Value[] = [];
    await render(<Probe seen={(v) => (values = v)} />);
    await act(async () => undefined);
    expect(values.map(level)).toEqual([1, 1]);
  });
});
