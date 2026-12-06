import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { Platform } from "react-native";

import { getSession } from "@/api";
import { useSettings } from "@/store/settings";
import {
  readPlan,
  STEP_PATHS,
  useOnboarding,
  type OnboardingStep,
  type PermissionState,
  type PlanSources,
} from "./plan";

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
 * first-open answers then keeps it from being asked twice.
 */
export function notificationState(answer: unknown, os: string, osVersion: number): PermissionState {
  const state = permissionState(answer);
  if (os !== "android" || osVersion < 33 || state === "granted") return state;
  const canAskAgain = (answer as { canAskAgain?: unknown } | null)?.canAskAgain;
  return canAskAgain === false ? "denied" : "undetermined";
}

/** This device's answers: the permissions as the system holds them, and a kept sign-in. */
export function deviceSources(): PlanSources {
  const version = Platform.Version;
  const osVersion = typeof version === "number" ? version : parseInt(String(version), 10) || 0;
  return {
    location: async () => permissionState(await Location.getForegroundPermissionsAsync()),
    notifications: async () =>
      notificationState(await Notifications.getPermissionsAsync(), Platform.OS, osVersion),
    signedIn: () => getSession().signedIn(),
    os: Platform.OS,
    osVersion,
    answered: useSettings.getState().onboardingAnswered,
  };
}

export type Gate = {
  /** Settings are read and the plan is known (the splash can go). */
  ready: boolean;
  /** The first-open flow is over: the tabs. */
  done: boolean;
  step: OnboardingStep | null;
  /** Where a screen the gate closes goes instead: the current step, or Today. */
  entry: string;
};

/**
 * The root gate (DESIGN-1.1 §3.1): once the saved settings are read, a device that has not
 * finished the first-open flow reads its plan (under the splash), and the root stack shows
 * the plan's first step; the tabs are not mounted until the flow is over.
 */
export function useOnboardingGate(hydrated: boolean, sources = deviceSources): Gate {
  const done = useSettings((s) => s.onboardingDone);
  const plan = useOnboarding((s) => s.plan);
  const step = useOnboarding((s) => s.step);
  useEffect(() => {
    if (!hydrated || done || plan) return undefined;
    let live = true;
    void readPlan(sources()).then((p) => {
      if (live && !useSettings.getState().onboardingDone) useOnboarding.getState().begin(p);
    });
    return () => {
      live = false;
    };
  }, [hydrated, done, plan, sources]);
  return {
    ready: hydrated && (done || plan !== null),
    done,
    step,
    entry: !done && step ? STEP_PATHS[step] : "/",
  };
}

/**
 * Whether the tabs are showing (1.2 contract, stream B keeps it true to its gate): a link that
 * arrives before then waits (holdLink) and the tabs open it when they mount.
 */
export function tabsShowing(): boolean {
  return useSettings.getState().onboardingDone;
}
