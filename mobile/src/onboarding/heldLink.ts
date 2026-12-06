import { useEffect } from "react";

import { useNav } from "@/routes/nav";
import { useSettings } from "@/store/settings";
import { markTabsMounted, tabsShowing } from "./gate";

/**
 * A content link (a prayer, a parish, a reminder's page, …) that arrives while the tabs are
 * not showing (signed out on the landing, still entering, or a launch that has not opened them
 * yet) waits here, in memory only, and opens in its tab once the tabs are on screen
 * (DESIGN-1.1 §2.2; 1.2 sign-in wall). A verify-email link is not held: that page opens over
 * the landing.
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

function opensOverLanding(route: string): boolean {
  return route === "/" || route === "/verify-email" || route.startsWith("/verify-email?");
}

/** Pure on the current state: the route to open now ("/" while the tabs are not showing). */
export function routeNow(route: string): string {
  if (tabsShowing() || opensOverLanding(route)) return route;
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
 * For +native-intent: an incoming route, or "/" while it waits for the tabs. At a cold start
 * nothing is mounted yet, so a content link always waits and the tabs open it (signed in: at
 * once; signed out: after the sign-in). The answer waits for the saved settings (the splash
 * is still up).
 */
export function placeIncoming(route: string): string | Promise<string> {
  if (useSettings.persist.hasHydrated()) return routeNow(route);
  return settingsHydrated().then(() => routeNow(route));
}

/**
 * Mounted by the tab layouts (iOS and Android both call it): it marks the tabs as showing
 * (tabsShowing(), true exactly while they are mounted), and the held link opens in its own
 * tab, its first page under it.
 */
export function useOpenHeldLink(): void {
  const router = useNav();
  useEffect(() => {
    markTabsMounted(true);
    return () => markTabsMounted(false);
  }, []);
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
