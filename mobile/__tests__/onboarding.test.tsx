import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { render } from "@testing-library/react-native";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import fs from "node:fs";
import path from "node:path";
import { AccessibilityInfo, Animated, Text } from "react-native";

import { translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "../app.config";
import { holdLink, routeNow, takeHeldLink } from "@/onboarding/heldLink";
import { notificationState, permissionState } from "@/onboarding/gate";
import {
  nextStep,
  readPlan,
  stepsOf,
  useOnboarding,
  type OnboardingPlan,
  type PlanSources,
} from "@/onboarding/plan";
import { useReveal } from "@/onboarding/reveal";
import { cathedralWidth } from "@/onboarding/Welcome";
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
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
      registrationToken: async () => null,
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

/** This device as a fresh install: nothing saved, the system never asked, no sign-in kept. */
async function freshInstall({
  location = UNDETERMINED,
  notifications = UNDETERMINED,
  signedIn = false,
}: { location?: object; notifications?: object; signedIn?: boolean } = {}) {
  mockSession.signedIn = signedIn;
  Location.getForegroundPermissionsAsync.mockClear();
  Location.requestForegroundPermissionsAsync.mockClear();
  Location.getForegroundPermissionsAsync.mockResolvedValue(location);
  Location.requestForegroundPermissionsAsync.mockResolvedValue(DENIED);
  Notifications.getPermissionsAsync.mockResolvedValue(notifications);
  Notifications.requestPermissionsAsync.mockClear();
  Notifications.requestPermissionsAsync.mockResolvedValue(DENIED);
  await act(async () => {
    useOnboarding.setState({ plan: null, step: null });
    useAccount.setState({ user: null, agreementRequired: false });
    // Stores save as they change: the device is emptied after, then the settings read again.
    await AsyncStorage.clear();
    await useSettings.persist.rehydrate();
  });
  expect(useSettings.getState().onboardingDone).toBe(false);
}

afterEach(async () => {
  takeHeldLink();
  jest.restoreAllMocks();
  // Leave the device as every other test expects it: the first open finished.
  await act(async () => useSettings.setState({ onboardingDone: true }));
});

describe("the plan: which first-open steps this device needs", () => {
  const sources = (o: Partial<PlanSources> = {}): PlanSources => ({
    location: async () => "undetermined",
    notifications: async () => "undetermined",
    signedIn: async () => false,
    os: "ios",
    osVersion: 0,
    ...o,
  });
  const all: OnboardingPlan = { location: true, notifications: true, welcome: true };

  it("a fresh iPhone: location, notifications, then the welcome", async () => {
    expect(await readPlan(sources())).toEqual(all);
    expect(stepsOf(all)).toEqual(["location", "notifications", "welcome"]);
  });

  it("an answered permission is never asked again", async () => {
    expect(
      await readPlan(
        sources({ location: async () => "denied", notifications: async () => "granted" }),
      ),
    ).toEqual({ location: false, notifications: false, welcome: true });
  });

  it("Android 12 and below have no notification prompt; Android 13 and later do", async () => {
    expect((await readPlan(sources({ os: "android", osVersion: 32 }))).notifications).toBe(false);
    expect((await readPlan(sources({ os: "android", osVersion: 33 }))).notifications).toBe(true);
    expect((await readPlan(sources({ os: "android", osVersion: 35 }))).location).toBe(true);
  });

  it("a sign-in kept on this device (the iOS Keychain after a reinstall) leaves out the welcome", async () => {
    expect(await readPlan(sources({ signedIn: async () => true }))).toEqual({
      ...all,
      welcome: false,
    });
  });

  it("an answer that does not come in time, or fails, counts as never asked", async () => {
    const never = () => new Promise<never>(() => undefined);
    const plan = await readPlan(
      sources({
        location: never,
        notifications: async () => {
          throw new Error("unavailable");
        },
        signedIn: never,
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

  it("steps go in order, each answers once, and the last one ends the flow", async () => {
    await act(async () => useSettings.setState({ onboardingAnswered: [] }));
    const plan = { location: false, notifications: true, welcome: false };
    expect(nextStep(plan, null)).toBe("notifications");
    expect(nextStep(plan, "notifications")).toBeNull();
    expect(nextStep(all, "location")).toBe("notifications");
    await act(async () => useSettings.setState({ onboardingDone: false }));
    await act(async () => useOnboarding.getState().begin(all));
    expect(useOnboarding.getState().step).toBe("location");
    // A late second answer from another step changes nothing.
    await act(async () => useOnboarding.getState().advance("welcome"));
    expect(useOnboarding.getState().step).toBe("location");
    await act(async () => useOnboarding.getState().advance("location"));
    await act(async () => useOnboarding.getState().advance("location"));
    expect(useOnboarding.getState().step).toBe("notifications");
    await act(async () => useOnboarding.getState().advance("notifications"));
    expect(useOnboarding.getState().step).toBe("welcome");
    expect(useSettings.getState().onboardingDone).toBe(false);
    // Each answered permission step is kept on this device.
    expect(useSettings.getState().onboardingAnswered).toEqual(["location", "notifications"]);
    // With nothing left to ask, the flow ends at once.
    await act(async () =>
      useOnboarding.getState().begin({ location: false, notifications: false, welcome: false }),
    );
    expect(useOnboarding.getState().step).toBeNull();
    expect(useSettings.getState().onboardingDone).toBe(true);
  });
});

describe("an upgrade from 1.0 never sees the first-open flow", () => {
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

describe("a fresh install quit during its first open", () => {
  /** A launch: the settings are read again from what the device holds; nothing else changes. */
  const relaunch = () =>
    act(async () => {
      await useSettings.persist.rehydrate();
    });

  it("opens on the first-open flow again, in the device's look, however often it is quit", async () => {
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

  it("the app opens on the location step again after the quit", async () => {
    // The first launch read nothing saved, saved the reminders' time zone, and was quit.
    await freshInstall();
    await act(async () => {
      useReminders.getState().setScheduledTz("America/Chicago");
      await Promise.resolve();
      useOnboarding.setState({ plan: null, step: null });
    });
    await relaunch();
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Find parishes near you" })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(useSettings.getState().onboardingDone).toBe(false);
  });
});

describe("first open, on the app", () => {
  it("location, then notifications, then the welcome; refusing both still reaches it; Today waits", async () => {
    await freshInstall();
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Find parishes near you" })).toBeTruthy();
    // The tabs are not mounted under the first-open screens.
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("header", { name: /Today/ })).toBeNull();
    // The privacy label's words; one button, Continue (no skip, no close).
    expect(
      screen.getByText(
        "When you tap Parishes near me, Via Fidei sends your approximate location (about 1\u00a0km) to find parishes near you. It is not linked to your account.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("You can change this later in Settings.")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
      "Continue",
    ]);
    // The glyph is decorative.
    expect(screen.queryByTestId("glyph-location")).toBeNull();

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

    // The welcome: the lockup (one heading, "Via Fidei"), the tagline, then the three ways in.
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(screen.getByText("The Way of Faith")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
      "Create account",
      "Log in",
      "Continue without an account",
    ]);
    // The cathedral is drawn but hidden from VoiceOver and TalkBack.
    expect(screen.queryByTestId("cathedral")).toBeNull();
    expect(screen.getByTestId("cathedral", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Continue without an account" }));
    expect(await screen.findByRole("header", { name: "Today" })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(useSettings.getState().onboardingDone).toBe(true);
  });

  it("an answered permission is skipped: the welcome comes first", async () => {
    await freshInstall({ location: DENIED, notifications: GRANTED });
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("a sign-in kept on this device goes straight to Today once the permissions are answered", async () => {
    await freshInstall({ location: GRANTED, notifications: DENIED, signedIn: true });
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByRole("header", { name: "Today" })).toBeTruthy();
    expect(useSettings.getState().onboardingDone).toBe(true);
  });

  it("VoiceOver and TalkBack land on each step's heading", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await freshInstall({ location: DENIED, notifications: DENIED });
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: "Via Fidei" });
    await waitFor(() => expect(focus).toHaveBeenCalledWith(expect.anything(), "focus"));
  });

  it("Log in, then Back without signing in, returns to the welcome", async () => {
    await freshInstall({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    await act(async () => router.back());
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    expect(r.getPathname()).toBe("/welcome");
    expect(useSettings.getState().onboardingDone).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-up"));
  });

  it("a sign-in made from the welcome ends the flow: the account modal closes onto Today", async () => {
    await freshInstall({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(await screen.findByRole("button", { name: "Log in" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/sign-in"));
    await act(async () =>
      useAccount.getState().setUser({
        id: "u1",
        email: "emma.dawson@example.com",
        firstName: "Emma",
        lastName: "Dawson",
        emailVerified: true,
      }),
    );
    // The flow ends when the welcome is shown again (never under the modal).
    expect(useSettings.getState().onboardingDone).toBe(false);
    // The sign-in screen closes itself, as in 1.0.
    await act(async () => router.back());
    expect(await screen.findByRole("header", { name: "Today" })).toBeTruthy();
    expect(useSettings.getState().onboardingDone).toBe(true);
    expect(screen.getAllByRole("tab")).toHaveLength(5);
  });

  it("a content link that arrives during the first open waits, then opens in its tab", async () => {
    await freshInstall({ location: DENIED, notifications: DENIED });
    const r = await renderRouter(APP, { initialUrl: "https://etviafidei.com/prayers/hail-mary" });
    expect(await screen.findByRole("header", { name: "Via Fidei" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continue without an account" }));
    await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"), { timeout: 3000 });
    expect(r.getSegments()).toEqual(["(tabs)", "(prayers)", "prayers", "[slug]"]);
  });
});

describe("links during the first open", () => {
  it("a content link is held; verify-email and Today open at once", async () => {
    await act(async () => useSettings.setState({ onboardingDone: false }));
    expect(routeNow("/(tabs)/(prayers)/prayers/hail-mary")).toBe("/");
    expect(takeHeldLink()).toBe("/(tabs)/(prayers)/prayers/hail-mary");
    expect(routeNow("/verify-email")).toBe("/verify-email");
    expect(routeNow("/")).toBe("/");
    expect(takeHeldLink()).toBeNull();
    await act(async () => useSettings.setState({ onboardingDone: true }));
    expect(routeNow("/(tabs)/(parish)/parishes/holy-name")).toBe(
      "/(tabs)/(parish)/parishes/holy-name",
    );
    expect(takeHeldLink()).toBeNull();
    holdLink("/calendar");
    expect(takeHeldLink()).toBe("/calendar");
  });
});

describe("the words", () => {
  it("the location step says the purpose string's sentence, in every language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const strings = JSON.parse(
        fs.readFileSync(path.join(__dirname, `../locales/${locale}.json`), "utf8"),
      ) as { ios: Record<string, string> };
      expect(translate(locale, "onboarding.location.body")).toBe(
        strings.ios.NSLocationWhenInUseUsageDescription,
      );
    }
  });

  it("every first-open word is translated (only English says it in English)", () => {
    const keys = [
      "onboarding.location.title",
      "onboarding.notifications.title",
      "onboarding.notifications.body",
      "onboarding.changeLater",
      "welcome.continueWithout",
    ] as const;
    for (const key of keys) {
      const english = translate("en", key);
      for (const locale of SUPPORTED_LOCALES.filter((l) => l !== "en")) {
        expect(translate(locale, key)).not.toBe(english);
      }
    }
  });
});

describe("the welcome's drawing", () => {
  it("340 pt at most on a phone, 420 on a tablet, 60% (min 180) with large text", () => {
    expect(cathedralWidth(390, false, 1)).toBe(326);
    expect(cathedralWidth(440, false, 1)).toBe(340);
    expect(cathedralWidth(1024, true, 1)).toBe(420);
    expect(cathedralWidth(390, false, 1.5)).toBe(196);
    expect(cathedralWidth(320, false, 3)).toBe(180);
    expect(cathedralWidth(1024, true, 2)).toBe(252);
  });
});

describe("motion on the first-open screens", () => {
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
