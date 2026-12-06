import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { router, Stack } from "expo-router";
import path from "node:path";
import { AccessibilityInfo, Platform, Pressable, Text, View } from "react-native";

import { useNav } from "@/routes/nav";
import { OUTSIDE_TABS, shellChromeFor, useShellChrome } from "@/shell/chrome";
import { TAB_TITLES_MAX, TABS } from "@/shell/tabs";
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
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("opens on Today with five labelled tabs and the day's colour in words", async () => {
  await renderRouter(APP, { initialUrl: "/" });
  // iOS: the system's own tab bar (jest.setup.js draws the native bar as plain tabs).
  const tabs = await screen.findAllByRole("tab");
  expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual([
    "Today",
    "Prayers",
    "Calendar",
    "Parish",
    "Profile",
  ]);
  for (const name of ["index", "prayers", "calendar", "parish", "profile"]) {
    expect(screen.getByTestId(`tab-${name}`)).toBeTruthy();
  }
  expect(screen.getByTestId("tab-index")).toBeSelected();
  expect(screen.getByTestId("tab-prayers")).not.toBeSelected();
  expect(screen.getByRole("header", { name: "Today" })).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Liturgical colour: Green")).toBeTruthy());
  expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Via Fidei, Today" })).toBeTruthy();
});

it("a website link opens the item's page, with Back", async () => {
  await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
  await waitFor(() => expect(screen.getByRole("header", { name: "Hail Mary" })).toBeTruthy());
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
});

it("the prayers list opens a prayer", async () => {
  const r = await renderRouter(APP, { initialUrl: "/prayers" });
  await fireEvent.press(await screen.findByTestId("hub-prayers"));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/prayers"));
  const row = await screen.findByRole("link", { name: "Hail Mary, Marian prayer" });
  await fireEvent.press(row);
  await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
});

it("a link the app does not know opens Today; an unknown in-app address gets the app's own page", async () => {
  const r = await renderRouter(APP, { initialUrl: "/admin/users" });
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  await act(async () => router.push("/no/such/page"));
  expect(await screen.findByRole("header", { name: "Page not found" })).toBeTruthy();
});

describe("iOS: the system's tab bar (native tabs)", () => {
  const version = (v: string) => jest.spyOn(Platform, "Version", "get").mockReturnValue(v);

  it("choosing a tab shows its page; only the chosen tab is on screen", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: "Today" });
    await fireEvent.press(screen.getByRole("tab", { name: "Prayers" }));
    expect(await screen.findByTestId("hub-prayers")).toBeTruthy();
    expect(screen.getByTestId("tab-prayers")).toBeSelected();
    // Today stays mounted (its place is kept) but is not on screen or in the reading order.
    expect(screen.queryByRole("header", { name: "Today" })).toBeNull();
  });

  const host = () => screen.getByTestId("native-tabs", { includeHiddenElements: true });

  it("the bar can become the iPad sidebar; while reading it shrinks as the page scrolls", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: "Today" });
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
      await screen.findByRole("header", { name: "Today" });
      expect(host().props.controllerMode).toBe(mode);
    },
  );

  it("every language's five tab titles fit the iPad's top tab bar whole at its largest", () => {
    // Measured on the 13-inch iPad (iPadOS 26.5 and 27) from Extra Extra Large up, where the
    // bar's titles stop growing: 42 characters fitted (French), 43 did not (Latin with
    // "Orationes"); Filipino's "Mga Panalangin" (44) did not fit even at the default size.
    for (const locale of SUPPORTED_LOCALES) {
      const titles = TABS.map((tab) => translate(locale, tab.title));
      const length = titles.reduce((n, title) => n + [...title].length, 0);
      expect(`${locale}: ${titles.join(" ")} (${length})`).toBe(
        `${locale}: ${titles.join(" ")} (${Math.min(length, TAB_TITLES_MAX)})`,
      );
    }
  });

  it("while VoiceOver runs the bar never shrinks, so all five tabs stay in the swipe order", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    await renderRouter(APP, { initialUrl: "/" });
    await waitFor(() => expect(host().props.minimizeBehavior).toBe("never"));
  });

  it("iOS 26: Now praying sits in the bar's accessory only while a prayer is being prayed", async () => {
    version("26.0");
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: "Today" });
    // Idle: no accessory at all (an empty one would still draw a glass capsule).
    expect(screen.queryByTestId("native-tabs-accessory")).toBeNull();
    await act(async () => nowPraying().setState({ on: true }));
    expect(screen.getByTestId("native-tabs-accessory")).toBeTruthy();
    expect(screen.getByText("Now praying, accessory")).toBeTruthy();
    await act(async () => nowPraying().setState({ on: false }));
    expect(screen.queryByTestId("native-tabs-accessory")).toBeNull();
  });

  it("before iOS 26 there is no accessory: the screens draw their own Now praying bar", async () => {
    version("18.6");
    await act(async () => nowPraying().setState({ on: true }));
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("header", { name: "Today" });
    expect(screen.queryByTestId("native-tabs-accessory")).toBeNull();
  });
});

describe("where the shell puts the brand, search and Now praying", () => {
  it("native tabs: no rail; the accessory from iOS 26", () => {
    expect(shellChromeFor({ tabs: "native", ios26: true })).toEqual({
      brandInRail: false,
      searchInRail: false,
      tabAccessory: true,
    });
    expect(shellChromeFor({ tabs: "native", ios26: false }).tabAccessory).toBe(false);
  });

  it("M3: the rail on every window that is not compact; never an accessory", () => {
    expect(shellChromeFor({ tabs: "m3", windowClass: "compact" })).toEqual(OUTSIDE_TABS);
    for (const windowClass of ["medium", "expanded"] as const) {
      expect(shellChromeFor({ tabs: "m3", windowClass })).toEqual({
        brandInRail: true,
        searchInRail: true,
        tabAccessory: false,
      });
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
        <Text>{chrome.brandInRail ? "brand in the rail" : "brand in the app bar"}</Text>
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
    "(tabs)/(today)/_layout": stack("index"),
    "(tabs)/(today)/index": () => <Page name="Today page" />,
    "(tabs)/(prayers)/_layout": stack("prayers"),
    "(tabs)/(prayers)/prayers": () => <Page name="Prayers page" />,
    "(tabs)/(calendar)/_layout": stack("calendar"),
    "(tabs)/(calendar)/calendar": () => <Page name="Calendar page" />,
    "(tabs)/(parish)/_layout": stack("parish"),
    "(tabs)/(parish)/parish": () => <Page name="Parish page" />,
    "(tabs)/(profile)/_layout": stack("profile"),
    "(tabs)/(profile)/profile": () => <Page name="Profile page" />,
    "(tabs)/(today,prayers,calendar,parish,profile)/prayers/[slug]": () => (
      <Text accessibilityRole="header">Hail Mary</Text>
    ),
    "(tabs)/(today,prayers,calendar,parish,profile)/search": () => (
      <Text accessibilityRole="header">Search page</Text>
    ),
  };

  it("a phone: the bottom bar is a tab list; TalkBack reads each tab and whether it is chosen", async () => {
    await renderRouter(FILES as never, { initialUrl: "/" });
    const bar = await screen.findByTestId("nav-bar");
    expect(bar.props.accessibilityRole).toBe("tablist");
    const tabs = within(bar).getAllByRole("tab");
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual([
      "Today",
      "Prayers",
      "Calendar",
      "Parish",
      "Profile",
    ]);
    expect(screen.getByTestId("tab-index")).toBeSelected();
    expect(screen.queryByTestId("nav-rail")).toBeNull();
    expect(screen.getByText("brand in the app bar")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Prayers" }));
    expect(await screen.findByRole("header", { name: "Prayers page" })).toBeTruthy();
    expect(screen.getByTestId("tab-prayers")).toBeSelected();
    expect(screen.getByTestId("tab-index")).not.toBeSelected();
  });

  it("pressing the chosen tab again goes back to its first page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/prayers" });
    await fireEvent.press(await screen.findByRole("button", { name: "Open Hail Mary" }));
    expect(await screen.findByRole("header", { name: "Hail Mary" })).toBeTruthy();
    expect(r.getSegments()).toEqual(["(tabs)", "(prayers)", "prayers", "[slug]"]);
    await fireEvent.press(screen.getByRole("tab", { name: "Prayers" }));
    await waitFor(() => expect(r.getPathname()).toBe("/prayers"));
    expect(await screen.findByRole("header", { name: "Prayers page" })).toBeTruthy();
  });

  it("a tablet: the rail reads Via Fidei, Search, then the five tabs, and carries the brand", async () => {
    mockWindow.cls = "expanded";
    await renderRouter(FILES as never, { initialUrl: "/" });
    const rail = await screen.findByTestId("nav-rail");
    expect(screen.queryByTestId("nav-bar")).toBeNull();
    const order = within(rail)
      .getAllByRole(/^(button|tab)$/)
      .map((e) => e.props.accessibilityLabel);
    expect(order).toEqual([
      "Via Fidei, Today",
      "Search",
      "Today",
      "Prayers",
      "Calendar",
      "Parish",
      "Profile",
    ]);
    expect(screen.getByTestId("tab-index")).toBeSelected();
    // Tab roots draw no app bar: the rail has the lockup.
    expect(screen.getByText("brand in the rail")).toBeTruthy();
    // Search opens inside the current tab.
    await fireEvent.press(within(rail).getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("header", { name: "Search page" })).toBeTruthy();
    // The crucifix goes to Today.
    await fireEvent.press(within(rail).getByRole("tab", { name: "Calendar" }));
    expect(await screen.findByRole("header", { name: "Calendar page" })).toBeTruthy();
    await fireEvent.press(within(rail).getByRole("button", { name: "Via Fidei, Today" }));
    expect(await screen.findByRole("header", { name: "Today page" })).toBeTruthy();
  });

  it("outside the tabs there is no rail and no accessory", () => {
    expect(OUTSIDE_TABS).toEqual({ brandInRail: false, searchInRail: false, tabAccessory: false });
  });
});
