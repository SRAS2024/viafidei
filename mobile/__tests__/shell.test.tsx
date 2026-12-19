import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { router, Stack } from "expo-router";
import path from "node:path";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { signedInForTests } from "@/onboarding/gate";
import { useNav } from "@/routes/nav";
import { OUTSIDE_TABS, shellChromeFor, useShellChrome } from "@/shell/chrome";
import { LOCKUP, lockupMarkFrame, RAIL_WIDTH, tabsChrome } from "@/shell/lockupFrame";
import { barStepsAside, TAB_TITLES_MAX, TABS } from "@/shell/tabs";
import { SUPPORTED_LOCALES, translate } from "@/i18n";
import { useSettings } from "@/store/settings";

// Hoisted above the imports with the mock that reads it: no other top-level names here.
const FIXTURES: Record<string, unknown> = {
  "/today": {
    date: "2026-11-28",
    calendar: {
      church: "roman",
      available: true,
      id: "roman-us",
      name: "Roman Calendar for the United States",
    },
    day: {
      date: "2026-11-28",
      celebration: "Saturday of the 34th Week in Ordinary Time",
      color: "green",
      seasonLabel: "Ordinary Time",
      rankLabel: "Weekday",
      lang: "en",
    },
    prayerOfTheDay: {
      id: "p1",
      type: "prayer",
      slug: "hail-mary",
      title: "Hail Mary",
      url: "https://etviafidei.com/prayers/hail-mary",
    },
  },
  "/catalog": {
    sections: [
      {
        key: "prayers",
        title: "Prayers",
        url: "",
        types: ["prayer"],
        filters: [{ key: "marian", label: "Marian", count: 3 }],
      },
    ],
  },
  "/sections/prayers/items": {
    section: "prayers",
    filter: null,
    q: "",
    items: [
      {
        id: "p1",
        type: "prayer",
        slug: "hail-mary",
        title: "Hail Mary",
        subtitle: "Marian prayer",
        meta: ["Marian"],
        url: "",
      },
    ],
    page: { number: 1, size: 50, total: 1, count: 1 },
  },
  "/items/prayer/hail-mary": {
    id: "p1",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: "Marian prayer",
    url: "https://etviafidei.com/prayers/hail-mary",
    body: {},
    language: { requested: "en", shown: "en", machineTranslated: false },
  },
};

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts: { query?: { date?: string } } = {}) => {
        if (!(p in FIXTURES)) throw new ApiError("not_found", 404);
        const data = FIXTURES[p] as { date?: string; day?: object };
        // Today draws only the answer for its own date: the day answers for the day asked.
        const date = opts.query?.date;
        if (p === "/today" && date) {
          return { data: { ...data, date, day: { ...data.day, date } }, source: "network" };
        }
        return { data, source: "network", stale: false };
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

/** Now praying (S3's): shown or not, as a test says. */
jest.mock("@/components/NowPraying", () => {
  const React = jest.requireActual("react");
  const RN = jest.requireActual("react-native");
  const { create } = jest.requireActual("zustand");
  const store = create(() => ({ on: false }));
  return {
    __esModule: true,
    mockNowPraying: store,
    NowPraying: ({ placement }: { placement: string }) =>
      React.createElement(RN.Text, null, `Now praying, ${placement}`),
    useNowPrayingVisible: () => store((s: { on: boolean }) => s.on),
  };
});
const nowPraying = () =>
  (jest.requireMock("@/components/NowPraying") as { mockNowPraying: { setState(s: object): void } })
    .mockNowPraying;

/** The window's class (S3's useWindowClass), as a test says: a phone unless told otherwise. */
const mockWindow = { cls: "compact" as "compact" | "medium" | "expanded", fontScale: 1 };
jest.mock("@/theme/layout", () => ({
  ...jest.requireActual("@/theme/layout"),
  useWindowClass: () => ({
    windowClass: mockWindow.cls,
    fontScale: mockWindow.fontScale,
    multiColumn: mockWindow.cls !== "compact",
  }),
}));

const APP = path.join(__dirname, "..", "app");

beforeEach(async () => {
  mockWindow.cls = "compact";
  mockWindow.fontScale = 1;
  nowPraying().setState({ on: false });
  await act(async () => useSettings.setState({ appearance: "light", locale: null }));
  // 1.2's sign-in wall: the app is used signed in (signed out it is the landing alone).
  signedInForTests();
});

afterEach(() => {
  jest.restoreAllMocks();
});

const HOME_TITLE = "A quiet place to pray, to learn, and to return.";
// 1.3 (T1): the third tab is Saved (its path and id stay "my-content").
const TAB_NAMES = ["Explore", "My Parish", "Saved", "Profile"];

it("opens on Explore's main page with four labelled tabs and the day's colour in words", async () => {
  await renderRouter(APP, { initialUrl: "/" });
  // iOS: the system's own tab bar (jest.setup.js draws the native bar as plain tabs).
  const tabs = await screen.findAllByRole("tab");
  expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(TAB_NAMES);
  for (const name of ["explore", "parish", "my-content", "profile"]) {
    expect(screen.getByTestId(`tab-${name}`)).toBeTruthy();
  }
  expect(screen.getByTestId("tab-explore")).toBeSelected();
  expect(screen.getByTestId("tab-my-content")).not.toBeSelected();
  // The website's home page: its title is the page's heading.
  expect(screen.getByRole("header", { name: HOME_TITLE })).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Liturgical color: Green")).toBeTruthy());
  // Explore's header: the lockup, the bell (no search on the main page), the menu.
  expect(screen.getByRole("button", { name: "Via Fidei, Home" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Open menu" })).toBeTruthy();
  expect(screen.queryByTestId("header-search")).toBeNull();
});

it("the main page follows the website's order: I. Begin here, II. the day, III., IV.", async () => {
  await renderRouter(APP, { initialUrl: "/" });
  await screen.findByRole("header", { name: HOME_TITLE });
  const heads = screen
    .getAllByRole("header")
    .map((h) => h.props.accessibilityLabel as string)
    .filter((name) => /^\d\. /.test(name));
  expect(heads[0]).toBe("1. Begin here");
  expect(heads[1]).toMatch(/^2\. \w+day, /);
  expect(heads.slice(2)).toEqual(["3. Featured prayers", "4. The Way of Faith"]);
  // 1.1's Today stays a tap away: the readings, the saints, the prayer of the day.
  expect(screen.getByRole("button", { name: "Read today's Mass readings" })).toBeTruthy();
  expect(await screen.findByRole("link", { name: "Hail Mary" })).toBeTruthy();
});

it("a website link opens the item's page, with Back", async () => {
  await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
  await waitFor(() => expect(screen.getByRole("header", { name: "Hail Mary" })).toBeTruthy());
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  // The website's Share box, named with what it shares (stream C).
  expect(screen.getByRole("button", { name: "Share Hail Mary" })).toBeTruthy();
});

it("Explore prayers opens the prayers list, which opens a prayer", async () => {
  const r = await renderRouter(APP, { initialUrl: "/" });
  await fireEvent.press(await screen.findByRole("button", { name: "Explore prayers" }));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/prayers"));
  // The website's card: the title and the prayer's category (no "Marian prayer" kind line).
  const row = await screen.findByRole("link", { name: "Hail Mary. Marian" });
  await fireEvent.press(row);
  await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
});

it("a link the app does not know opens the main page; an unknown in-app address gets the app's own page", async () => {
  const r = await renderRouter(APP, { initialUrl: "/admin/users" });
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  await act(async () => router.push("/no/such/page"));
  expect(await screen.findByRole("header", { name: "Page not found" })).toBeTruthy();
  // 1.2 has no Today tab: its button names the page it opens, the Explore main page.
  expect(screen.queryByText("Go to Today")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Go to the main page" }));
  await waitFor(() => expect(r.getPathname()).toBe("/"));
});

describe("iOS: the system's tab bar (native tabs)", () => {
  const version = (v: string) => jest.spyOn(Platform, "Version", "get").mockReturnValue(v);

  it("choosing a tab shows its page; only the chosen tab is on screen", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: HOME_TITLE });
    await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
    expect(await screen.findByRole("header", { name: "Saved" })).toBeTruthy();
    expect(screen.getByTestId("tab-my-content")).toBeSelected();
    // Explore stays mounted (its place is kept) but is not on screen or in the reading order.
    expect(screen.queryByRole("header", { name: HOME_TITLE })).toBeNull();
  });

  const host = () => screen.getByTestId("native-tabs", { includeHiddenElements: true });

  it("the bar can become the iPad sidebar; while reading it shrinks as the page scrolls", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: HOME_TITLE });
    expect(host().props.controllerMode).toBe("tabSidebar");
    expect(host().props.minimizeBehavior).toBe("onScrollDown");
  });

  // iOS's text sizes as React Native reports them: M, L (the default), XL, XXL, AX1, AX5.
  it.each([
    [0.94, "tabSidebar"],
    [1, "tabSidebar"],
    [1.12, "tabBar"],
    [1.24, "tabBar"],
    [1.79, "tabBar"],
    [3.57, "tabBar"],
  ])(
    "text at %s: %s (from Extra Large up the iPad keeps the system's tab bar alone, every title whole)",
    async (fontScale, mode) => {
      mockWindow.fontScale = fontScale;
      await renderRouter(APP, { initialUrl: "/" });
      await screen.findByRole("header", { name: HOME_TITLE });
      expect(host().props.controllerMode).toBe(mode);
    },
  );

  it("every language's four tab titles fit the iPad's top tab bar whole at its largest", () => {
    // Measured in 1.1 on the 13-inch iPad (iPadOS 26.5 and 27) from Extra Extra Large up,
    // where the bar's titles stop growing: 42 characters fitted (French), 43 did not.
    for (const locale of SUPPORTED_LOCALES) {
      const titles = TABS.map((tab) => translate(locale, tab.title));
      expect(titles).toHaveLength(4);
      const length = titles.reduce((n, title) => n + [...title].length, 0);
      expect(`${locale}: ${titles.join(" ")} (${length})`).toBe(
        `${locale}: ${titles.join(" ")} (${Math.min(length, TAB_TITLES_MAX)})`,
      );
    }
  });

  it("while VoiceOver runs the bar never shrinks, so all four tabs stay in the swipe order", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(host().props.minimizeBehavior).toBe("never"));
  });

  it("iOS 26: Now praying sits in the bar's accessory only while a prayer is being prayed", async () => {
    version("26.0");
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: HOME_TITLE });
    // Idle: no accessory at all (an empty one would still draw a glass capsule).
    expect(screen.queryByTestId("native-tabs-accessory")).toBeNull();
    await act(async () => nowPraying().setState({ on: true }));
    expect(screen.getByTestId("native-tabs-accessory")).toBeTruthy();
    expect(screen.getByText("Now praying, accessory")).toBeTruthy();
    await act(async () => nowPraying().setState({ on: false }));
    expect(screen.queryByTestId("native-tabs-accessory")).toBeNull();
  });

  it("the bookshelf menu covers the whole iPhone: the bar steps aside while it is open", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: HOME_TITLE });
    expect(host().props.tabBarHidden).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Open menu" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    expect(host().props.tabBarHidden).toBe(true);
    expect(screen.queryByTestId("native-tab-bar")).toBeNull();
    await fireEvent.press(await screen.findByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(host().props.tabBarHidden).toBe(false);
  });

  it("1.3.1: a content type's page is the menu's too; the bar comes back with the page chosen there", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: HOME_TITLE });
    await fireEvent.press(screen.getByRole("button", { name: "Open menu" }));
    await fireEvent.press(await screen.findByRole("link", { name: "Prayers" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu/prayers"));
    expect(host().props.tabBarHidden).toBe(true);
    await fireEvent.press(await screen.findByTestId("menu-section-litanies"));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/litanies"));
    expect(host().props.tabBarHidden).toBe(false);
  });

  it("before iOS 26 there is no accessory: the screens draw their own Now praying bar", async () => {
    version("18.6");
    await act(async () => nowPraying().setState({ on: true }));
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: HOME_TITLE });
    expect(screen.queryByTestId("native-tabs-accessory")).toBeNull();
  });
});

describe("where the shell puts Now praying (1.2: every page draws its own bar)", () => {
  it("native tabs: the accessory from iOS 26", () => {
    expect(shellChromeFor({ tabs: "native", ios26: true })).toEqual({
      tabAccessory: true,
      systemTabs: true,
    });
    expect(shellChromeFor({ tabs: "native", ios26: false })).toEqual({
      tabAccessory: false,
      systemTabs: true,
    });
  });

  it("M3: never an accessory, on every window (the rail carries only the tabs)", () => {
    for (const windowClass of ["compact", "medium", "expanded"] as const) {
      expect(shellChromeFor({ tabs: "m3", windowClass })).toEqual(OUTSIDE_TABS);
    }
  });
});

describe("Android: the M3 navigation bar and rail", () => {
  // The Android layout itself (its .tsx file; on this iOS test platform the .ios one is the default).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const AndroidTabs = require("../app/(tabs)/_layout.tsx").default;
  const StackLayout = () => <Stack screenOptions={{ headerShown: false }} />;
  function Page({ name }: { name: string }) {
    const chrome = useShellChrome();
    const nav = useNav();
    return (
      <View>
        <Text accessibilityRole="header">{name}</Text>
        <Text>{chrome.tabAccessory ? "accessory" : "no accessory"}</Text>
        <Pressable accessibilityRole="button" onPress={() => nav.push("/prayers/hail-mary")}>
          <Text>Open Hail Mary</Text>
        </Pressable>
      </View>
    );
  }
  const stack = (anchor: string) => ({ default: StackLayout, unstable_settings: { anchor } });
  const FILES = {
    _layout: StackLayout,
    "(tabs)/_layout": AndroidTabs,
    "(tabs)/(explore)/_layout": stack("index"),
    "(tabs)/(explore)/index": () => <Page name="Explore page" />,
    "(tabs)/(explore)/menu": () => <Page name="Contents" />,
    "(tabs)/(parish)/_layout": stack("parish"),
    "(tabs)/(parish)/parish": () => <Page name="My Parish page" />,
    "(tabs)/(content)/_layout": stack("my-content"),
    "(tabs)/(content)/my-content": () => <Page name="My Content page" />,
    "(tabs)/(profile)/_layout": stack("profile"),
    "(tabs)/(profile)/profile": () => <Page name="Profile page" />,
    "(tabs)/(explore,parish,content,profile)/prayers/[slug]": () => (
      <Text accessibilityRole="header">Hail Mary</Text>
    ),
  };

  it("a phone: the bottom bar is a tab list; TalkBack reads each tab and whether it is chosen", async () => {
    await renderRouter(FILES as never, { initialUrl: "/" });
    const bar = await screen.findByTestId("nav-bar");
    expect(bar.props.accessibilityRole).toBe("tablist");
    const tabs = within(bar).getAllByRole("tab");
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(TAB_NAMES);
    expect(screen.getByTestId("tab-explore")).toBeSelected();
    expect(screen.queryByTestId("nav-rail")).toBeNull();
    expect(screen.getByText("no accessory")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
    expect(await screen.findByRole("header", { name: "My Content page" })).toBeTruthy();
    expect(screen.getByTestId("tab-my-content")).toBeSelected();
    expect(screen.getByTestId("tab-explore")).not.toBeSelected();
  });

  it("a phone: the bar steps aside while the bookshelf menu covers the screen", async () => {
    await renderRouter(FILES as never, { initialUrl: "/" });
    expect(await screen.findByTestId("nav-bar")).toBeTruthy();
    await act(async () => router.push("/menu"));
    expect(await screen.findByRole("header", { name: "Contents" })).toBeTruthy();
    expect(screen.queryByTestId("nav-bar")).toBeNull();
    await act(async () => router.back());
    expect(await screen.findByTestId("nav-bar")).toBeTruthy();
    // Beside a rail or under an iPad's bar the menu is a page as any other.
    expect(barStepsAside("/menu", true)).toBe(true);
    expect(barStepsAside("/menu", false)).toBe(false);
    expect(barStepsAside("/explore/prayers", true)).toBe(false);
    // 1.3.1: a content type's page is the menu's too (the bar comes back with a chosen page).
    expect(barStepsAside("/menu/prayers", true)).toBe(true);
    expect(barStepsAside("/menu/prayers", false)).toBe(false);
    expect(barStepsAside("/menus", true)).toBe(false);
  });

  it("pressing the chosen tab again goes back to its first page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/my-content" });
    await fireEvent.press(await screen.findByRole("button", { name: "Open Hail Mary" }));
    expect(await screen.findByRole("header", { name: "Hail Mary" })).toBeTruthy();
    expect(r.getSegments()).toEqual(["(tabs)", "(content)", "prayers", "[slug]"]);
    await fireEvent.press(screen.getByRole("tab", { name: "Saved" }));
    await waitFor(() => expect(r.getPathname()).toBe("/my-content"));
    expect(await screen.findByRole("header", { name: "My Content page" })).toBeTruthy();
  });

  it("a tablet: the header's crucifix stands where the landing's entering ends (beside the rail)", async () => {
    mockWindow.cls = "medium";
    const { AppBar } = jest.requireActual(
      "@/components/AppBar",
    ) as typeof import("@/components/AppBar");
    await renderRouter(
      { ...FILES, "(tabs)/(explore)/index": () => <AppBar mode="explore" home /> } as never,
      { initialUrl: "/" },
    );
    const flat = (e: { props: { style?: unknown } }) =>
      StyleSheet.flatten(
        typeof e.props.style === "function"
          ? (e.props.style as (s: object) => object)({ pressed: false })
          : (e.props.style as object),
      ) as Record<string, number>;
    const rail = flat(await screen.findByTestId("nav-rail"));
    const bar = flat(screen.getByTestId("app-bar"));
    const lockup = flat(screen.getByTestId("header-home"));
    // What the page really draws: the rail, the bar's padding, the lockup's own padding.
    const drawn = rail.width + bar.paddingLeft + lockup.paddingHorizontal;
    const insets = { top: 0, left: 0 };
    const chrome = tabsChrome({ os: "android", windowClass: "medium", insetsLeft: insets.left });
    expect(drawn).toBe(lockupMarkFrame(insets, "android", chrome).x);
    expect(drawn).toBe(RAIL_WIDTH + LOCKUP.left);
  });

  it("a tablet: the rail reads the four tabs, nothing else (every page has its own bar)", async () => {
    mockWindow.cls = "expanded";
    await renderRouter(FILES as never, { initialUrl: "/" });
    const rail = await screen.findByTestId("nav-rail");
    expect(screen.queryByTestId("nav-bar")).toBeNull();
    const order = within(rail)
      .getAllByRole(/^(button|tab)$/)
      .map((e) => e.props.accessibilityLabel);
    expect(order).toEqual(TAB_NAMES);
    expect(screen.getByTestId("tab-explore")).toBeSelected();
    await fireEvent.press(within(rail).getByRole("tab", { name: "My Parish" }));
    expect(await screen.findByRole("header", { name: "My Parish page" })).toBeTruthy();
    expect(screen.getByTestId("tab-parish")).toBeSelected();
  });

  it("outside the tabs there is no rail and no accessory", () => {
    expect(OUTSIDE_TABS).toEqual({ tabAccessory: false, systemTabs: false });
  });
});
