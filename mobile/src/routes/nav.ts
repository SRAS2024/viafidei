import { useRouter, useSegments, type Href, type ImperativeRouter } from "expo-router";
import { useMemo } from "react";

/**
 * Navigation inside the tabs (DESIGN-1.1 §2.2). Every tab has its own stack, and the pages
 * (prayers, saints, search, favorites, …) live in the shared group
 * app/(tabs)/(today,prayers,calendar,parish,profile)/, so each tab has its own copy of them.
 * A plain path ("/prayers/hail-mary") is placed in the current tab's group, so the page opens
 * inside that tab and the tab bar stays. A link or a notification that arrives from outside
 * opens in the tab that owns its content.
 */

/** The five tabs, as the route groups that hold their stacks (app/(tabs)/(today)/…). */
export const TAB_GROUPS = ["(today)", "(prayers)", "(calendar)", "(parish)", "(profile)"] as const;
export type TabGroup = (typeof TAB_GROUPS)[number];

/** Each tab's first page. Each exists in one group only, so these paths are left as they are. */
export const TAB_ROOTS: ReadonlyMap<string, TabGroup> = new Map([
  ["/", "(today)"],
  ["/prayers", "(prayers)"],
  ["/calendar", "(calendar)"],
  ["/parish", "(parish)"],
  ["/profile", "(profile)"],
]);

/** The shared pages, by their first path segment, and the tab that owns each. */
const SHARED: ReadonlyMap<string, TabGroup> = new Map([
  ["prayers", "(prayers)"],
  ["saints", "(prayers)"],
  ["our-lady", "(prayers)"],
  ["devotions", "(prayers)"],
  ["novenas", "(prayers)"],
  ["guides", "(prayers)"],
  ["sacraments", "(prayers)"],
  ["spiritual-life", "(prayers)"],
  ["liturgy-history", "(prayers)"],
  ["popes", "(prayers)"],
  ["doctors", "(prayers)"],
  ["rites", "(prayers)"],
  ["explore", "(prayers)"],
  ["i", "(prayers)"],
  ["search", "(prayers)"],
  ["parishes", "(parish)"],
  ["hours", "(today)"],
  ["favorites", "(profile)"],
  ["downloads", "(profile)"],
  ["reminders", "(profile)"],
  ["support", "(profile)"],
  // The sources list is reached from Profile; one page's sources (/sources/for/<id>) belong
  // with the pages, in Prayers (see owningTab).
  ["sources", "(profile)"],
]);

function split(path: string): { pathname: string; rest: string } {
  const cut = path.search(/[?#]/);
  const pathname = (cut === -1 ? path : path.slice(0, cut)).replace(/\/+$/, "") || "/";
  return { pathname, rest: cut === -1 ? "" : path.slice(cut) };
}

/**
 * The tab that owns a shared page (used when no tab is current: a link, a notification, a
 * root screen). Null for anything that is not a shared page.
 */
export function owningTab(path: string): TabGroup | null {
  const { pathname } = split(path);
  if (TAB_ROOTS.has(pathname)) return null;
  const parts = pathname.split("/").filter(Boolean);
  const first = parts[0] ?? "";
  if (first === "sources" && parts[1] === "for") return "(prayers)";
  return SHARED.get(first) ?? null;
}

/** The current tab, from the focused route's segments (["(tabs)", "(prayers)", …]). */
export function currentTab(segments: readonly string[]): TabGroup | null {
  if (segments[0] !== "(tabs)") return null;
  const group = segments[1] as TabGroup | undefined;
  return group && (TAB_GROUPS as readonly string[]).includes(group) ? group : null;
}

function placePath(path: string, group: TabGroup | null): string {
  // Relative paths and paths that already name their group are left as given.
  if (!path.startsWith("/") || path.startsWith("/(")) return path;
  const { pathname, rest } = split(path);
  const owner = owningTab(pathname);
  if (!owner) return path; // a tab root, account/…, verify-email, or an unknown path
  return `/(tabs)/${group ?? owner}${pathname}${rest}`;
}

/**
 * `href` placed in `group` when it is a shared page (in the owning tab when `group` is
 * null). Tab roots, root routes (account/…, verify-email), relative paths and paths that
 * already name a group are returned unchanged.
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

export type Nav = Pick<
  ImperativeRouter,
  "push" | "navigate" | "replace" | "back" | "canGoBack" | "dismissTo"
>;
type Go = (...args: Parameters<ImperativeRouter["push"]>) => void;

/**
 * The same API as expo-router's `useRouter()`; plain paths go into the current tab. Use it
 * everywhere in app/ and src/ (eslint refuses `useRouter` from expo-router there).
 */
export function useNav(): Nav {
  const router = useRouter();
  const group = currentTab(useSegments() as readonly string[]);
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
    return {
      push: go((...a) => router.push(...a)),
      navigate: go((...a) => router.navigate(...a)),
      replace: go((...a) => router.replace(...a)),
      dismissTo: go((...a) => router.dismissTo(...a)),
      back: (...args) => router.back(...args),
      canGoBack: () => router.canGoBack(),
    };
  }, [router, group]);
}
