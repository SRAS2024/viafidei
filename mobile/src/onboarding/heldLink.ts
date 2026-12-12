import { useEffect } from "react";

import { hourOrFirstPage } from "@/hours/availability";
import { openFromOutside, useNav } from "@/routes/nav";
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
  return route === "/verify-email" || route.startsWith("/verify-email?");
}

/** Opens a page in its tab while the tabs are showing (they set it: useOpenHeldLink). */
let openInTabs: ((route: string) => void) | null = null;

/**
 * On the current state: the route to open now. While the tabs are not showing, a content
 * link waits for them. At a cold start (`initial`) the router still needs a first route: "/"
 * (the gate shows the landing or the tabs). While the app is open: nothing ("", which the router
 * ignores), so what is on screen (the landing, a half-filled Log in, the doors opening) stays as
 * it is; a "/" to the guarded tabs would put a second landing over it. The main page itself
 * needs nothing while the landing stands for it.
 *
 * A link that arrives while the tabs are showing is opened by the tabs, not by the router
 * (openFromOutside: the tab's first page goes under it), which gets nothing. A tab's own first
 * page and verify-email stay with the router.
 */
export function routeNow(route: string, initial = true): string {
  if (opensOverLanding(route)) return route;
  if (tabsShowing()) {
    if (initial || !openInTabs || !route.startsWith("/(tabs)/")) return route;
    openInTabs(route);
    return "";
  }
  if (route !== "/") holdLink(route);
  return initial ? "/" : "";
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
 * For +native-intent: an incoming route, or (while it waits for the tabs) "/" at a cold start
 * and "" while the app is open (routeNow). At a cold start nothing is mounted yet, so a content
 * link always waits and the tabs open it (signed in: at once; signed out: after the sign-in).
 * The answer waits for the saved settings (the splash is still up).
 */
export function placeIncoming(route: string, initial = true): string | Promise<string> {
  if (useSettings.persist.hasHydrated()) return routeNow(route, initial);
  return settingsHydrated().then(() => routeNow(route, initial));
}

/**
 * Mounted by the tab layouts (iOS and Android both call it): it marks the tabs as showing
 * (tabsShowing(), true exactly while they are mounted), the held link opens in its own tab,
 * its first page under it, and a link that arrives from now on opens the same way.
 */
export function useOpenHeldLink(): void {
  const router = useNav();
  useEffect(() => {
    markTabsMounted(true);
    return () => markTabsMounted(false);
  }, []);
  useEffect(() => {
    openInTabs = (route) => openFromOutside(router, hourOrFirstPage(route));
    return () => {
      openInTabs = null;
    };
  }, [router]);
  useEffect(() => {
    const route = takeHeldLink();
    if (!route) return undefined;
    let opened = false;
    // After the tabs' first page has been named by the screen reader.
    const timer = setTimeout(() => {
      opened = true;
      router.push(hourOrFirstPage(route), { withAnchor: true });
    }, 400);
    return () => {
      clearTimeout(timer);
      if (!opened) holdLink(route);
    };
  }, [router]);
}
