import { useEffect } from "react";

import { useNav } from "@/routes/nav";
import { useSettings } from "@/store/settings";

/**
 * A content link (a prayer, a parish, …) that arrives before the first-open flow is over
 * (DESIGN-1.1 §2.2, §3.1) waits here, in memory only, and opens in its tab once the tabs are
 * on screen. A verify-email link is not held: that screen opens over the first-open screens.
 */
let held: string | null = null;

export function holdLink(route: string): void {
  held = route;
}

export function takeHeldLink(): string | null {
  const route = held;
  held = null;
  return route;
}

/** The splash waits this long at most for saved settings (as the root layout does). */
const HYDRATION_CAP_MS = 4000;

function opensOverOnboarding(route: string): boolean {
  return route === "/" || route === "/verify-email" || route.startsWith("/verify-email?");
}

/** Pure on the current settings: the route to open now ("/" while the flow is not over). */
export function routeNow(route: string): string {
  if (useSettings.getState().onboardingDone || opensOverOnboarding(route)) return route;
  holdLink(route);
  return "/";
}

function settingsHydrated(): Promise<void> {
  return new Promise((resolve) => {
    const cap = setTimeout(resolve, HYDRATION_CAP_MS);
    const unsub = useSettings.persist.onFinishHydration(() => {
      clearTimeout(cap);
      unsub();
      resolve();
    });
    // Hydration may have finished between the check and the subscription.
    if (useSettings.persist.hasHydrated()) {
      clearTimeout(cap);
      unsub();
      resolve();
    }
  });
}

/**
 * For +native-intent: an incoming route, or "/" while it waits for the first-open flow. At a
 * cold start the saved settings may still be loading; the answer then waits for them (the
 * splash is still up).
 */
export function placeIncoming(route: string): string | Promise<string> {
  if (useSettings.persist.hasHydrated()) return routeNow(route);
  return settingsHydrated().then(() => routeNow(route));
}

/** Mounted by the tab layouts: the held link opens in its own tab, its first page under it. */
export function useOpenHeldLink(): void {
  const router = useNav();
  useEffect(() => {
    const route = takeHeldLink();
    if (!route) return undefined;
    let opened = false;
    // After the tabs' first page has been named by the screen reader.
    const timer = setTimeout(() => {
      opened = true;
      router.push(route, { withAnchor: true });
    }, 400);
    return () => {
      clearTimeout(timer);
      if (!opened) holdLink(route);
    };
  }, [router]);
}
