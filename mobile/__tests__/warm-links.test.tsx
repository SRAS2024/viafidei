/**
 * Pages opened from outside the tabs while the app is open (a link, a reminder's tap), on
 * iPhone and on Android, whose tab bar makes a tab's pages only when the tab is first chosen:
 *
 * - the page opens in the tab that has it, with that tab's first page under it, so Back never
 *   leaves the tab (1.4, design D2);
 * - whatever stands over the tabs (the Agreement, an account page) closes: there is one set of
 *   tabs, never a second one over the first;
 * - Explore's Profile button opens Profile itself, also when one of its pages is open there.
 *
 * The whole app is drawn, and the links arrive as the system's do, through expo-linking.
 */
import { router, type ErrorBoundaryProps } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import path from "node:path";
import type { ComponentType } from "react";
import { Platform } from "react-native";

import { signedInForTests } from "@/onboarding/gate";
import { openFromOutside } from "@/routes/nav";
import { useSettings } from "@/store/settings";

/**
 * The links' listeners, as expo-router registers them. Its test renderer has its own
 * expo-linking, so the listener is put on that one, before anything is drawn.
 */
let listeners: ((event: { url: string }) => void)[] = [];
// eslint-disable-next-line @typescript-eslint/no-require-imports
(require("expo-linking") as { addEventListener: unknown }).addEventListener = (
  _type: string,
  listener: (event: { url: string }) => void,
) => {
  listeners.push(listener);
  return {
    remove: () => {
      listeners = listeners.filter((l) => l !== listener);
    },
  };
};
const arrive = (url: string) =>
  act(async () => {
    listeners.forEach((listener) => listener({ url }));
  });

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "unknown" }),
      savedAgreement: async () => null,
      me: async () => null,
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");

/** The app's routes as Android has them: the test renderer picks every .ios.tsx file itself. */
function androidRoutes() {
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
type Rendered = { getRouterState: () => unknown; getPathname: () => string };
/** The pages in a tab's stack, its first page first; null while the tab has not been opened. */
function stackOf(r: Rendered, tab: string): string[] | null {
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
function rootOf(r: Rendered): string[] {
  const root = r.getRouterState() as NavState;
  return (root.routes[0]?.state?.routes ?? []).map((x) => x.name);
}

jest.setTimeout(30_000);
const was = Platform.OS;
const settle = (ms = 1000) => act(async () => jest.advanceTimersByTime(ms));

describe.each(["ios", "android"] as const)("on %s", (os) => {
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    useSettings.setState({ locale: null, onboarded: true } as never);
    signedInForTests();
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
  });

  async function open(): Promise<Rendered> {
    const r = await renderRouter(os === "android" ? androidRoutes() : APP, { initialUrl: "/" });
    await settle();
    expect(r.getPathname()).toBe("/");
    expect(rootOf(r)).toEqual(["(tabs)"]);
    return r;
  }

  it.each([
    ["viafidei://profile/settings", "(profile)", ["profile", "profile/settings/index"]],
    ["https://etviafidei.com/profile/settings", "(profile)", ["profile", "profile/settings/index"]],
    ["viafidei://profile/settings/name", "(profile)", ["profile", "profile/settings/name"]],
    ["viafidei://profile/settings/email", "(profile)", ["profile", "profile/settings/email"]],
    ["viafidei://account/password", "(profile)", ["profile", "profile/settings/password"]],
    ["viafidei://account/delete", "(profile)", ["profile", "profile/account/delete"]],
    ["https://etviafidei.com/privacy", "(profile)", ["profile", "profile/account/privacy"]],
    ["https://etviafidei.com/profile/goals", "(profile)", ["profile", "profile/goals/index"]],
    ["viafidei://support", "(profile)", ["profile", "support"]],
    ["https://etviafidei.com/profile/favorites", "(content)", ["my-content", "favorites"]],
    ["https://etviafidei.com/profile/journal", "(content)", ["my-content", "saved/journals/index"]],
  ])("%s opens in %s, the tab's first page under it", async (url, tab, stack) => {
    const r = await open();
    await arrive(url);
    await settle();
    expect(stackOf(r, tab)).toEqual(stack);
    expect(rootOf(r)).toEqual(["(tabs)"]);
    // Back is that tab's first page, and the tab is still the one chosen.
    await act(async () => router.back());
    await settle();
    expect(stackOf(r, tab)).toEqual(stack.slice(0, 1));
    expect(r.getPathname()).toBe(tab === "(profile)" ? "/profile" : "/my-content");
  });

  it.each(["viafidei://profile", "viafidei://account", "https://etviafidei.com/profile"])(
    "%s is the tab itself",
    async (url) => {
      const r = await open();
      await arrive(url);
      await settle();
      expect(r.getPathname()).toBe("/profile");
      expect(stackOf(r, "(profile)")).toEqual(["profile"]);
      expect(rootOf(r)).toEqual(["(tabs)"]);
    },
  );

  it.each([
    ["a link", () => arrive("viafidei://profile/settings/password")],
    [
      "a reminder's tap",
      () => act(async () => openFromOutside(router, "/(tabs)/(profile)/profile/settings/password")),
    ],
  ])(
    "%s while a page stands over the tabs: it closes, and there is one set of tabs",
    async (_what, come) => {
      const r = await open();
      await act(async () => router.push("/account/verify-email"));
      await settle();
      expect(rootOf(r)).toEqual(["(tabs)", "account"]);
      await come();
      await settle();
      expect(rootOf(r)).toEqual(["(tabs)"]);
      expect(stackOf(r, "(profile)")).toEqual(["profile", "profile/settings/password"]);
    },
  );

  it("Explore's Profile button opens Profile itself, also with one of its pages open there", async () => {
    const r = await open();
    await fireEvent.press(await screen.findByTestId("home-profile"));
    await settle();
    expect(r.getPathname()).toBe("/profile");
    expect(stackOf(r, "(profile)")).toEqual(["profile"]);
    await act(async () => router.push("/profile/settings"));
    await act(async () => router.push("/profile/settings/name"));
    await settle();
    // Back to Explore by its tab, then the button again.
    await act(async () => router.navigate("/"));
    await settle();
    expect(stackOf(r, "(profile)")).toHaveLength(3);
    await fireEvent.press(screen.getByTestId("home-profile"));
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await settle();
    // One Profile, with nothing under it and nothing over it.
    expect(stackOf(r, "(profile)")).toEqual(["profile"]);
    expect(rootOf(r)).toEqual(["(tabs)"]);
  });
});
