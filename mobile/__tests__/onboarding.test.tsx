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
import { AccessibilityInfo, Animated, StyleSheet, Text } from "react-native";

import { deleteAccount, resetBootForTests, signOut } from "@/account";
import { translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "../app.config";
import { holdLink, routeNow, takeHeldLink } from "@/onboarding/heldLink";
import { redirectSystemPath } from "../app/+native-intent";
import { verifyAfterEntry } from "../app/account/sign-up";
import {
  ENTERING,
  MARK_START_SCALE,
  OPENING,
  SPLASH,
  STILL_FADE_MS,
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
  settingsStorage,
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
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
      registrationToken: async () => null,
      deleteAccount: async () => undefined,
    }),
    getSession: () => ({ signedIn: async () => mockSession.signedIn }),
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
 * out, with Reduce Motion on (the landing is whole at once). `saved` + `kept` make it signed
 * in (the account saved here and its sign-in in the Keychain).
 */
async function device({
  location = UNDETERMINED,
  notifications = UNDETERMINED,
  saved = null as typeof mockEmma | null,
  kept = false,
  firstEntryDone = false,
  still = true,
} = {}) {
  mockSession.signedIn = kept;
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
    const raw = await settingsStorage.getItem(SETTINGS_STORAGE_KEY);
    const stored = JSON.parse(String(raw)) as { state: object; version: number };
    expect(stored.version).toBeLessThan(3);
    expect(migrateSettings(stored.state, stored.version).onboardingDone).toBe(true);
    await launchWith({ [key]: v1 });
    expect(useSettings.getState().onboardingDone).toBe(true);
  });

  it("1.0's own settings mark it too; a fresh install has nothing", async () => {
    await AsyncStorage.clear();
    expect(await settingsStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();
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
      await waitFor(() => expect(said()).toContain("Welcome, Emma. You're signed in."), {
        timeout: 3000,
      });
      // Queued behind the main page's heading, it has not been spoken through yet.
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(screen.queryByTestId("first-entry")).toBeNull();
      await act(async () => {
        finished?.({ announcement: "Welcome, Emma. You're signed in.", success: true });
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
    await waitFor(() => expect(said()).toContain("Welcome, Emma. You're signed in."), {
      timeout: 3000,
    });
    // Both permissions were already answered on this device: nothing is asked.
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(screen.queryByTestId("first-entry")).toBeNull();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it.each([
    ["Reduce Motion", { still: true, reader: false }],
    ["VoiceOver or TalkBack", { still: false, reader: true }],
  ])(
    "with %s, a sign-in plays none of the entering (no colour, zoom, doors or light)",
    async (_, { still, reader }) => {
      await device({ location: DENIED, notifications: DENIED, still });
      // The preset's own mock (spyOn would keep what is set here): undone at the end.
      const screenReader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
      screenReader.mockImplementation(() => Promise.resolve(reader));
      const timing = jest.spyOn(Animated, "timing");
      try {
        const r = await renderRouter(APP, { initialUrl: "/" });
        await logIn(r);
        await waitFor(() => expect(tabsShowing()).toBe(true), { timeout: 3000 });
        await waitFor(() => expect(said()).toContain("Welcome, Emma. You're signed in."), {
          timeout: 3000,
        });
        const played = timing.mock.calls.map(([, config]) => config);
        for (const beat of [
          ENTERING.colour,
          ENTERING.zoom,
          ENTERING.doors,
          ENTERING.bloom,
          ENTERING.veil,
          ENTERING.move,
        ]) {
          expect(played).not.toContainEqual(expect.objectContaining(beat));
        }
      } finally {
        screenReader.mockImplementation(() => Promise.resolve(false));
      }
    },
  );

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
    // The entering: the buttons leave the tree; a tap skips to the end.
    const skip = await screen.findByTestId("landing-skip", { includeHiddenElements: true });
    expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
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
    expect(await screen.findByTestId("landing-skip", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Log in" })).toBeNull();
    // The server refuses the new sign-in at once.
    await act(async () => useAccount.setState({ user: null }));
    expect(await screen.findByRole("button", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByTestId("landing-skip", { includeHiddenElements: true })).toBeNull();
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
        "When you tap Parishes near me, Via Fidei sends your approximate location (about 1 km) to find parishes near you. It is not linked to your account.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("You can change this later in Settings.")).toBeTruthy();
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

  it("Delete account used as a member would (password, Delete): the landing alone; the outcome said", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false });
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
    expect(screen.getByTestId("landing-skip", { includeHiddenElements: true })).toBeTruthy();
    await waitFor(() => expect(said()).toContain(translate("en", "account.deleted")), {
      timeout: 3000,
    });
  });

  it("Delete account from the landing's Agreement (signed in, before the doors): back to the landing", async () => {
    await device({ location: DENIED, notifications: DENIED });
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
    await waitFor(() => expect(said()).toContain(translate("en", "account.deleted")), {
      timeout: 3000,
    });
  });

  it("after Create account: the doors and the welcome first, then the code page as Profile's modal", async () => {
    await device({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Create account" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-up"));
    // What the page does once the account is made (sign-up.test.tsx): the code page is held,
    // the account is set, the page goes back to the landing.
    holdLink(verifyAfterEntry(true));
    await act(async () => useAccount.getState().setUser({ ...mockEmma, emailVerified: false }));
    await act(async () => router.back());
    await waitFor(() => expect(r.getPathname()).toBe("/account/verify-email"), {
      timeout: 4000,
    });
    expect(tabsShowing()).toBe(true);
    await waitFor(() => expect(said()).toContain("Welcome, Emma. You're signed in."), {
      timeout: 3000,
    });
    // Over the tabs, with Close (Not now goes on into the app).
    expect(await screen.findByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("Log out pressed in Profile: the landing alone; the outcome said", async () => {
    await device({ saved: mockEmma, kept: true, firstEntryDone: true, still: false });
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
    expect(screen.getByTestId("landing-skip", { includeHiddenElements: true })).toBeTruthy();
    await waitFor(() => expect(said()).toContain(translate("en", "account.signedOut")), {
      timeout: 3000,
    });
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
      // What the page asks before it goes back to Profile (stream E): the tabs are going.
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
      router.push("/account/name");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/account/name"));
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
    expect(await screen.findByTestId("landing-skip", { includeHiddenElements: true })).toBeTruthy();
    expect(await redirectSystemPath({ path: LINK, initial: false })).toBe("");
    expect(rootStack(r)).toEqual(["landing"]);
    await waitFor(() => expect(r.getPathname()).toContain("hail-mary"), { timeout: 8000 });
    const welcome = "Welcome, Emma. You're signed in.";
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
    expect(routeNow("/verify-email?created=1", false)).toBe("/verify-email?created=1");
    expect(takeHeldLink()).toBeNull();
    // Signed in and through the doors, the tabs mounted: showing.
    useAccount.setState({ user: mockEmma });
    useGate.setState({ entered: true });
    markTabsMounted(true);
    expect(tabsShowing()).toBe(true);
    expect(routeNow("/(tabs)/(parish)/parishes/holy-name")).toBe(
      "/(tabs)/(parish)/parishes/holy-name",
    );
    expect(takeHeldLink()).toBeNull();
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

  it("every first-entry and landing word is translated (only English says it in English)", () => {
    const keys = [
      "onboarding.location.title",
      "onboarding.notifications.title",
      "onboarding.notifications.body",
      "onboarding.changeLater",
      "landing.welcomeNoName",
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
