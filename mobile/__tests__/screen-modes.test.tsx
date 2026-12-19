/**
 * Screen's modes (DESIGN-1.1 §8.2, §10.2): fill, columns, footer, the large title, the Now
 * praying row; 1.2 (contract 2): Explore's header, the bell and its panel, a reminder's
 * Complete, Back's own action. Assertions are on the accessibility tree.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef, useEffect } from "react";
import { AccessibilityInfo, Dimensions, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";

import { targetKey, usePlayer } from "@/audio";
import { registerOnScreen, useNowPrayingStore } from "@/audio/nowPraying";
import { Screen, Text } from "@/components";
import { barModeFor, columnFrame } from "@/components/Screen";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { useReminders } from "@/store/reminders";
import { availableWidth, windowClassFor } from "@/theme/layout";
import { type } from "@/theme/tokens";

const mockChrome = { tabAccessory: false };
jest.mock("@/shell/chrome", () => ({ useShellChrome: () => mockChrome }));
/** The focused route's segments and the page's params, as a test says. */
const mockRoute: { segments: string[]; params: Record<string, string> } = {
  segments: [],
  params: {},
};
const mockRouter = {
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => mockRoute.segments,
    useLocalSearchParams: () => mockRoute.params,
    useRouter: () => mockRouter,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const flat = (s: unknown) => StyleSheet.flatten(s as never) ?? {};
const scrollers = () => screen.container.queryAll((n) => n.type === "RCTScrollView");

function windowOf(width: number, fontScale = 1) {
  const window = { width, height: 1200, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

async function show(el: React.ReactElement) {
  await render(<SafeAreaProvider initialMetrics={METRICS}>{el}</SafeAreaProvider>);
}

/** The layout pass that measures a Screen (none happens under jest by itself). */
async function measure(testID: string, width: number, height = 1200) {
  await act(async () =>
    fireEvent(screen.getByTestId(testID), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height } },
    }),
  );
}

/** The test ids in tree order (the screen reader's order). */
function order(ids: string[]): string[] {
  const seen: string[] = [];
  const walk = (n: { props?: { testID?: string }; children?: unknown[] }) => {
    const id = n.props?.testID;
    if (id && ids.includes(id) && !seen.includes(id)) seen.push(id);
    for (const c of (n.children ?? []) as never[]) if (typeof c === "object") walk(c);
  };
  walk(screen.root as never);
  return seen;
}

beforeEach(() => {
  windowOf(390);
  Object.assign(mockChrome, { tabAccessory: false });
  mockRoute.segments = [];
  mockRoute.params = {};
  jest.clearAllMocks();
  useInbox.setState({ entries: [] });
  // The reminder the sessions and the bell's entries here are of, in Saved (1.5 round 4: one
  // removed has no Complete and no entry in the bell).
  useReminders.setState({
    items: [
      { id: "r1", kind: "rosary", enabled: true, hour: 7, minute: 0, repeat: { kind: "daily" } },
    ],
  });
  usePlayer.setState({ key: null, state: "idle", title: "" });
  useNowPrayingStore.setState({ onScreen: {}, origin: null });
});

describe('scroll="fill"', () => {
  it("has no ScrollView, draws no title, and focuses headingRef at 450 ms", async () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    try {
      const heading = createRef<ViewRef>();
      await show(
        <Screen title="Parish" scroll="fill" headingRef={heading}>
          <View ref={heading} accessible accessibilityRole="header" testID="card-heading" />
        </Screen>,
      );
      expect(scrollers()).toHaveLength(0);
      expect(screen.queryByTestId("screen-title")).toBeNull();
      await act(async () => jest.advanceTimersByTime(449));
      expect(spy).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1));
      expect(spy).toHaveBeenCalledWith(heading.current, "focus");
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
    }
  });
});

/**
 * 1.5 review (PARISH-1): My Parish's site, loaded out of sight while its card is in front, then in
 * the card's place as it is (app/(tabs)/(parish)/parish.tsx).
 */
describe("a screen away", () => {
  it("is out of sight and out of reach, and names nothing; once it comes it is named, and what it holds is the same", async () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    try {
      const heading = createRef<ViewRef>();
      const made = jest.fn();
      function Held() {
        useEffect(() => made(), []);
        return <View testID="held" />;
      }
      const page = (away: boolean) => (
        <SafeAreaProvider initialMetrics={METRICS}>
          <Screen
            title="Parish"
            header="stack"
            backShown
            scroll="fill"
            headingRef={heading}
            away={away}
            testID="site"
          >
            <View ref={heading} accessible accessibilityRole="header" testID="site-heading" />
            <Held />
          </Screen>
        </SafeAreaProvider>
      );
      const { rerender } = await render(page(true));
      const root = screen.getByTestId("site", hidden);
      const reach = ({ props: p }: typeof root) => ({
        pointerEvents: p.pointerEvents,
        hidden: p.accessibilityElementsHidden,
        important: p.importantForAccessibility,
        escape: typeof p.onAccessibilityEscape,
        position: flat(p.style).position,
        opacity: flat(p.style).opacity,
      });
      expect(reach(root)).toEqual({
        pointerEvents: "none",
        hidden: true,
        important: "no-hide-descendants",
        escape: "undefined",
        position: "absolute",
        opacity: 0,
      });
      // Nothing of it is reached, and the screen reader is not put on it.
      expect(screen.queryByTestId("site-heading")).toBeNull();
      await act(async () => jest.advanceTimersByTime(2_000));
      expect(spy).not.toHaveBeenCalled();
      // It comes: named as any screen that opens (its heading at 450 ms), holding the same.
      await rerender(page(false));
      const shown = screen.getByTestId("site");
      expect(reach(shown)).toEqual({
        pointerEvents: undefined,
        hidden: undefined,
        important: undefined,
        escape: "function",
        position: undefined,
        opacity: undefined,
      });
      expect(flat(shown.props.style).flex).toBe(1);
      await act(async () => jest.advanceTimersByTime(449));
      expect(spy).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1));
      expect(spy).toHaveBeenCalledWith(heading.current, "focus");
      expect(spy).toHaveBeenCalledTimes(1);
      expect(made).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
    }
  });
});

describe("columns", () => {
  const twoPanes = (
    <Screen
      title="Calendar"
      testID="screen"
      columns={{ left: <Text testID="left">Month</Text>, right: <Text testID="right">Day</Text> }}
      footer={<Text testID="foot">Footer</Text>}
    />
  );

  it("side by side on a wide window, in the wide column", async () => {
    windowOf(1032);
    await show(twoPanes);
    expect(flat(screen.getByTestId("columns").props.style).flexDirection).toBe("row");
    expect(order(["left", "right", "foot"])).toEqual(["left", "right", "foot"]);
    // Before the screen is measured: the wide column by percentages.
    expect(flat(scrollers()[0].props.contentContainerStyle)).toMatchObject({
      maxWidth: 1080,
      alignSelf: "center",
    });
    // Measured: the wide column (1080) centred in a screen wider than it; the whole width below.
    await measure("screen", 1032);
    expect(flat(scrollers()[0].props.contentContainerStyle)).toMatchObject({
      width: 1032,
      marginLeft: 0,
    });
    await measure("screen", 1366);
    expect(flat(scrollers()[0].props.contentContainerStyle)).toMatchObject({
      width: 1080,
      marginLeft: 143,
    });
  });

  it("one after the other on a phone, and on a tablet with text over 1.6x", async () => {
    await show(twoPanes);
    expect(screen.queryByTestId("columns")).toBeNull();
    expect(order(["left", "right", "foot"])).toEqual(["left", "right", "foot"]);
    windowOf(1032, 1.7);
    await show(twoPanes);
    expect(screen.queryByTestId("columns")).toBeNull();
  });

  it("a screen can ask for two panes on expanded windows only (Today)", async () => {
    windowOf(700);
    await show(
      <Screen
        title="Today"
        columns={{ left: <Text>Readings</Text>, right: <Text>Saints</Text>, minClass: "expanded" }}
      />,
    );
    expect(screen.queryByTestId("columns")).toBeNull();
  });

  it("the footer comes after both columns, full width", async () => {
    windowOf(1032);
    await show(twoPanes);
    const foot = screen.getByTestId("foot");
    expect(screen.getByTestId("columns").children).not.toContain(foot);
  });

  it('with scroll="fill" the panes take the whole height: the right stretches, the left scrolls', async () => {
    // The Parish website on a tablet: the web view must not shrink to its pane's minimum.
    windowOf(1032);
    const heading = createRef<ViewRef>();
    await show(
      <Screen
        title="Parish"
        scroll="fill"
        headingRef={heading}
        columns={{
          left: <Text testID="left">My parish</Text>,
          right: <View testID="right" style={{ flex: 1 }} />,
        }}
      />,
    );
    const row = flat(screen.getByTestId("columns").props.style);
    expect(row).toMatchObject({ flex: 1, alignItems: "stretch", flexDirection: "row" });
    expect(screen.getByTestId("column-left").type).toBe("RCTScrollView");
    expect(order(["left", "right"])).toEqual(["left", "right"]);
    // A pane of a set width (the Parish's 360) keeps it: the scroller does not grow.
    await show(
      <Screen
        title="Parish"
        scroll="fill"
        headingRef={heading}
        columns={{
          left: <Text>My parish</Text>,
          right: <View style={{ flex: 1 }} />,
          leftWidth: 360,
        }}
      />,
    );
    expect(flat(screen.getAllByTestId("column-left").at(-1)!.props.style)).toMatchObject({
      width: 360,
      flexGrow: 0,
      flexShrink: 0,
    });
    windowOf(1032);
    await show(twoPanes);
    expect(flat(screen.getAllByTestId("columns").at(-1)!.props.style).alignItems).toBe(
      "flex-start",
    );
  });
});

describe("titles", () => {
  it("a tab root's title is the large title: Cormorant SemiBold 34, centred", async () => {
    await show(<Screen title="Prayers" lede="Prayers of the Church." />);
    const title = screen.getByText("Prayers");
    expect(flat(title.props.style).fontSize).toBe(type.largeTitle.size);
    expect(flat(title.props.style).fontFamily).toBe("CormorantGaramond-SemiBold");
    expect(flat(title.props.style).textAlign).toBe("center");
  });

  it("a pushed page keeps the page title (36)", async () => {
    await show(<Screen header="stack" align="start" title="Hail Mary" />);
    expect(flat(screen.getByText("Hail Mary").props.style).fontSize).toBe(type.pageTitle.size);
  });

  it("hero comes first, above the title", async () => {
    await show(<Screen title="Profile" hero={<Text testID="hero">Photo</Text>} />);
    expect(order(["hero", "screen-title"])).toEqual(["hero", "screen-title"]);
  });
});

describe("the Now praying row (Android, iOS < 26)", () => {
  const key = targetKey({ kind: "prayer", slug: "hail-mary" });

  it("is drawn only while a prayer is under way elsewhere", async () => {
    await show(<Screen title="Calendar" />);
    expect(screen.queryByTestId("now-praying")).toBeNull();
    await act(async () => usePlayer.setState({ key, state: "playing", title: "Hail Mary" }));
    expect(screen.getByTestId("now-praying")).toBeTruthy();
    // Its own page is on screen: the page's player is enough.
    let off = () => undefined as void;
    await act(async () => {
      off = registerOnScreen(key);
    });
    expect(screen.queryByTestId("now-praying")).toBeNull();
    await act(async () => off());
    expect(screen.getByTestId("now-praying")).toBeTruthy();
    await act(async () => usePlayer.setState({ state: "stopped" }));
    expect(screen.queryByTestId("now-praying")).toBeNull();
  });

  it("never when the iOS 26 tab bar's accessory carries it, and never in a modal", async () => {
    usePlayer.setState({ key, state: "paused", title: "Hail Mary" });
    mockChrome.tabAccessory = true;
    await show(<Screen title="Calendar" />);
    expect(screen.queryByTestId("now-praying")).toBeNull();
    mockChrome.tabAccessory = false;
    await show(<Screen header="modal" title="Log in" />);
    expect(screen.queryByTestId("now-praying")).toBeNull();
  });

  it("is the screen's last row, after the scrolling content (nothing is covered)", async () => {
    usePlayer.setState({ key, state: "playing", title: "Hail Mary" });
    await show(
      <Screen title="Calendar">
        <Text testID="body">Day</Text>
      </Screen>,
    );
    const root = screen.getByTestId("now-praying");
    expect(scrollers()[0].children).not.toContain(root);
    expect(order(["body", "now-praying"])).toEqual(["body", "now-praying"]);
  });
});

const hidden = { includeHiddenElements: true } as const;

describe("1.2: every screen draws its own bar (contract 2)", () => {
  it("Android tablets too: the rail carries only the tabs, the page has the lockup", async () => {
    await show(<Screen title="Prayers" testID="root" />);
    expect(screen.getByTestId("app-bar")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Via Fidei, Home" })).toBeTruthy();
    expect(flat(screen.getByTestId("root").props.style).paddingTop).toBeUndefined();
    expect(screen.queryByTestId("status-strip", hidden)).toBeNull();
  });

  it.each([
    ["explore", "(explore)", false, "explore"],
    ["explore", "(content)", false, "stack"],
    ["menu", "(profile)", false, "stack"],
    ["menuGroup", "(explore)", false, "menuGroup"],
    ["menuGroup", "(content)", false, "stack"],
    ["explore", null, false, "explore"],
    ["tab", "(parish)", true, "stack"],
    ["explore", "(explore)", true, "stack"],
    ["modal", null, true, "modal"],
    ["none", "(explore)", true, "none"],
  ] as const)(
    "header %s in %s (from a reminder: %s) is drawn as %s",
    (header, tab, session, mode) => {
      expect(barModeFor(header, { session, tab })).toBe(mode);
    },
  );

  it("an Explore page in another tab: Back and no search or menu (search is Explore's)", async () => {
    mockRoute.segments = ["(tabs)", "(content)", "explore", "[section]"];
    await show(<Screen header="explore" searchSection="prayers" title="Prayers" />);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.queryByTestId("header-search")).toBeNull();
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
  });

  it("a page opened from a reminder: Back at the top left, Complete at the top right", async () => {
    mockRoute.segments = ["(tabs)", "(content)", "prayers", "[slug]"];
    mockRoute.params = { session: "r1" };
    await show(<Screen header="explore" searchSection="prayers" title="Hail Mary" />);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.getByTestId("session-complete")).toBeTruthy();
    expect(screen.queryByTestId("header-search")).toBeNull();
    // An id the scheduler would never write is no session.
    mockRoute.params = { session: "bad id" };
    mockRoute.segments = ["(tabs)", "(explore)", "prayers", "[slug]"];
    await show(<Screen header="explore" searchSection="prayers" title="Hail Mary" />);
    expect(screen.queryByTestId("session-complete")).toBeNull();
    expect(screen.getByRole("button", { name: "Search prayers" })).toBeTruthy();
  });

  it("My Parish's website: Back on a tab's first page does the page's own thing, escape too", async () => {
    mockRoute.segments = ["(tabs)", "(parish)", "parish"];
    const onBack = jest.fn();
    const heading = createRef<ViewRef>();
    await show(
      <Screen
        header="stack"
        backShown
        onBack={onBack}
        titleHidden
        scroll="fill"
        headingRef={heading}
        title="St. Mary's"
        testID="parish"
      >
        <View ref={heading} accessible accessibilityRole="header" accessibilityLabel="St. Mary's" />
      </Screen>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).not.toHaveBeenCalled();
    (screen.getByTestId("parish").props.onAccessibilityEscape as () => void)();
    expect(onBack).toHaveBeenCalledTimes(2);
    // The page fills the screen: the bar names it at once, only drawn, with all the room
    // between its two sides (two lines before anything is cut, and then only at the end).
    const title = screen.getByTestId("app-bar-title", hidden);
    expect(flat(title.props.style)).toMatchObject({ opacity: 1, flex: 1 });
    expect(screen.getByText("St. Mary's", hidden).props).toMatchObject({
      numberOfLines: 2,
      ellipsizeMode: "tail",
    });
    expect(screen.queryByTestId("header-search")).toBeNull();
  });

  it("a tab's first page drawn as a pushed page has no Back unless it asks", async () => {
    mockRoute.segments = ["(tabs)", "(parish)", "parish"];
    await show(<Screen header="stack" title="My Parish" testID="root" />);
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(screen.getByTestId("root").props.onAccessibilityEscape).toBeUndefined();
  });

  it("a page's action stands at the top right of its bar", async () => {
    const onPress = jest.fn();
    mockRoute.segments = ["(tabs)", "(content)", "reminders"];
    await show(
      <Screen header="stack" title="Reminders" headerAction={{ label: "Add", onPress }} />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("1.2: the bell and its notifications (E6)", () => {
  const entry = (over: Partial<InboxEntry> = {}): InboxEntry => ({
    id: "n1",
    reminderId: "r1",
    kind: "prayer" as InboxEntry["kind"],
    title: "Pray the Rosary",
    body: "It is time to pray.",
    url: "/prayers/the-rosary",
    firedAt: new Date().toISOString(),
    ...over,
  });

  async function home() {
    mockRoute.segments = ["(tabs)", "(explore)"];
    await show(<Screen header="explore" home title="Explore" testID="home" />);
    await act(async () =>
      fireEvent(screen.getByTestId("app-bar").parent!, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 91 } },
      }),
    );
  }

  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it("the main page's bell: a red dot and the count while one is unread", async () => {
    useInbox.setState({ entries: [entry(), entry({ id: "n2", readAt: "2026-12-01T00:00:00Z" })] });
    await home();
    const bell = screen.getByRole("button", { name: "Notifications" });
    expect(bell.props.accessibilityValue.text).toBe("collapsed, Unread: 1");
    expect(screen.getByTestId("header-bell-dot", hidden)).toBeTruthy();
    expect(screen.queryByTestId("header-search")).toBeNull();
  });

  it("opens under the header: its heading, then every notification; the page behind is hidden", async () => {
    useInbox.setState({ entries: [entry()] });
    await home();
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    const panel = screen.getByTestId("notifications-panel");
    expect(panel.props.accessibilityViewIsModal).toBe(true);
    expect(flat(panel.props.style).top).toBe(91);
    expect(screen.getByRole("header", { name: "Notifications" })).toBeTruthy();
    const row = screen.getByRole("link", { name: /^Pray the Rosary\. It is time to pray\. / });
    expect(row.props.accessibilityLabel).toMatch(/\. Unread$/);
    // Only the panel is reachable: the bar and the page are hidden from the screen reader.
    expect(screen.queryByRole("button", { name: "Via Fidei, Home" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("closing marks everything read: by Close, the dimmed page, or the escape", async () => {
    useInbox.setState({ entries: [entry()] });
    await home();
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("notifications-panel")).toBeNull();
    expect(useInbox.getState().entries.every((e) => e.readAt)).toBe(true);
    expect(
      screen.getByRole("button", { name: "Notifications" }).props.accessibilityValue?.text,
    ).toBe("collapsed");

    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    await fireEvent.press(screen.getByTestId("notifications-backdrop", hidden));
    expect(screen.queryByTestId("notifications-panel")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    await act(async () =>
      (screen.getByTestId("notifications-panel").props.onAccessibilityEscape as () => void)(),
    );
    expect(screen.queryByTestId("notifications-panel")).toBeNull();
  });

  it("a notification opens its page, the reminder's session with it", async () => {
    useInbox.setState({ entries: [entry()] });
    await home();
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    await fireEvent.press(screen.getByTestId("inbox-n1"));
    // As a tapped notification does (openInboxEntry): the prayer in My Content, as the
    // reminder's session (Back + Complete), named at once, My Content's first page under it.
    expect(mockRouter.push).toHaveBeenCalledWith(
      "/(tabs)/(content)/prayers/the-rosary?title=Pray%20the%20Rosary&session=r1",
      { withAnchor: true },
    );
    expect(screen.queryByTestId("notifications-panel")).toBeNull();
  });

  it("a notification with no page of its own only closes the panel, back at the bell (F41)", async () => {
    useInbox.setState({
      entries: [entry({ id: "n2", reminderId: undefined, url: "" })],
    });
    await home();
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    const row = screen.getByTestId("inbox-n2");
    // No link, no chevron: it opens nothing.
    expect(row.props.accessibilityRole).toBeUndefined();
    await fireEvent.press(row);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.queryByTestId("notifications-panel")).toBeNull();
    expect(useInbox.getState().entries.every((e) => e.readAt)).toBe(true);
  });

  it("nothing yet: the panel says so", async () => {
    await home();
    expect(
      screen.getByRole("button", { name: "Notifications" }).props.accessibilityValue?.text,
    ).toBe("collapsed");
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("No notifications yet.")).toBeTruthy();
  });
});

describe("VoiceOver's escape (two-finger Z)", () => {
  it("a modal closes with it, as its Close does; a pushed screen goes back; a tab root has none", async () => {
    const close = jest.fn();
    await show(<Screen header="modal" title="Log in" testID="modal" onClose={close} />);
    const onEscape = screen.getByTestId("modal").props.onAccessibilityEscape as () => void;
    expect(onEscape).toEqual(expect.any(Function));
    onEscape();
    expect(close).toHaveBeenCalledTimes(1);
    await show(<Screen header="modal" title="Name" testID="modal-default" />);
    expect(screen.getByTestId("modal-default").props.onAccessibilityEscape).toEqual(
      expect.any(Function),
    );
    await show(<Screen header="stack" title="Hail Mary" testID="pushed" />);
    expect(screen.getByTestId("pushed").props.onAccessibilityEscape).toEqual(expect.any(Function));
    await show(<Screen title="Prayers" testID="root" />);
    expect(screen.getByTestId("root").props.onAccessibilityEscape).toBeUndefined();
  });
});

describe("the iPad sidebar (a covered leading edge)", () => {
  const SIDEBAR = {
    frame: { x: 0, y: 0, width: 1180, height: 820 },
    insets: { top: 24, left: 280, right: 0, bottom: 20 },
  };
  const iPad = async (el: React.ReactElement) => {
    const window = { width: 1180, height: 820, scale: 2, fontScale: 1 };
    Dimensions.set({ window, screen: window });
    await render(<SafeAreaProvider initialMetrics={SIDEBAR}>{el}</SafeAreaProvider>);
  };

  it("the column is centred in what the sidebar leaves (never under it), and the window is still expanded", async () => {
    await iPad(
      <Screen
        title="Profile"
        testID="profile"
        columns={{ left: <Text>Photo</Text>, right: <Text>Settings</Text>, minClass: "expanded" }}
      />,
    );
    await measure("profile", 1180, 820);
    const content = flat(scrollers()[0].props.contentContainerStyle);
    // 1180 - 280 = 900 pt left for the page: the wide column (1080) takes all of it.
    expect(content).toMatchObject({ width: 900, marginLeft: 280 });
    expect(screen.getByTestId("columns")).toBeTruthy();
  });

  it("a reading page keeps its 680 pt column, centred right of the sidebar", async () => {
    await iPad(<Screen header="stack" title="Hail Mary" reading testID="page" />);
    await measure("page", 1180, 820);
    const content = flat(scrollers()[0].props.contentContainerStyle);
    expect(content).toMatchObject({ width: 680, marginLeft: 280 + 110 });
  });

  it('scroll="fill" (the parish website) keeps clear of the sidebar too', async () => {
    const heading = createRef<ViewRef>();
    await iPad(
      <Screen title="Parish" scroll="fill" headingRef={heading} testID="fill">
        <View testID="site" />
      </Screen>,
    );
    const body = screen.getByTestId("site").parent as unknown as { props: { style: unknown } };
    expect(flat(body.props.style)).toMatchObject({ paddingLeft: 280, paddingRight: 0 });
  });

  it("the window class is the width the content has", () => {
    expect(availableWidth(1180, { left: 280, right: 0 })).toBe(900);
    expect(windowClassFor(availableWidth(1180, { left: 280, right: 0 }))).toBe("expanded");
    expect(windowClassFor(availableWidth(820, { left: 280, right: 0 }))).toBe("compact");
    expect(columnFrame(390, { left: 0, right: 0 }, 736)).toEqual({ width: 390, marginLeft: 0 });
    // An Android tablet's screen beside the 96 dp rail: centred in the screen, not the window.
    expect(columnFrame(1280 - 96, { left: 0, right: 0 }, 736)).toEqual({
      width: 736,
      marginLeft: 224,
    });
    expect(columnFrame(1180, { left: 280, right: 0 }, 736)).toEqual({
      width: 736,
      marginLeft: 280 + 82,
    });
  });
});
