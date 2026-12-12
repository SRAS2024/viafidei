import { useSegments } from "expo-router";
import { useEffect } from "react";
import { create } from "zustand";

import { hourOrFirstPage } from "@/hours/availability";
import { openFromOutside, useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { markTabsMounted, tabsShowing } from "./gate";

/**
 * What waits for the tabs, in memory only. One thing opens at a time: the code page that follows
 * Create account, then the two questions of the first entry (FirstEntry.tsx), then the link.
 */
type Waiting = {
  /**
   * The code page, for the member who has just signed up: it opens over the tabs as soon as they
   * show. It is forgotten with that login, and once the address is verified (the email's link was
   * tapped before the page had opened): it has nothing left to ask.
   */
  codePage: string | null;
  /**
   * A content link (a prayer, a parish, a reminder's page, …) that arrived while the tabs were
   * not showing (signed out on the landing, still entering, a launch that has not opened them
   * yet) or during the first entry. It opens in its tab once nothing is asked any more
   * (DESIGN-1.1 §2.2; 1.2 sign-in wall). A verify-email link is not held: that page opens over
   * the landing.
   */
  link: string | null;
};
const useWaiting = create<Waiting>()(() => ({ codePage: null, link: null }));

function take(which: keyof Waiting): string | null {
  const route = useWaiting.getState()[which];
  if (route !== null) useWaiting.setState({ [which]: null });
  return route;
}

export function holdLink(route: string): void {
  useWaiting.setState({ link: route });
}

export function takeHeldLink(): string | null {
  return take("link");
}

/** After Create account. `emailSent` false: the server could not send the verification email. */
export function holdCodePage(emailSent: boolean | null): void {
  if (useAccount.getState().user?.emailVerified) return;
  useWaiting.setState({ codePage: `/account/verify-email${emailSent === false ? "?sent=0" : ""}` });
}

export function takeCodePage(): string | null {
  return take("codePage");
}

useAccount.subscribe((s, prev) => {
  if (s.user?.id !== prev.user?.id || s.user?.emailVerified) takeCodePage();
});

/** The email's link is open: over the tabs, or over the landing (tapped while its doors opened). */
export function useEmailLinkOpen(): boolean {
  return (useSegments() as readonly string[])[0] === "verify-email";
}

/** Nothing stands over the tabs (an account page, an email's link), and no code page is to come. */
export function useNothingOverTabs(): boolean {
  const onTabs = (useSegments() as readonly string[])[0] === "(tabs)";
  const codePage = useWaiting((w) => w.codePage !== null);
  return onTabs && !codePage;
}

/**
 * Whether a page that something outside the app asks for (a link, a notification) can open now:
 * the tabs are showing, and the first entry is behind the person. Otherwise it waits (holdLink).
 */
export function opensNow(): boolean {
  const { onboardingDone } = useSettings.getState();
  return tabsShowing() && onboardingDone && useWaiting.getState().codePage === null;
}

/** The splash waits this long at most for saved settings (as the root layout does). */
const HYDRATION_CAP_MS = 4000;

function opensOverLanding(route: string): boolean {
  return route === "/verify-email" || route.startsWith("/verify-email?");
}

/** Opens a page in its tab while the tabs are showing (they set it: useOpenHeldLink). */
let openInTabs: ((route: string) => void) | null = null;

/**
 * On the current state: the route to open now. While the tabs are not showing, or the first entry
 * is still going on over them, a content link waits. At a cold start (`initial`) the router
 * still needs a first route: "/" (the gate shows the landing or the tabs). While the app is open:
 * nothing ("", which the router ignores), so what is on screen (the landing, a half-filled Log
 * in, the doors opening, the code page) stays as it is; a "/" to the guarded tabs would put a
 * second landing over it. The main page itself needs nothing: it is what comes next.
 *
 * Any later link is opened by the tabs, not by the router (openFromOutside: the tab's first page
 * goes under it), which gets nothing. A tab's own first page and verify-email stay with the
 * router.
 */
export function routeNow(route: string, initial = true): string {
  if (opensOverLanding(route)) return route;
  if (opensNow()) {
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
 * What waits opens this soon after the tabs show (or come back to the front): before their own
 * heading takes the screen reader (450 ms), so only the page that opens is named.
 */
const HELD_OPENS_AFTER_MS = 400;

/**
 * Mounted by the tab layouts (iOS and Android both call it): it marks the tabs as showing
 * (tabsShowing(), true exactly while they are mounted) and opens what waits for them, one thing
 * after another: the code page over the tabs; then, once that has closed and the first entry's
 * questions are answered, the held link in its own tab, that tab's first page under it. A link
 * that arrives from then on opens the same way.
 */
export function useOpenHeldLink(): void {
  const router = useNav();
  const onTabs = (useSegments() as readonly string[])[0] === "(tabs)";
  const answered = useSettings((s) => s.onboardingDone);
  const { codePage, link } = useWaiting();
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
  const next = !onTabs ? null : codePage ? "codePage" : answered && link ? "link" : null;
  useEffect(() => {
    if (!next) return undefined;
    const timer = setTimeout(() => {
      const route = take(next);
      if (!route) return;
      if (next === "codePage") router.push(route);
      else openInTabs?.(route);
    }, HELD_OPENS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [next, router]);
}
