/**
 * Screen's 1.1 modes (DESIGN-1.1 §8.2, §10.2): fill, columns, footer, the large title, the
 * Now praying row, Android's rail. Each test fails on 854fe4ed (none of these existed).
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import { AccessibilityInfo, Dimensions, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";

import { targetKey, usePlayer } from "@/audio";
import { registerOnScreen, useNowPrayingStore } from "@/audio/nowPraying";
import { Screen, Text } from "@/components";
import { columnFrame } from "@/components/Screen";
import { availableWidth, windowClassFor } from "@/theme/layout";
import { type } from "@/theme/tokens";

const mockChrome = { brandInRail: false, searchInRail: false, tabAccessory: false };
jest.mock("@/shell/chrome", () => ({ useShellChrome: () => mockChrome }));
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => [],
    useRouter: () => ({
      push: jest.fn(),
      navigate: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      dismissTo: jest.fn(),
      canGoBack: () => true,
    }),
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
  Object.assign(mockChrome, { brandInRail: false, searchInRail: false, tabAccessory: false });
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

describe("Android tablets with the rail", () => {
  it("a tab root draws no bar and starts under the status bar; pushed screens keep Back", async () => {
    Object.assign(mockChrome, { brandInRail: true, searchInRail: true });
    await show(<Screen title="Prayers" testID="root" />);
    expect(screen.queryByTestId("app-bar")).toBeNull();
    expect(flat(screen.getByTestId("root").props.style).paddingTop).toBe(47);
    await show(<Screen header="stack" title="Hail Mary" />);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  });

  it("once content scrolls under the status bar, a strip with the bar's scrolled look gives it an edge", async () => {
    Object.assign(mockChrome, { brandInRail: true, searchInRail: true });
    await show(<Screen title="Today" testID="root" />);
    const strip = () =>
      flat(screen.getByTestId("status-strip", { includeHiddenElements: true }).props.style);
    expect(strip()).toMatchObject({ height: 47, opacity: 0, borderBottomWidth: 1 });
    await act(async () =>
      scrollers()[0]!.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 120 } } }),
    );
    expect(strip().opacity).toBe(1);
    // Phones and pushed screens have the bar's own ground instead.
    Object.assign(mockChrome, { brandInRail: false, searchInRail: false });
    await show(<Screen title="Today" />);
    expect(screen.queryByTestId("status-strip", { includeHiddenElements: true })).toBeNull();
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
