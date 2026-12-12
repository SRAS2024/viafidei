import { spawnSync } from "node:child_process";
import path from "node:path";

import { router, Stack, type Href } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";

import { redirectSystemPath } from "../app/+native-intent";
import type { SectionKey } from "@/api/types";
import {
  entryForRoute,
  goToMainPage,
  noteMenuChoice,
  prunedForChoice,
  takeMenuChoice,
  type NavLike,
} from "@/explore/navigation";
import { markTabsMounted, resetGate, signedInForTests } from "@/onboarding/gate";
import { takeHeldLink } from "@/onboarding/heldLink";
import {
  MENU_TYPES,
  menuType,
  menuTypeHref,
  menuTypeOf,
  sectionTitle,
  soleSection,
} from "@/routes/hub";
import {
  currentTab,
  firstPageOf,
  inOwningTab,
  inTab,
  isFirstPage,
  isTabRoot,
  owningTab,
  TAB_GROUPS,
  useNav,
} from "@/routes/nav";
import { useAccount } from "@/store/account";
import { pressOf } from "./support/app";

describe("a plain path opens inside the current tab", () => {
  it.each([
    ["/prayers/hail-mary", "(explore)", "/(tabs)/(explore)/prayers/hail-mary"],
    ["/prayers/x?title=The%20X", "(parish)", "/(tabs)/(parish)/prayers/x?title=The%20X"],
    ["/parishes/holy-name", "(content)", "/(tabs)/(content)/parishes/holy-name"],
    ["/search", "(content)", "/(tabs)/(content)/search"],
    ["/favorites", "(profile)", "/(tabs)/(profile)/favorites"],
    ["/sources/for/cmabc12345", "(explore)", "/(tabs)/(explore)/sources/for/cmabc12345"],
    ["/reminders/edit?id=r1", "(profile)", "/(tabs)/(profile)/reminders/edit?id=r1"],
  ] as const)("%s in %s → %s", (href, group, placed) => {
    expect(inTab(href, group)).toBe(placed);
  });

  it.each([
    ["/profile/settings", "(profile)"],
    ["/profile/settings/name", "(profile)"],
    ["/profile/account/privacy", "(profile)"],
    ["/profile/goals?list=completed", "(profile)"],
    ["/profile/goals/g1/edit", "(profile)"],
    ["/saved/journals", "(content)"],
    ["/saved/journals/j1", "(content)"],
  ] as const)("1.4: %s is a page of one tab: it opens in %s from every tab", (href, tab) => {
    for (const group of TAB_GROUPS) expect(inTab(href, group)).toBe(`/(tabs)/${tab}${href}`);
    expect(owningTab(href)).toBe(tab);
    expect(inOwningTab(href)).toBe(`/(tabs)/${tab}${href}`);
  });

  it.each([
    "/",
    "/my-content",
    "/parish?choose=1",
    "/profile",
    "/(tabs)/(explore)/prayers/hail-mary",
    "/account/sign-in",
    "/verify-email",
    "/no/such/page",
    "/constructor/x",
    "../relative",
  ])("%s is left as it is (a tab root, a group path or a root route)", (href) => {
    expect(inTab(href, "(explore)")).toBe(href);
    expect(inTab(href, null)).toBe(href);
  });

  it("an href object keeps its params; one that needs no change is the same object", () => {
    expect(inTab({ pathname: "/reminders/edit", params: { id: "r1" } }, "(profile)")).toEqual({
      pathname: "/(tabs)/(profile)/reminders/edit",
      params: { id: "r1" },
    });
    const account = { pathname: "/account/verify-email", params: { email: "x" } };
    expect(inTab(account, "(explore)")).toBe(account);
  });

  it("the current tab comes from the focused route's segments", () => {
    expect(currentTab(["(tabs)", "(explore)", "prayers", "[slug]"])).toBe("(explore)");
    expect(currentTab(["(tabs)", "(content)"])).toBe("(content)");
    expect(currentTab(["account", "sign-in"])).toBeNull();
    expect(currentTab(["(tabs)", "(elsewhere)"])).toBeNull();
    expect(currentTab([])).toBeNull();
  });
});

describe("links and notifications open in the tab that owns the content", () => {
  it.each([
    ["/prayers/hail-mary", "(explore)"],
    ["/saints/saint-agnes", "(explore)"],
    ["/our-lady/lourdes", "(explore)"],
    ["/explore/litanies", "(explore)"],
    ["/i/cmabc123", "(explore)"],
    ["/sources/for/cmabc12345", "(explore)"],
    ["/search?q=rosary", "(explore)"],
    ["/parishes/holy-name", "(explore)"],
    ["/hours/evening", "(explore)"],
    ["/calendar", "(explore)"],
    ["/favorites", "(content)"],
    ["/reminders/edit", "(content)"],
    ["/sources", "(profile)"],
  ])("%s → %s", (route, tab) => {
    expect(owningTab(route)).toBe(tab);
    expect(inOwningTab(route)).toBe(`/(tabs)/${tab}${route}`);
  });

  it.each([
    ["https://etviafidei.com/prayers/hail-mary", "/(tabs)/(explore)/prayers/hail-mary"],
    ["viafidei://novenas/st-joseph", "/(tabs)/(explore)/novenas/st-joseph"],
    // 1.2: parishes are Explore's (under Sacraments, as on the website), the calendar too.
    ["https://etviafidei.com/parishes/holy-name", "/(tabs)/(explore)/parishes/holy-name"],
    ["https://etviafidei.com/liturgical-calendar", "/(tabs)/(explore)/calendar"],
    ["https://etviafidei.com/parishes", "/(tabs)/(explore)/parishes"],
    ["https://etviafidei.com/prayers", "/(tabs)/(explore)/explore/prayers"],
    ["https://etviafidei.com/", "/"],
    ["https://evil.example/prayers/hail-mary", "/"],
    ["https://etviafidei.com/verify-email", "/verify-email"],
  ])("the system path %s opens %s", async (input, route) => {
    // Signed in with the tabs on screen: once the saved settings are read (a finished first
    // open) the answer is at once.
    signedInForTests();
    markTabsMounted(true);
    expect(redirectSystemPath({ path: input, initial: true })).toBe(route);
    await expect(
      Promise.resolve(redirectSystemPath({ path: input, initial: false })),
    ).resolves.toBe(route);
    expect(takeHeldLink()).toBeNull();
    // Behind the sign-in wall (1.2): the same page waits, and the tabs open it after the
    // entry; only the main page and verify-email answer at once.
    resetGate();
    useAccount.setState({ user: null });
    const waits = route !== "/" && route !== "/verify-email";
    expect(redirectSystemPath({ path: input, initial: true })).toBe(waits ? "/" : route);
    expect(takeHeldLink()).toBe(waits ? route : null);
    // With the app open, nothing moves ("" is ignored by the router): the page on screen
    // stays, and the link still waits for the tabs. Verify-email opens over it.
    expect(redirectSystemPath({ path: input, initial: false })).toBe(
      route === "/verify-email" ? route : "",
    );
    expect(takeHeldLink()).toBe(waits ? route : null);
  });
});

function Go({ to }: { to: string }) {
  const nav = useNav();
  return (
    <Pressable accessibilityRole="button" onPress={() => nav.push(to)}>
      <Text>Go</Text>
    </Pressable>
  );
}

const StackLayout = () => <Stack screenOptions={{ headerShown: false }} />;
const Page = () => <Text>Page</Text>;
const FILES = {
  _layout: StackLayout,
  // A tab navigator shows only the screens its layout declares.
  "(tabs)/_layout": () => (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(explore)" />
      <Tabs.Screen name="(content)" />
    </Tabs>
  ),
  "(tabs)/(explore)/_layout": { default: StackLayout, unstable_settings: { anchor: "index" } },
  "(tabs)/(explore)/index": () => <Go to="/prayers/hail-mary" />,
  "(tabs)/(content)/_layout": { default: StackLayout, unstable_settings: { anchor: "my-content" } },
  "(tabs)/(content)/my-content": () => <Go to="/prayers/hail-mary" />,
  "(tabs)/(explore,content)/prayers/[slug]": Page,
  "account/sign-in": () => <Go to="/prayers/hail-mary" />,
};

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
/** The route names of the innermost focused stack (a tab's stack). */
function focusedStack(state: NavState | undefined): string[] {
  let s = state;
  let names: string[] = [];
  while (s) {
    names = s.routes.map((r) => r.name);
    s = s.routes[s.index ?? s.routes.length - 1]?.state;
  }
  return names;
}

describe("1.2: a reminder's page, the tabs' first pages", () => {
  it("a page opened from a reminder (?session=) opens in My Content, Back and Complete on it", () => {
    expect(owningTab("/prayers/hail-mary?session=r1")).toBe("(content)");
    expect(inOwningTab("/prayers/hail-mary?session=r1")).toBe(
      "/(tabs)/(content)/prayers/hail-mary?session=r1",
    );
    expect(inOwningTab("/hours/morning?session=r-2")).toBe(
      "/(tabs)/(content)/hours/morning?session=r-2",
    );
    // Inside a tab it stays in that tab, as every plain path.
    expect(inTab("/prayers/hail-mary?session=r1", "(explore)")).toBe(
      "/(tabs)/(explore)/prayers/hail-mary?session=r1",
    );
    // Not a shared page: left as it is.
    expect(owningTab("/no/such?session=r1")).toBeNull();
  });

  it.each([
    [["(tabs)", "(explore)"], true],
    [["(tabs)", "(explore)", "index"], true],
    [["(tabs)", "(explore)", "menu"], false],
    [["(tabs)", "(explore)", "explore", "[section]"], false],
    [["(tabs)", "(parish)", "parish"], true],
    [["(tabs)", "(content)", "my-content"], true],
    [["(tabs)", "(content)", "prayers", "[slug]"], false],
    [["(tabs)", "(profile)", "profile"], true],
    [["account", "sign-in"], false],
  ])("%j is a tab's first page: %s", (segments, root) => {
    expect(isTabRoot(segments)).toBe(root);
  });

  it.each([
    ["/", true],
    ["/parish", true],
    ["/parish?choose=1", true],
    ["/my-content", true],
    ["/profile/", true],
    [{ pathname: "/my-content", params: { x: "1" } }, true],
    ["/parishes", false],
    ["/profile/settings", false],
    ["/saved/journals", false],
    ["/(tabs)/(content)/favorites", false],
    ["/account/agreement", false],
  ] as const)("the path %j is a tab's first page: %s", (href, first) => {
    expect(isFirstPage(href as Href)).toBe(first);
  });

  it("each tab's first page by its path", () => {
    expect(TAB_GROUPS.map(firstPageOf)).toEqual(["/", "/parish", "/my-content", "/profile"]);
    expect(firstPageOf(null)).toBe("/");
  });
});

describe("1.2: the bookshelf menu keeps the Explore stack bounded (E3/E4)", () => {
  const r = (name: string) => ({ key: `${name}-k`, name });

  it("a choice on the menu's first page keeps only the main page and the menu under the page it opens", () => {
    const state = {
      key: "stack",
      index: 3,
      routes: [r("index"), r("menu"), r("explore/[section]"), r("menu")],
    };
    expect(prunedForChoice(state)).toEqual({
      key: "stack",
      index: 1,
      routes: [r("index"), r("menu")],
    });
    // Nothing between the main page and the menu: nothing to take out.
    expect(prunedForChoice({ index: 1, routes: [r("index"), r("menu")] })).toBeNull();
  });

  it("1.3.1 M2.5: a choice on a content type's page keeps [main page, menu, type's page]", () => {
    // Opened again from a page deep in an earlier choice: everything under the menu goes.
    const deep = {
      key: "stack",
      index: 6,
      routes: [
        "index",
        "menu",
        "menu/[group]",
        "explore/[section]",
        "prayers/[slug]",
        "menu",
        "menu/[group]",
      ].map((name, i) => ({ name, key: `${name}-${i}` })),
    };
    expect(prunedForChoice(deep)?.routes.map((x) => x.key)).toEqual([
      "index-0",
      "menu-5",
      "menu/[group]-6",
    ]);
    expect(prunedForChoice(deep)?.index).toBe(2);
    // Already the shape: nothing to take out.
    expect(
      prunedForChoice({ index: 2, routes: [r("index"), r("menu"), r("menu/[group]")] }),
    ).toBeNull();
    // No menu in the stack at all: nothing to take out either.
    expect(prunedForChoice({ index: 2, routes: [r("index"), r("a"), r("b")] })).toBeNull();
  });

  it("1.3.1 M2: the six content types, their pages and where each one goes", () => {
    expect(MENU_TYPES.map((type) => type.key)).toEqual([
      "prayers",
      "saints",
      "sacraments",
      "guides",
      "liturgy",
      "history",
    ]);
    expect(MENU_TYPES.map((type) => type.title)).toEqual([
      "site:nav.prayers",
      "site:nav.saintsTab",
      "site:nav.sacraments",
      "site:nav.guides",
      "site:nav.liturgy",
      "site:nav.history",
    ]);
    // A type's own section comes first on its page (and is where its search looks).
    for (const type of MENU_TYPES) expect(type.sections[0]!.key).toBe(type.key);
    expect(menuTypeHref(menuType("prayers")!)).toBe("/menu/prayers");
    expect(menuTypeHref(menuType("history")!)).toBe("/menu/history");
    // Guides has one section: it opens the Guides list itself.
    expect(soleSection(menuType("guides")!)?.href).toBe("/explore/guides");
    expect(menuTypeHref(menuType("guides")!)).toBe("/explore/guides");
    expect(soleSection(menuType("saints")!)).toBeUndefined();
    expect(menuType("home")).toBeUndefined();
    expect(menuType(undefined)).toBeUndefined();
    // The type that holds a section (the menu marks it).
    expect(menuTypeOf("litanies")?.key).toBe("prayers");
    expect(menuTypeOf("our-lady")?.key).toBe("saints");
    expect(menuTypeOf("parishes")?.key).toBe("sacraments");
    expect(menuTypeOf("calendar")?.key).toBe("liturgy");
    expect(menuTypeOf("church-documents")?.key).toBe("history");
    expect(menuTypeOf("guides")?.key).toBe("guides");
    expect(menuTypeOf("home")).toBeUndefined();
    expect(menuTypeOf(null)).toBeUndefined();
  });

  it("a section's name comes from the menu's own list (the search field says it)", () => {
    expect(sectionTitle("prayers")).toBe("site:nav.prayers");
    expect(sectionTitle("our-lady")).toBe("site:nav.spiritualGuidance");
    expect(sectionTitle("parishes")).toBe("site:nav.parishes");
    expect(sectionTitle("church-documents")).toBe("site:nav.churchDocuments");
    // Every section the app lists is in the menu.
    const keys: SectionKey[] = [
      "prayers",
      "litanies",
      "saints",
      "our-lady",
      "doctors",
      "popes",
      "sacraments",
      "parishes",
      "spiritual-life",
      "guides",
      "liturgy",
      "rites",
      "history",
      "church-documents",
      "devotions",
      "novenas",
    ];
    for (const key of keys) expect(sectionTitle(key)).not.toBe("site:nav.search");
  });

  it("the menu marks the page it was opened from", () => {
    expect(entryForRoute({ name: "index" })).toBe("home");
    expect(entryForRoute({ name: "explore/[section]", params: { section: "saints" } })).toBe(
      "saints",
    );
    expect(entryForRoute({ name: "calendar" })).toBe("calendar");
    expect(entryForRoute({ name: "parishes/index" })).toBe("parishes");
    // A page inside a section marks its section, as the website's menu does (F40).
    expect(entryForRoute({ name: "prayers/[slug]" })).toBe("prayers");
    expect(entryForRoute({ name: "parishes/[slug]" })).toBe("parishes");
    expect(entryForRoute({ name: "our-lady/[slug]" })).toBe("our-lady");
    expect(entryForRoute({ name: "liturgy-history/[slug]" })).toBe("liturgy");
    expect(entryForRoute({ name: "hours/[hour]" })).toBeNull();
    expect(entryForRoute({ name: "search" })).toBeNull();
    expect(entryForRoute(undefined)).toBeNull();
  });

  it("the page a choice opens turns the X into its back arrow once, while the choice is fresh", () => {
    noteMenuChoice(1_000);
    expect(takeMenuChoice(1_500)).toBe(true);
    expect(takeMenuChoice(1_600)).toBe(false);
    noteMenuChoice(1_000);
    expect(takeMenuChoice(4_000)).toBe(false);
  });

  it("the lockup brings Explore's stack back to its main page, from any tab (E5)", () => {
    const actions: unknown[] = [];
    const explore = { key: "explore-stack", index: 2, routes: [r("index"), r("menu"), r("x")] };
    const tabs: NavLike = {
      getState: () => ({ routes: [{ key: "e", name: "(explore)", state: explore }] }),
      getParent: () => undefined,
      dispatch: (a) => actions.push(a),
      navigate: (name) => actions.push({ navigate: name }),
    };
    const page: NavLike = {
      getState: () => ({ routes: [r("profile")] }),
      getParent: () => tabs,
      dispatch: () => undefined,
      navigate: () => undefined,
    };
    expect(goToMainPage(page)).toBe(true);
    expect(actions).toEqual([
      { type: "POP_TO_TOP", target: "explore-stack" },
      { navigate: "(explore)" },
    ]);
    expect(goToMainPage(null)).toBe(false);
  });
});

describe("useNav with expo-router", () => {
  it.each([
    ["/", "(explore)"],
    ["/my-content", "(content)"],
  ])("from %s, a prayer opens in %s with the tab's first page under it", async (url, tab) => {
    const r = await renderRouter(FILES as never, { initialUrl: url });
    await fireEvent.press(await screen.findByRole("button", { name: "Go" }));
    await waitFor(() => expect(r.getSegments()).toEqual(["(tabs)", tab, "prayers", "[slug]"]));
    expect(r.getPathname()).toBe("/prayers/hail-mary");
    expect(focusedStack(r.getRouterState() as NavState)).toEqual([
      tab === "(explore)" ? "index" : "my-content",
      "prayers/[slug]",
    ]);
  });

  it("from outside the tabs, a page opens in the tab that owns it", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/account/sign-in" });
    await fireEvent.press(await screen.findByRole("button", { name: "Go" }));
    await waitFor(() =>
      expect(r.getSegments()).toEqual(["(tabs)", "(explore)", "prayers", "[slug]"]),
    );
    // Back from the page goes to the tab's first page.
    expect(focusedStack(r.getRouterState() as NavState)).toEqual(["index", "prayers/[slug]"]);
  });

  it("a row pressed twice at once opens its page once; pressed again later, again", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    const row = await screen.findByRole("button", { name: "Go" });
    const stack = () => focusedStack(r.getRouterState() as NavState);
    await fireEvent.press(row);
    await act(async () => jest.advanceTimersByTime(250));
    await fireEvent.press(row);
    await waitFor(() => expect(stack()).toEqual(["index", "prayers/[slug]"]));
    await act(async () => jest.advanceTimersByTime(2000));
    await fireEvent.press(row);
    await waitFor(() => expect(stack()).toEqual(["index", "prayers/[slug]", "prayers/[slug]"]));
    // The phone's clock was set back meanwhile: a press is still answered.
    jest.setSystemTime(Date.now() - 3_600_000);
    await fireEvent.press(row);
    await waitFor(() => expect(stack()).toHaveLength(4));
  });

  describe("Back pressed twice at once closes its own page only", () => {
    /** A page's own Back, as the app bar and the screen reader's escape have it. */
    function WithBack() {
      const nav = useNav();
      const back = () => (nav.canGoBack() ? nav.back() : nav.replace("/"));
      return (
        <Pressable testID="back" accessibilityRole="button" onPress={back}>
          <Text>Back</Text>
        </Pressable>
      );
    }
    const files = { ...FILES, "(tabs)/(explore,content)/prayers/[slug]": WithBack };
    const open = async (root: string, ...pages: string[]) => {
      const r = await renderRouter(files as never, { initialUrl: root });
      for (const page of pages) await act(async () => router.push(page as never));
      return { r, stack: () => focusedStack(r.getRouterState() as NavState) };
    };
    /** Twice before the page has gone: what it draws is still there for the second press. */
    const twice = async () => {
      const back = pressOf(screen.getByTestId("back"));
      await act(async () => {
        back();
        back();
      });
      await act(async () => jest.advanceTimersByTime(250));
      await act(async () => back());
    };

    it("the page under it stays", async () => {
      const { stack } = await open("/my-content", "/(tabs)/(content)/prayers/hail-mary");
      await act(async () => router.push("/(tabs)/(content)/prayers/memorare" as never));
      expect(stack()).toEqual(["my-content", "prayers/[slug]", "prayers/[slug]"]);
      await twice();
      expect(stack()).toEqual(["my-content", "prayers/[slug]"]);
      // That page's own Back is another press, however soon it comes.
      await twice();
      expect(stack()).toEqual(["my-content"]);
    });

    it("so does the tab, where nothing is left to close", async () => {
      const { r } = await open("/my-content", "/(tabs)/(content)/prayers/hail-mary");
      await twice();
      expect(r.getSegments()).toEqual(["(tabs)", "(content)", "my-content"]);
    });

    it("and Explore is not opened anew over itself", async () => {
      const { r } = await open("/", "/(tabs)/(explore)/prayers/hail-mary");
      const first = () => {
        let state = r.getRouterState() as NavState & { routes: { key: string }[] };
        while (state.routes[state.index ?? 0]?.state) {
          state = state.routes[state.index ?? 0]!.state as typeof state;
        }
        return state.routes[0]!.key;
      };
      const before = first();
      await twice();
      expect(r.getSegments()).toEqual(["(tabs)", "(explore)"]);
      expect(first()).toBe(before);
    });
  });
});

describe("the lint rule", () => {
  const root = path.join(__dirname, "..");
  const lint = (file: string, code: string) =>
    spawnSync(
      process.execPath,
      [
        path.join(root, "node_modules", "eslint", "bin", "eslint.js"),
        "--stdin",
        "--stdin-filename",
        file,
        "--format",
        "json",
      ],
      { cwd: root, input: code, encoding: "utf8" },
    );
  const messages = (out: string) =>
    (JSON.parse(out) as { messages: { ruleId: string }[] }[])[0]!.messages.map((m) => m.ruleId);

  it("refuses useRouter and router from expo-router in app/ and src/, and allows useNav", () => {
    const bad = 'import { useRouter } from "expo-router";\nexport const r = useRouter;\n';
    expect(messages(lint("src/screens/Probe.tsx", bad).stdout)).toContain("no-restricted-imports");
    const global = 'import { router } from "expo-router";\nexport const r = router;\n';
    expect(messages(lint("app/(tabs)/probe.tsx", global).stdout)).toContain(
      "no-restricted-imports",
    );
    const good = 'import { useNav } from "@/routes/nav";\nexport const r = useNav;\n';
    expect(messages(lint("src/screens/Probe.tsx", good).stdout)).toEqual([]);
  }, 60_000);
});
