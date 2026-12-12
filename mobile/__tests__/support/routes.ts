/**
 * For the tests that draw the whole app on iPhone and on Android: each system's own routes (an
 * Android tab makes its pages only when it is first chosen), and the pages that are open.
 */
import type { ErrorBoundaryProps } from "expo-router";
import path from "node:path";
import type { ComponentType } from "react";

const APP = path.join(__dirname, "..", "..", "app");

/** The app's routes as `os` has them: the test renderer picks every .ios.tsx file itself. */
export function routesOn(os: "ios" | "android") {
  if (os === "ios") return APP;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const context = require("expo-router/build/testing-library/require-context-ponyfill").default(
    APP,
  ) as { (key: string): never; keys: () => string[] };
  const routes: Record<
    string,
    ComponentType & { ErrorBoundary?: ComponentType<ErrorBoundaryProps> }
  > = {};
  for (const key of context.keys()) {
    if (!/\.ios\.tsx$/.test(key)) {
      routes[key.replace(/^\.\//, "").replace(/\.tsx?$/, "")] = context(key);
    }
  }
  return routes;
}

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
export type Rendered = { getRouterState: () => unknown; getPathname: () => string };

/** The pages in a tab's stack, its first page first; null while the tab has not been opened. */
export function stackOf(r: Rendered, tab: string): string[] | null {
  const find = (s: NavState | undefined): string[] | null => {
    for (const route of s?.routes ?? []) {
      if (route.name === tab) return route.state ? route.state.routes.map((x) => x.name) : null;
      const hit = find(route.state);
      if (hit) return hit;
    }
    return null;
  };
  return find(r.getRouterState() as NavState);
}

/** The pages in the root stack (the tabs, and whatever stands over them). */
export function rootOf(r: Rendered): string[] {
  const root = r.getRouterState() as NavState;
  return (root.routes[0]?.state?.routes ?? []).map((x) => x.name);
}
