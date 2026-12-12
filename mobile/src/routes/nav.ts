import { useRouter, useSegments, type Href, type ImperativeRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";

/**
 * Navigation inside the tabs (DESIGN-1.1 §2.2; four tabs in 1.2). Every tab has its own stack, and the pages
 * (prayers, saints, search, favorites, …) live in the shared group
 * app/(tabs)/(explore,parish,content,profile)/, so each tab has its own copy of them.
 * A plain path ("/prayers/hail-mary") is placed in the current tab's group, so the page opens
 * inside that tab and the tab bar stays. A link or a notification that arrives from outside
 * opens in the tab that owns its content.
 */

/** The four tabs (1.2), as the route groups that hold their stacks (app/(tabs)/(explore)/…). */
export const TAB_GROUPS = ["(explore)", "(parish)", "(content)", "(profile)"] as const;
export type TabGroup = (typeof TAB_GROUPS)[number];

/** Each tab's first page. Each exists in one group only, so these paths are left as they are. */
export const TAB_ROOTS: ReadonlyMap<string, TabGroup> = new Map([
  ["/", "(explore)"],
  ["/parish", "(parish)"],
  ["/my-content", "(content)"],
  ["/profile", "(profile)"],
]);

/** The path of a tab's first page (Explore's main page, where no tab is meant). */
export function firstPageOf(tab: TabGroup | null): string {
  return [...TAB_ROOTS].find(([, group]) => group === tab)?.[0] ?? "/";
}

/** Each tab's first page as its route segment ("" for Explore's index, which has none). */
const ROOT_SEGMENT: Readonly<Record<TabGroup, string>> = {
  "(explore)": "",
  "(parish)": "parish",
  "(content)": "my-content",
  "(profile)": "profile",
};

/**
 * Pure and tested: whether the focused route is a tab's first page (its segments:
 * ["(tabs)", "(explore)"] for Explore's main page, ["(tabs)", "(parish)", "parish"], …).
 */
export function isTabRoot(segments: readonly string[]): boolean {
  const tab = currentTab(segments);
  if (!tab) return false;
  const rest = segments.slice(2).filter((s) => s !== "index");
  const root = ROOT_SEGMENT[tab];
  return root === "" ? rest.length === 0 : rest.length === 1 && rest[0] === root;
}

/**
 * A page opened from a prayer reminder carries `?session=<reminderId>` (1.2 contract): its
 * header shows Back and Complete. Arriving from outside (a notification), it opens in My
 * Content, where the person's prayers live.
 */
export const SESSION_PARAM = "session";
const SESSION_QUERY = /(?:^|[?&])session=[^&#]+/;

/** The shared pages, by their first path segment, and the tab that owns each. */
const SHARED: ReadonlyMap<string, TabGroup> = new Map([
  ["prayers", "(explore)"],
  ["saints", "(explore)"],
  ["our-lady", "(explore)"],
  ["devotions", "(explore)"],
  ["novenas", "(explore)"],
  ["guides", "(explore)"],
  ["sacraments", "(explore)"],
  ["spiritual-life", "(explore)"],
  ["liturgy-history", "(explore)"],
  ["popes", "(explore)"],
  ["doctors", "(explore)"],
  ["rites", "(explore)"],
  ["explore", "(explore)"],
  ["i", "(explore)"],
  ["search", "(explore)"],
  ["calendar", "(explore)"],
  ["parishes", "(explore)"],
  ["hours", "(explore)"],
  ["favorites", "(content)"],
  ["downloads", "(content)"],
  ["reminders", "(content)"],
  ["support", "(profile)"],
  // The sources list is reached from Profile; one page's sources (/sources/for/<id>) belong
  // with the pages, in Explore (see owningTab).
  ["sources", "(profile)"],
]);

/**
 * The pages only one tab has, by their first path segment: Profile's own (1.4: its settings,
 * Account management, goals, milestones) and Saved's. They open in that tab whatever tab is
 * current, with its first page under them, so Back goes to Profile (or Saved) and never out of
 * the tab.
 */
const OWN_PAGES: ReadonlyMap<string, TabGroup> = new Map([
  ["profile", "(profile)"],
  ["saved", "(content)"],
]);

/** The one tab that has this page ("/profile/settings"), or null for any other path. */
function onlyTab(pathname: string): TabGroup | null {
  if (TAB_ROOTS.has(pathname)) return null;
  return OWN_PAGES.get(pathname.split("/").filter(Boolean)[0] ?? "") ?? null;
}

function split(path: string): { pathname: string; rest: string } {
  const cut = path.search(/[?#]/);
  const pathname = (cut === -1 ? path : path.slice(0, cut)).replace(/\/+$/, "") || "/";
  return { pathname, rest: cut === -1 ? "" : path.slice(cut) };
}

/**
 * The tab that owns a page (used when no tab is current: a link, a notification, a root
 * screen). Null for a tab's first page and for anything that is not a page of the tabs.
 */
export function owningTab(path: string): TabGroup | null {
  const { pathname, rest } = split(path);
  if (TAB_ROOTS.has(pathname)) return null;
  const only = onlyTab(pathname);
  if (only) return only;
  if (SESSION_QUERY.test(rest.split("#")[0] ?? "")) {
    return SHARED.has(pathname.split("/").filter(Boolean)[0] ?? "") ? "(content)" : null;
  }
  const parts = pathname.split("/").filter(Boolean);
  const first = parts[0] ?? "";
  if (first === "sources" && parts[1] === "for") return "(explore)";
  return SHARED.get(first) ?? null;
}

/** The current tab, from the focused route's segments (["(tabs)", "(explore)", …]). */
export function currentTab(segments: readonly string[]): TabGroup | null {
  if (segments[0] !== "(tabs)") return null;
  const group = segments[1] as TabGroup | undefined;
  return group && (TAB_GROUPS as readonly string[]).includes(group) ? group : null;
}

function placePath(path: string, group: TabGroup | null): string {
  // Relative paths and paths that already name their group are left as given.
  if (!path.startsWith("/") || path.startsWith("/(")) return path;
  const { pathname, rest } = split(path);
  // The whole path: a reminder's `?session=` decides the owner (My Content).
  const owner = owningTab(path);
  if (!owner) return path; // a tab root, account/…, verify-email, or an unknown path
  return `/(tabs)/${onlyTab(pathname) ?? group ?? owner}${pathname}${rest}`;
}

/**
 * `href` placed in `group` when it is a shared page (in the owning tab when `group` is
 * null); a page only one tab has, in that tab. Tab roots, root routes (account/…,
 * verify-email), relative paths and paths that already name a group are returned unchanged.
 */
export function inTab(href: Href, group: TabGroup | null): Href {
  if (typeof href === "string") return placePath(href, group);
  const pathname = placePath(href.pathname, group);
  return pathname === href.pathname ? href : { ...href, pathname };
}

/** An incoming route (a link, a notification) placed in the tab that owns its content. */
export function inOwningTab(route: string): string {
  return placePath(route, null);
}

/** Pure and tested: whether a path is a tab's first page ("/parish", "/parish?choose=1"). */
export function isFirstPage(href: Href): boolean {
  return TAB_ROOTS.has(split(typeof href === "string" ? href : href.pathname).pathname);
}

export type Nav = Pick<
  ImperativeRouter,
  "push" | "navigate" | "replace" | "back" | "canGoBack" | "dismissTo"
>;
type Go = (...args: Parameters<ImperativeRouter["push"]>) => void;

/**
 * What expo-router itself passes when a link arrives (build/fork/useLinking.native.js): a page
 * that is open already is gone back to, and what stands over it closes. It has no public name;
 * __tests__/warm-links.test.tsx fails should an update of the router drop it.
 */
const CLOSE_WHAT_COVERS: object = { __internal__popToNavigator: true };

/**
 * Opens a page that something outside the tabs asked for (a link, a reminder's tap) in the
 * tabs that are showing: in its own tab, with that tab's first page under it. Left to itself
 * the router opens a link without that page when its tab has not been opened yet (Android
 * makes a tab's pages when the tab is first chosen): Back then left the tab, and Profile's
 * first page could not be reached at all. Whatever stands over the tabs (the Agreement, an
 * account page) closes first, as it does for the router's own links: opened without that, the
 * page came in a second copy of the tabs, over the first.
 */
export function openFromOutside(nav: Pick<Nav, "navigate">, route: string): void {
  const options = { withAnchor: true, ...CLOSE_WHAT_COVERS };
  nav.navigate(route as Href, options);
}

/** The same page asked for this soon again is one press that came twice: it opens once. */
const SAME_PRESS_MS = 600;

/** Tells a press that came twice from one that asks for the same page again. */
function onePageAPress() {
  let route = "";
  let last: { page: string; from: string; at: number } | null = null;
  let closedAt = Number.NEGATIVE_INFINITY;
  const closing = () => {
    const since = Date.now() - closedAt;
    return since >= 0 && since < SAME_PRESS_MS;
  };
  return {
    /** Whether this page has just been closed, and is on its way out with its Back on it. */
    closing,
    /** Whether Back closes a page: not when the same press has just closed this one. */
    closes: (): boolean => {
      if (closing()) return false;
      closedAt = Date.now();
      return true;
    },
    /** Whether this page is to be opened: not when the same press has just opened it. */
    opens: (href: Href): boolean => {
      const page = typeof href === "string" ? href : JSON.stringify(href);
      const now = Date.now();
      const since = last?.page === page ? now - last.at : -1;
      if (since >= 0 && since < SAME_PRESS_MS) return false;
      last = { page, from: route, at: now };
      return true;
    },
    /** The route that is open now. Back where a page was opened from, the next press is new. */
    nowAt: (open: string): void => {
      route = open;
      if (last?.from === open) last = null;
    },
  };
}

/**
 * The same API as expo-router's `useRouter()`; plain paths go into the current tab, a tab's
 * first page is gone back to in its tab, a row pressed twice at once opens its page once, and Back
 * pressed twice at once closes its own page only. Use it everywhere in app/ and src/ (eslint
 * refuses `useRouter` from expo-router there).
 */
export function useNav(): Nav {
  const router = useRouter();
  const segments = useSegments() as readonly string[];
  const group = currentTab(segments);
  const route = segments.join("/");
  const [presses] = useState(onePageAPress);
  useEffect(() => presses.nowAt(route), [presses, route]);
  return useMemo<Nav>(() => {
    // A page placed in a tab whose stack has not opened yet gets the tab's first page under
    // it (withAnchor), so Back always lands in the tab. Anything left as it is goes through
    // exactly as it was asked for.
    const go =
      (fn: Go): Go =>
      (href, options) => {
        const placed = inTab(href, group);
        if (placed !== href) return fn(placed, { withAnchor: true, ...options });
        return options === undefined ? fn(href) : fn(href, options);
      };
    // A tab has one first page. Left to the router, a second one came over whatever is open in
    // that tab, without a Back of its own.
    const opening = (fn: Go): Go => {
      const inItsTab = go(fn);
      return (href, options) =>
        isFirstPage(href)
          ? router.navigate(href, { ...options, ...CLOSE_WHAT_COVERS })
          : inItsTab(href, options);
    };
    const push = opening((...a) => router.push(...a));
    return {
      push: (...a) => {
        if (presses.opens(a[0])) push(...a);
      },
      navigate: opening((...a) => router.navigate(...a)),
      replace: go((...a) => router.replace(...a)),
      dismissTo: go((...a) => router.dismissTo(...a)),
      back: (...args) => {
        if (presses.closes()) router.back(...args);
      },
      // While the page is on its way out, its Back is the same press: never the way to Explore
      // that a page without one under it has.
      canGoBack: () => presses.closing() || router.canGoBack(),
    };
  }, [router, group, presses]);
}
