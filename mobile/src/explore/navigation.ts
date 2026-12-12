import { useNavigation, useRootNavigationState } from "expo-router";

import type { TabGroup } from "@/routes/nav";
import { sectionForItem } from "@/screens/sections";

/**
 * Explore's own moves (1.2, E3–E5): the bookshelf menu keeps the Explore stack bounded, and
 * the lockup goes back to the main page from anywhere (1.4: Explore's Profile button to
 * Profile's, the same way). They act on React Navigation's state (the stack under the current
 * page, the tab bar above it), which expo-router's paths cannot say.
 */

/** The navigation calls used here (a stack's or the tab bar's navigation object). */
export type NavLike = {
  getState: () => unknown;
  getParent: () => NavLike | undefined;
  dispatch: (action: { type: string; payload?: unknown; target?: string }) => void;
  navigate: (name: string) => void;
  /** This page is the one on screen. */
  isFocused?: () => boolean;
};

type RouteLike = {
  key: string;
  name: string;
  params?: Record<string, unknown>;
  state?: StateLike;
};
type StateLike = { key?: string; index?: number; routes: RouteLike[]; type?: string };

// A unit test's expo-router mock may not have useNavigation (nor a navigator to give).
const useNavigationOrNull: () => NavLike | null =
  typeof useNavigation === "function"
    ? () => {
        try {
          return useNavigation() as unknown as NavLike;
        } catch {
          return null;
        }
      }
    : () => null;

/**
 * The navigation object of the page this is drawn in (its stack), or null where there is none
 * (a component drawn alone, as in a unit test).
 */
export function usePageNavigation(): NavLike | null {
  return useNavigationOrNull();
}

/** The menu's first page in Explore's stack (app/(tabs)/(explore)/menu.tsx). */
export const MENU_ROUTE = "menu";

/**
 * Pure and tested: the stack to keep when a choice is made in the menu (E3/E4, 1.3.1 M2.5:
 * "no unbounded stack"). The choice is made on the menu's first page (Guides) or on a content
 * type's page above it (a section, or its search's results); under the menu may be pages
 * opened from an earlier visit to it ([main page, menu, Prayers' page, Litanies, menu,
 * Saints' page]). Only the first page and the menu's own pages from the topmost menu up are
 * kept, so the choice lands as [main page, menu, chosen page] or [main page, menu, type's
 * page, chosen page]. Null when there is nothing to remove.
 */
export function prunedForChoice<S extends { index?: number; routes: readonly { name: string }[] }>(
  state: S,
): S | null {
  const top = state.index ?? state.routes.length - 1;
  let menu = top;
  while (menu > 0 && state.routes[menu]!.name !== MENU_ROUTE) menu--;
  // No menu, or the menu already right above the first page: nothing to take out.
  if (menu <= 1) return null;
  const routes = [state.routes[0]!, ...state.routes.slice(menu, top + 1)];
  return { ...state, routes, index: routes.length - 1 };
}

/** Removes the pages between the first page and the menu, before the menu opens a choice. */
export function pruneUnderMenu(navigation: NavLike | null): void {
  if (!navigation) return;
  const state = navigation.getState() as StateLike | undefined;
  const pruned = state ? prunedForChoice(state) : null;
  if (pruned) navigation.dispatch({ type: "RESET", payload: pruned });
}

/**
 * A tab's first page, from any page of any tab: that tab's stack goes back to its first page
 * (with the usual slide when the tab is on screen), then the tab is chosen. Opened by its path
 * instead ("/profile" while a page of Profile is open in its tab), the router puts a second
 * first page over that page, and Back goes down through both. False when there is no
 * navigation to act on (the caller then opens the path).
 */
export function goToTab(navigation: NavLike | null, tab: TabGroup): boolean {
  let tabs: NavLike | undefined = navigation ?? undefined;
  while (tabs) {
    const state = tabs.getState() as StateLike | undefined;
    if (state?.routes?.some((r) => r.name === tab)) break;
    tabs = tabs.getParent();
  }
  if (!tabs) return false;
  const stack = (tabs.getState() as StateLike).routes.find((r) => r.name === tab)?.state;
  if (stack?.key && (stack.index ?? 0) > 0) {
    tabs.dispatch({ type: "POP_TO_TOP", target: stack.key });
  }
  tabs.navigate(tab);
  return true;
}

/** The lockup (E5): the Explore main page, from any page of any tab. */
export function goToMainPage(navigation: NavLike | null): boolean {
  return goToTab(navigation, "(explore)");
}

/**
 * A choice on the menu's first page, so the page it opens can turn the X into its back arrow
 * (E4; 1.3.1 M2.2, M2.3: a content type's page, or the Guides list). A choice on a type's page
 * is not noted: that page already shows the arrow, so the page it opens has the arrow from
 * the start (M2.4).
 */
let choiceAt = 0;
const CHOICE_FRESH_MS = 1500;

export function noteMenuChoice(now = Date.now()): void {
  choiceAt = now;
}

/** True once, for the page opened by the menu's latest choice (taken when its header mounts). */
export function takeMenuChoice(now = Date.now()): boolean {
  const fresh = choiceAt > 0 && now - choiceAt < CHOICE_FRESH_MS;
  choiceAt = 0;
  return fresh;
}

/** Explore's stack in a navigation state (the route "(explore)" anywhere under it). */
export function exploreStackOf(state: unknown): StateLike | undefined {
  const routes = (state as StateLike | undefined)?.routes;
  if (!routes) return undefined;
  for (const route of routes) {
    if (route.name === "(explore)") return route.state;
    const found = exploreStackOf(route.state);
    if (found) return found;
  }
  return undefined;
}

/**
 * Pure and tested: the page the menu was opened from, in Explore's stack (the route under the
 * topmost menu; a content type's page above the menu sees the same one).
 */
export function routeUnderMenu(stack: StateLike | undefined): RouteLike | undefined {
  const routes = stack?.routes ?? [];
  for (let i = routes.length - 1; i > 0; i--) {
    if (routes[i]!.name === MENU_ROUTE) return routes[i - 1];
  }
  return undefined;
}

// A unit test's expo-router mock may not have it.
const useRootStateOrNull: () => unknown =
  typeof useRootNavigationState === "function" ? () => useRootNavigationState() : () => null;

/** The route the menu was opened from, kept current as the navigation state changes. */
export function useRouteUnderMenu(): RouteLike | undefined {
  return routeUnderMenu(exploreStackOf(useRootStateOrNull()));
}

/**
 * Pure and tested: the menu entry for the page the menu was opened from, so that entry is
 * marked as the current one, as the website's menu marks it (aria-current): a section's list,
 * and any page inside it (a prayer's page marks Prayers; a parish's, Parishes), found as the
 * item page finds the section its search covers (sectionForItem).
 */
export function entryForRoute(
  route: { name: string; params?: Record<string, unknown> } | undefined,
): string | null {
  if (!route) return null;
  const name = route.name.replace(/\/index$/, "");
  if (name === "index") return "home";
  if (name === "explore/[section]") {
    const section = route.params?.section;
    return typeof section === "string" ? section : null;
  }
  if (name === "calendar" || name === "parishes") return name;
  const item = /^([a-z-]+)\/\[slug\]$/.exec(name);
  return item ? (sectionForItem(item[1]!) ?? null) : null;
}
