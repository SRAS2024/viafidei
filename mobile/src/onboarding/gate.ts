import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { create } from "zustand";

import { bootAccount, skipBootForTests } from "@/account";
import { getSession } from "@/api";
import { useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import type { PermissionState, PlanSources } from "./plan";

/** expo's answer as one word ("unknown" when it cannot be read). */
export function permissionState(answer: unknown): PermissionState {
  if (!answer || typeof answer !== "object") return "unknown";
  const p = answer as { granted?: unknown; status?: unknown; ios?: { status?: unknown } };
  // iOS provisional notifications (status 3) count as answered.
  if (p.granted === true || p.ios?.status === 3) return "granted";
  if (p.status === "undetermined" || p.status === "denied" || p.status === "granted") {
    return p.status;
  }
  return "unknown";
}

/**
 * The notification permission as one word. Android 13+ reports a permission it has never
 * asked for as "denied" (notifications are off until it is granted), so there anything not
 * granted that can still be asked counts as never asked; this device's own record of the
 * first-entry answers then keeps it from being asked twice.
 */
export function notificationState(answer: unknown, os: string, osVersion: number): PermissionState {
  const state = permissionState(answer);
  if (os !== "android" || osVersion < 33 || state === "granted") return state;
  const canAskAgain = (answer as { canAskAgain?: unknown } | null)?.canAskAgain;
  return canAskAgain === false ? "denied" : "undetermined";
}

/** This device's answers: the permissions as the system holds them. */
export function deviceSources(): PlanSources {
  const version = Platform.Version;
  const osVersion = typeof version === "number" ? version : parseInt(String(version), 10) || 0;
  return {
    location: async () => permissionState(await Location.getForegroundPermissionsAsync()),
    notifications: async () =>
      notificationState(await Notifications.getPermissionsAsync(), Platform.OS, osVersion),
    os: Platform.OS,
    osVersion,
    answered: useSettings.getState().onboardingAnswered,
  };
}

/*
 * The sign-in wall (1.2; the owner: "one cannot use or get into the app till they're signed
 * in"). Signed out, the root stack holds only the landing (and the account pages it opens);
 * signed in, the tabs. A sign-in made on the landing goes through its entering animation
 * first; a launch that is already signed in opens the tabs at once; signing out anywhere (or
 * the server ending the session, or deleting the account) brings the landing back.
 */

/** Signed out (or still entering): the landing. Signed in and through the doors: the tabs. */
export type Phase = "landing" | "in";

type GateState = {
  /** The launch is resolved: who is signed in is known (the splash can go). */
  resolved: boolean;
  /** Through the doors in this run: the entering animation ended, or the launch was signed in. */
  entered: boolean;
  /** The tabs' layout is mounted (marked by useOpenHeldLink, which every tab layout calls). */
  tabsMounted: boolean;
};

export const useGate = create<GateState>(() => ({
  resolved: false,
  entered: false,
  tabsMounted: false,
}));

/** Pure and tested: the root stack's phase. */
export function gatePhase(signedIn: boolean, entered: boolean): Phase {
  return signedIn && entered ? "in" : "landing";
}

/**
 * Pure and tested: whether the landing may stay in the root stack. While the entering ends it
 * stays (its last frame is what the tabs cross-fade over) until the tabs are mounted.
 */
export function landingAllowed(signedIn: boolean, entered: boolean, tabsMounted: boolean): boolean {
  return !(signedIn && entered && tabsMounted);
}

/** The phase, kept live. */
export function usePhase(): Phase {
  const signedIn = useAccount((s) => s.user !== null);
  const entered = useGate((s) => s.entered);
  return gatePhase(signedIn, entered);
}

/**
 * How the account pages are presented: signed out they are pages of the landing (they slide
 * in from the right, with Back); opened over the tabs (the Agreement, and what it opens) they
 * stay the 1.1 modal with Close. Profile's own pages are not among them: they are in its tab.
 */
export function useAccountHeader(): "stack" | "modal" {
  const phase = usePhase();
  // Kept as the page was opened: a page that signs the member out (Delete account, the
  // Agreement's Not now) keeps its Close until it is dismissed.
  const [header] = useState<"stack" | "modal">(phase === "in" ? "modal" : "stack");
  return header;
}

/**
 * Pure and tested: how the root stack presents the account group. Signed out: a page that
 * slides in from the right (a cross-fade with Reduce Motion), with Back and the edge swipe.
 * Inside the app: the 1.1 modal (a sheet on iOS, a slide-up on Android).
 */
export type AccountPresentation = {
  presentation: "card" | "modal";
  gestureEnabled?: boolean;
  animation?: "slide_from_right" | "fade" | "slide_from_bottom" | "none";
};

export function accountPresentation(
  inside: boolean,
  reduceMotion: boolean,
  os: string,
): AccountPresentation {
  if (!inside) {
    return {
      presentation: "card",
      gestureEnabled: true,
      animation: reduceMotion ? "fade" : "slide_from_right",
    };
  }
  if (os === "android") {
    return { presentation: "modal", animation: reduceMotion ? "none" : "slide_from_bottom" };
  }
  return { presentation: "modal" };
}

/**
 * Pure and tested: an account page keeps the presentation it was opened with, by its route
 * key. A sheet that signs the member out stays a sheet until the exit dismisses it: the native
 * stack cannot turn a presented modal into a pushed page while it is on screen.
 */
export function keptPresentation(
  seen: Map<string, AccountPresentation>,
  key: string,
  now: AccountPresentation,
): AccountPresentation {
  const kept = seen.get(key);
  if (kept) return kept;
  seen.set(key, now);
  return now;
}

/** The entering animation is over (or skipped): the tabs may open. */
export function enterApp(): void {
  if (useAccount.getState().user) useGate.setState({ entered: true });
}

/**
 * Whether the tabs are showing (the 1.2 contract): true while the tabs' layout is mounted and
 * staying. From the moment of a sign-out (Log out, Delete account, the server ending the
 * session) it is false, though the tabs take a moment to go: the page that signed the member
 * out leaves the way to the landing to the gate (useSignOutExit). A link that arrives while it
 * is false waits (holdLink) and the tabs open it.
 */
export function tabsShowing(): boolean {
  const { tabsMounted, entered } = useGate.getState();
  return tabsMounted && gatePhase(useAccount.getState().user !== null, entered) === "in";
}

/**
 * A sign-out while inside (Profile's Log out, Delete account, the server ending the session)
 * ends on the landing alone, which plays its opening: the guard takes the tabs away, and this
 * takes away whatever stood over them (an account page in its modal, verify-email), which the
 * guard alone would leave standing with nothing under it. Mounted by the root layout.
 */
export function useSignOutExit(inside: boolean): void {
  const nav = useNav();
  const was = useRef(inside);
  useEffect(() => {
    const before = was.current;
    was.current = inside;
    if (before && !inside) nav.dismissTo("/landing");
  }, [inside, nav]);
}

/** Marked by the tabs' layout (through useOpenHeldLink). */
export function markTabsMounted(mounted: boolean): void {
  if (useGate.getState().tabsMounted !== mounted) useGate.setState({ tabsMounted: mounted });
}

// Signed out (by the member, by the server, or by deleting the account): the next sign-in
// enters through the doors again.
useAccount.subscribe((s, prev) => {
  if (prev.user && !s.user) useGate.setState({ entered: false });
});

/** What a launch does once the saved account and the Keychain have been read. */
export type LaunchStep = "in" | "landing" | "boot";

/**
 * Pure and tested: a saved account with its sign-in in the Keychain opens the tabs; neither
 * opens the landing; one without the other first asks the server (bootAccount: a saved
 * account whose sign-in is gone is forgotten; a sign-in the Keychain kept after a reinstall
 * finds its account) and then decides.
 */
export function launchStep(savedUser: boolean, keptSignIn: boolean): LaunchStep {
  if (savedUser === keptSignIn) return savedUser ? "in" : "landing";
  return "boot";
}

/** How long a launch waits under the splash for the Keychain and the account. */
export const LAUNCH_READ_CAP_MS = 1500;
export const LAUNCH_BOOT_CAP_MS = 2500;

function capped<T>(work: () => Promise<T>, fallback: T, ms: number): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    Promise.resolve()
      .then(work)
      .then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        () => {
          clearTimeout(timer);
          resolve(fallback);
        },
      );
  });
}

export type LaunchSources = {
  savedUser: () => boolean;
  keptSignIn: () => Promise<boolean>;
  boot: () => Promise<void>;
};

const deviceLaunch: LaunchSources = {
  savedUser: () => useAccount.getState().user !== null,
  keptSignIn: () => getSession().signedIn(),
  boot: () => bootAccount(),
};

/** Resolves the launch: who is signed in, and so whether the tabs open at once. */
export async function resolveLaunch(
  sources: LaunchSources = deviceLaunch,
  caps = { read: LAUNCH_READ_CAP_MS, boot: LAUNCH_BOOT_CAP_MS },
): Promise<void> {
  const saved = sources.savedUser();
  // Unreadable in time: the saved account stands (bootAccount checks again at once).
  const kept = await capped(sources.keptSignIn, saved, caps.read);
  if (launchStep(saved, kept) === "boot") await capped(sources.boot, undefined, caps.boot);
  // A launch that is signed in opens the tabs with no animation.
  useGate.setState({ resolved: true, entered: sources.savedUser() });
}

/** The splash waits this long at most for the saved stores. */
const HYDRATION_CAP_MS = 4000;

type Persisted = {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
};

function useHydrated(store: Persisted): boolean {
  const [ready, setReady] = useState(() => store.persist.hasHydrated());
  useEffect(() => {
    if (ready) return undefined;
    const unsub = store.persist.onFinishHydration(() => setReady(true));
    // Hydration may have finished between the first read and the subscription.
    queueMicrotask(() => {
      if (store.persist.hasHydrated()) setReady(true);
    });
    const cap = setTimeout(() => setReady(true), HYDRATION_CAP_MS);
    return () => {
      unsub();
      clearTimeout(cap);
    };
  }, [ready, store]);
  return ready;
}

export type Gate = {
  /** The saved stores are read and the launch resolved (the splash can go). */
  ready: boolean;
  phase: Phase;
  /** The landing may stay in the root stack (see landingAllowed). */
  landing: boolean;
  /** The tabs are mounted. */
  tabsMounted: boolean;
};

/**
 * The root gate: under the splash, the saved settings and account are read and the launch is
 * resolved (resolveLaunch); then the root stack shows the landing or the tabs (phase).
 */
export function useRootGate(settingsHydrated: boolean, launch = resolveLaunch): Gate {
  const accountHydrated = useHydrated(useAccount as unknown as Persisted);
  const resolved = useGate((s) => s.resolved);
  const signedIn = useAccount((s) => s.user !== null);
  const entered = useGate((s) => s.entered);
  const tabsMounted = useGate((s) => s.tabsMounted);
  useEffect(() => {
    if (!settingsHydrated || !accountHydrated || resolved) return;
    void launch();
  }, [settingsHydrated, accountHydrated, resolved, launch]);
  // The root is mounted once per launch; mounted again (a test, a fast refresh), it launches again.
  useEffect(() => () => resetGate(), []);
  return {
    ready: settingsHydrated && accountHydrated && resolved,
    phase: gatePhase(signedIn, entered),
    landing: landingAllowed(signedIn, entered, tabsMounted),
    tabsMounted,
  };
}

/** Tests only: a new launch. */
export function resetGate(): void {
  useGate.setState({ resolved: false, entered: false, tabsMounted: false });
}

type TestMember = NonNullable<ReturnType<typeof useAccount.getState>["user"]>;

/**
 * Tests only: an app-level render (renderRouter) that opens on the tabs, as a launch with a
 * kept sign-in does, without the Keychain or the server. Call it before each renderRouter;
 * the root resets the gate when it unmounts. Signed out, an app-level render shows the landing.
 */
export function signedInForTests(
  user: TestMember = {
    id: "test-member",
    email: "emma.dawson@example.com",
    firstName: "Emma",
    lastName: "Dawson",
    emailVerified: true,
  },
): void {
  useAccount.setState({ user, agreementRequired: false });
  useGate.setState({ resolved: true, entered: true, tabsMounted: false });
  skipBootForTests();
}
