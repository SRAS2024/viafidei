/**
 * The app bar (DESIGN-1.1 §2.4). Each test fails on 854fe4ed (1.0's Header: the lockup at the
 * left, no compact title, no modal mode, no iPad or rail plans).
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { resetA11yFlags, useA11yFlags } from "@/a11y/flags";
import { AppBar, appBarPlan } from "@/components";
import { light, type } from "@/theme/tokens";

const mockChrome = { brandInRail: false, searchInRail: false, tabAccessory: false };
jest.mock("@/shell/chrome", () => ({ useShellChrome: () => mockChrome }));
const mockRouter = {
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));

const PHONE = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const hidden = { includeHiddenElements: true } as const;
const flat = (s: unknown) => StyleSheet.flatten(s as never) ?? {};

function windowOf(width: number, fontScale = 1) {
  const window = { width, height: 1000, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
}

async function show(el: React.ReactElement) {
  await render(<SafeAreaProvider initialMetrics={PHONE}>{el}</SafeAreaProvider>);
}

beforeEach(() => {
  windowOf(390);
  Object.assign(mockChrome, { brandInRail: false, searchInRail: false, tabAccessory: false });
  resetA11yFlags();
  jest.clearAllMocks();
});

describe("what the bar draws", () => {
  it("phones: the lockup centred on tab roots; Back, title and Search on pushed screens", () => {
    const base = { padRegular: false, brandInRail: false, searchInRail: false, showSearch: true };
    expect(appBarPlan({ ...base, mode: "tab" })).toEqual({
      shown: true,
      left: "none",
      center: "lockup",
      search: true,
    });
    expect(appBarPlan({ ...base, mode: "stack" })).toEqual({
      shown: true,
      left: "back",
      center: "title",
      search: true,
    });
  });

  it("iPad in regular width: the lockup at the leading edge, Search trailing", () => {
    const plan = appBarPlan({
      mode: "tab",
      padRegular: true,
      brandInRail: false,
      searchInRail: false,
      showSearch: true,
    });
    expect(plan).toMatchObject({ left: "lockup", center: "none", search: true });
  });

  it("Android tablets with the rail: no bar on tab roots; pushed screens keep Back and the title", () => {
    const rail = { padRegular: false, brandInRail: true, searchInRail: true, showSearch: true };
    expect(appBarPlan({ ...rail, mode: "tab" }).shown).toBe(false);
    expect(appBarPlan({ ...rail, mode: "stack" })).toEqual({
      shown: true,
      left: "back",
      center: "title",
      search: false,
    });
  });

  it("the account modals: Close on the left and no Search", () => {
    expect(
      appBarPlan({
        mode: "modal",
        padRegular: false,
        brandInRail: false,
        searchInRail: false,
        showSearch: true,
      }),
    ).toEqual({ shown: true, left: "close", center: "title", search: false });
  });
});

describe("the bar as drawn", () => {
  it("the lockup is one button, 'Via Fidei, Today', with the Large Content Viewer", async () => {
    await show(<AppBar mode="tab" />);
    const lockup = screen.getByRole("button", { name: "Via Fidei, Today" });
    expect(lockup.props.accessibilityShowsLargeContentViewer).toBe(true);
    expect(lockup.props.accessibilityLargeContentTitle).toBe("Via Fidei");
    // The wordmark is Cormorant 17 at .34em, and grows to 1.5x at most (chrome).
    const word = screen.getByText("VIA FIDEI");
    expect(flat(word.props.style).fontSize).toBe(type.wordmarkBar.size);
    expect(word.props.maxFontSizeMultiplier).toBe(1.5);
    expect(screen.getByRole("button", { name: "Search" }).props.accessibilityHint).toBe(
      "Opens search.",
    );
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("phones centre the lockup between two equal sides; the iPad puts it first", async () => {
    type Node = { props: { testID?: string }; children: Node[] };
    const barRow = () => (screen.getByTestId("app-bar") as unknown as Node).children[1];
    await show(<AppBar mode="tab" />);
    // Phone: [empty side] [lockup] [side with Search].
    expect(barRow().children[1].props.testID).toBe("header-home");
    expect(barRow().children[0].children).toHaveLength(0);

    const pad = jest
      .spyOn(Platform as unknown as { isPad: boolean }, "isPad", "get")
      .mockReturnValue(true);
    windowOf(1032);
    try {
      await show(<AppBar mode="tab" />);
      // iPad: the lockup is inside the leading side, not between the sides.
      expect(barRow().children[0].children[0].props.testID).toBe("header-home");
    } finally {
      pad.mockRestore();
    }
  });

  it("with large text the lockup shows the mark only (the name is still spoken)", async () => {
    windowOf(390, 1.5);
    await show(<AppBar mode="tab" />);
    expect(screen.queryByText("VIA FIDEI")).toBeNull();
    expect(screen.getByRole("button", { name: "Via Fidei, Today" })).toBeTruthy();
  });

  it("Android tablets with the rail draw no bar on tab roots", async () => {
    Object.assign(mockChrome, { brandInRail: true, searchInRail: true });
    await show(<AppBar mode="tab" />);
    expect(screen.queryByTestId("app-bar")).toBeNull();
    expect(screen.queryByRole("button", { name: "Via Fidei, Today" })).toBeNull();
    await show(<AppBar mode="stack" title="Hail Mary" />);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull();
  });

  it("the compact title is only drawn: hidden from the screen reader, never read twice", async () => {
    await show(<AppBar mode="stack" title="Hail Mary" compactTitle scrolled />);
    const title = screen.getByTestId("app-bar-title", hidden);
    expect(title.props.accessibilityElementsHidden).toBe(true);
    expect(title.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByText("Hail Mary")).toBeNull();
    expect(screen.getByText("Hail Mary", hidden)).toBeTruthy();
    expect(flat(screen.getByText("Hail Mary", hidden).props.style).fontSize).toBe(
      type.compactTitle.size,
    );
  });

  it("a modal has Close on the left and no Search; Close closes it", async () => {
    const onClose = jest.fn();
    await show(<AppBar mode="modal" title="Log in" onClose={onClose} />);
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("an iOS modal is a sheet below the status bar: no empty band of the window's top inset", async () => {
    await show(<AppBar mode="modal" title="Log in" />);
    expect(Platform.OS).toBe("ios");
    expect(flat(screen.getByTestId("app-bar").props.style).paddingTop).toBeLessThan(47);
    await show(<AppBar mode="stack" title="Hail Mary" />);
    expect(flat(screen.getAllByTestId("app-bar").at(-1)!.props.style).paddingTop).toBe(47);
  });

  it("transparent at the top; the paper at 0.94 with a hairline once content is under it", async () => {
    await show(<AppBar mode="tab" scrolled />);
    const ground = flat(screen.getByTestId("app-bar-ground", hidden).props.style);
    expect(ground.backgroundColor).toBe(light.barSolid);
    expect(ground.borderBottomColor).toBe(light.rule);
  });

  it("Reduce Transparency or Increase Contrast: solid paper and the stronger rule", async () => {
    await show(<AppBar mode="tab" scrolled />);
    await act(async () => useA11yFlags.setState({ reduceTransparency: true }));
    const ground = flat(screen.getByTestId("app-bar-ground", hidden).props.style);
    expect(ground.backgroundColor).toBe(light.paper);
    expect(ground.borderBottomColor).toBe(light.ruleStrong);
  });
});
