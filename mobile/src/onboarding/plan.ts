import { create } from "zustand";

import { useSettings } from "@/store/settings";

/**
 * The first-open flow (DESIGN-1.1 §3.1): on a fresh install, before the tabs exist, the app
 * explains and then asks for location and notifications (each only while the system has never
 * asked), then shows the welcome (unless a sign-in is already kept on this device). A refusal
 * just moves on; nothing is ever asked again by this flow.
 */
export type OnboardingStep = "location" | "notifications" | "welcome";
export type OnboardingPlan = Record<OnboardingStep, boolean>;

export const STEP_ORDER: readonly OnboardingStep[] = ["location", "notifications", "welcome"];

/** Each step's screen (root routes, outside the tabs). */
export const STEP_PATHS: Record<OnboardingStep, string> = {
  location: "/onboarding/location",
  notifications: "/onboarding/notifications",
  welcome: "/welcome",
};

export type PermissionState = "undetermined" | "granted" | "denied" | "unknown";

export type PlanSources = {
  /** expo-location's foreground (when in use) permission. */
  location: () => Promise<PermissionState>;
  /** expo-notifications' permission (iOS; Android 13+ POST_NOTIFICATIONS). */
  notifications: () => Promise<PermissionState>;
  /** A sign-in kept on this device (iOS keeps the Keychain after a reinstall). */
  signedIn: () => Promise<boolean>;
  /** "android" with an API level below 33 has no notification prompt at all. */
  os: string;
  osVersion: number;
  /** Steps this device already answered (a relaunch in the middle never asks again). */
  answered?: readonly OnboardingStep[];
};

/** How long one answer may take; one that is not known by then counts as never asked. */
export const PLAN_READ_CAP_MS = 1500;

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

/** Pure and tested: which steps this device needs. */
export async function readPlan(
  sources: PlanSources,
  capMs = PLAN_READ_CAP_MS,
): Promise<OnboardingPlan> {
  const [location, notifications, signedIn] = await Promise.all([
    capped(sources.location, "unknown" as PermissionState, capMs),
    capped(sources.notifications, "unknown" as PermissionState, capMs),
    capped(sources.signedIn, false, capMs),
  ]);
  // Android 12 and below have no notification prompt (they are allowed unless turned off).
  const noPrompt = sources.os === "android" && sources.osVersion < 33;
  const answered = sources.answered ?? [];
  const open = (s: PermissionState) => s === "undetermined" || s === "unknown";
  return {
    location: open(location) && !answered.includes("location"),
    notifications: !noPrompt && open(notifications) && !answered.includes("notifications"),
    welcome: !signedIn,
  };
}

/** The steps of a plan, in order. */
export function stepsOf(plan: OnboardingPlan): OnboardingStep[] {
  return STEP_ORDER.filter((step) => plan[step]);
}

/** The step after `step` in the plan, or null when the flow is over. */
export function nextStep(plan: OnboardingPlan, step: OnboardingStep | null): OnboardingStep | null {
  const steps = stepsOf(plan);
  if (step === null) return steps[0] ?? null;
  const at = steps.indexOf(step);
  return at < 0 ? (steps[0] ?? null) : (steps[at + 1] ?? null);
}

type OnboardingState = {
  plan: OnboardingPlan | null;
  /** The step on screen; null before the plan is known and once the flow is over. */
  step: OnboardingStep | null;
  /** The plan is known: the first step (or, with none, the flow is over at once). */
  begin: (plan: OnboardingPlan) => void;
  /** The current step is answered: the next one, or the end. */
  advance: (from: OnboardingStep) => void;
};

/** The flow is over on this device: the gate opens the tabs on Today. */
export function finishOnboarding(): void {
  useOnboarding.setState({ step: null });
  useSettings.getState().setOnboardingDone(true);
}

export const useOnboarding = create<OnboardingState>()((set, get) => ({
  plan: null,
  step: null,
  begin: (plan) => {
    const first = nextStep(plan, null);
    set({ plan, step: first });
    if (first === null) finishOnboarding();
  },
  advance: (from) => {
    const { plan, step } = get();
    // A step answers once: a late second answer (a double tap) changes nothing.
    if (!plan || step !== from) return;
    if (from !== "welcome") useSettings.getState().markOnboardingAnswered(from);
    const next = nextStep(plan, from);
    if (next === null) finishOnboarding();
    else set({ step: next });
  },
}));
