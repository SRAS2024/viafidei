/**
 * The app bar (DESIGN-1.1 §2.4; 1.2 contract 2: Explore's header with the lockup at the top
 * left, the bell on the main page and a search bar elsewhere, the ≡ menu; pushed pages with
 * Back, a page's action or Complete). Assertions are on the accessibility tree.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Platform, StyleSheet, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { resetA11yFlags, useA11yFlags } from "@/a11y/flags";
import { AppBar, appBarPlan } from "@/components";
import { SEARCH_FIELD_MAX_WIDE, searchBarName, searchFieldMax } from "@/components/AppBar";
import { sectionSearchHref } from "@/screens/search";
import { lockupMarkFrame, LOCKUP } from "@/shell/lockupFrame";
import { useLists } from "@/store/lists";
import { ThemeProvider } from "@/theme";
import { light, type } from "@/theme/tokens";

import { stands } from "./support/reader";

const mockChrome = { tabAccessory: false };
jest.mock("@/shell/chrome", () => ({ useShellChrome: () => mockChrome }));
const mockRouter = {
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
// The page's focus effect is kept, not run: a test runs it to bring the page in front, and runs
// what it returns to leave the page.
const mockFocus: { effect?: () => void | (() => void) } = {};
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void | (() => void)) => {
    mockFocus.effect = effect;
  },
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

/** The bar's controls in the order the screen reader meets them. */
const order = () =>
  within(screen.getByTestId("app-bar"))
    .getAllByRole(/^(button|link)$/)
    .map((e) => e.props.accessibilityLabel as string);

beforeEach(() => {
  windowOf(390);
  Object.assign(mockChrome, { tabAccessory: false });
  resetA11yFlags();
  jest.clearAllMocks();
});

describe("what the bar draws (1.2 contract 2)", () => {
  it("Explore's main page: the lockup at the top left; the bell, then the menu", () => {
    expect(appBarPlan({ mode: "explore", home: true })).toEqual({
      leading: "none",
      lockup: true,
      title: false,
      trailing: ["bell", "menu"],
    });
  });

  it("Explore's other pages: Back, the lockup; a search bar instead of the bell (E2, E8)", () => {
    expect(appBarPlan({ mode: "explore" })).toEqual({
      leading: "back",
      lockup: true,
      title: false,
      trailing: ["search", "menu"],
    });
  });

  it("the menu: the X at the top left (E3)", () => {
    expect(appBarPlan({ mode: "menu" })).toEqual({
      leading: "menuClose",
      lockup: true,
      title: false,
      trailing: [],
    });
  });

  it("1.3.1: a content type's page in the menu: Back (the X turned into it), the lockup, the search icon; no ≡", () => {
    expect(appBarPlan({ mode: "menuGroup" })).toEqual({
      leading: "back",
      lockup: true,
      title: false,
      trailing: ["search"],
    });
  });

  it("the other tabs' first pages: the lockup where Explore has it, and a page's action", () => {
    expect(appBarPlan({ mode: "tab" })).toMatchObject({ leading: "none", lockup: true });
    expect(appBarPlan({ mode: "tab", action: true }).trailing).toEqual(["action"]);
  });

  it("pushed pages: Back and the title; the page's action, or Complete from a reminder", () => {
    expect(appBarPlan({ mode: "stack" })).toEqual({
      leading: "back",
      lockup: false,
      title: true,
      trailing: [],
    });
    expect(appBarPlan({ mode: "stack", back: false }).leading).toBe("none");
    expect(appBarPlan({ mode: "stack", action: true }).trailing).toEqual(["action"]);
    // Complete wins over a page's own action.
    expect(appBarPlan({ mode: "stack", action: true, slot: true }).trailing).toEqual(["slot"]);
  });

  it("the account modals: Close on the left, the title, nothing else", () => {
    expect(appBarPlan({ mode: "modal" })).toEqual({
      leading: "close",
      lockup: false,
      title: true,
      trailing: [],
    });
  });

  it("the lockup's place, for the landing's animation to end on (stream B)", () => {
    expect(lockupMarkFrame({ top: 47, left: 0 }, "ios")).toEqual({
      x: 16,
      y: 47 + 7,
      width: LOCKUP.mark.w,
      height: LOCKUP.mark.h,
    });
    expect(lockupMarkFrame({ top: 24, left: 48 }, "android")).toEqual({
      x: 64,
      y: 24 + 9,
      width: 22,
      height: 30,
    });
  });
});

describe("Explore's header as drawn", () => {
  const bell = (over: Partial<{ open: boolean; unread: number }> = {}) => ({
    open: false,
    unread: 0,
    onToggle: jest.fn(),
    ...over,
  });

  it("main page: 'Via Fidei, Home', then Notifications, then Open menu", async () => {
    await show(<AppBar mode="explore" home bell={bell()} />);
    expect(order()).toEqual(["Via Fidei, Home", "Notifications", "Open menu"]);
    const lockup = screen.getByRole("button", { name: "Via Fidei, Home" });
    expect(lockup.props.accessibilityShowsLargeContentViewer).toBe(true);
    expect(lockup.props.accessibilityLargeContentTitle).toBe("Via Fidei");
    // The wordmark is Cormorant 17 at .34em, and grows to 1.5x at most (chrome).
    const word = screen.getByText("VIA FIDEI");
    expect(flat(word.props.style).fontSize).toBe(type.wordmarkBar.size);
    expect(word.props.maxFontSizeMultiplier).toBe(1.5);
    // No search on the main page (E8), no Back.
    expect(screen.queryByTestId("header-search")).toBeNull();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("the lockup stands first, at the top left, 16 pt in", async () => {
    await show(<AppBar mode="explore" home bell={bell()} />);
    type Node = { props: { testID?: string; style?: unknown }; children: Node[] };
    const bar = screen.getByTestId("app-bar") as unknown as Node;
    const row = bar.children[1]!;
    expect(row.children[0]!.props.testID).toBe("header-home");
    const pad = flat(bar.props.style).paddingLeft as number;
    const own = flat(screen.getByTestId("header-home").props.style).paddingHorizontal as number;
    expect(pad + own).toBe(LOCKUP.left);
  });

  it("the bell: no dot while all is read; the red dot and the count once one is unread", async () => {
    await show(<AppBar mode="explore" home bell={bell()} />);
    const quiet = screen.getByRole("button", { name: "Notifications" });
    expect(quiet.props.accessibilityValue?.text).toBe("collapsed");
    expect(quiet.props.accessibilityHint).toBe("Shows your notifications.");
    expect(stands(quiet)).toEqual({ expanded: false });
    expect(screen.queryByTestId("header-bell-dot", hidden)).toBeNull();

    await show(<AppBar mode="explore" home bell={bell({ unread: 2, open: true })} />);
    const loud = screen.getByRole("button", { name: "Notifications" });
    expect(loud.props.accessibilityValue).toEqual({ text: "expanded, Unread: 2" });
    expect(stands(loud)).toEqual({ expanded: true });
    expect(loud.props.accessibilityHint).toBe("Hides your notifications.");
    expect(flat(screen.getByTestId("header-bell-dot", hidden).props.style).backgroundColor).toBe(
      light.destructive,
    );
  });

  it("the bell and the menu do what they say", async () => {
    const b = bell();
    await show(<AppBar mode="explore" home bell={b} />);
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    expect(b.onToggle).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Open menu" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/menu");
    await fireEvent.press(screen.getByRole("button", { name: "Via Fidei, Home" }));
    // To the one main page (how the tab goes back to it: __tests__/first-pages.test.tsx).
    expect(mockRouter.navigate).toHaveBeenCalledWith("/", expect.anything());
  });

  it("a section: Back, the full lockup, the 'Search prayers' magnifier, then the menu", async () => {
    await show(<AppBar mode="explore" searchSection="prayers" />);
    expect(order()).toEqual(["Back", "Via Fidei, Home", "Search prayers", "Open menu"]);
    // The wordmark is back on section pages (the icon leaves room for it).
    expect(screen.getByText("VIA FIDEI")).toBeTruthy();
    const search = screen.getByRole("button", { name: "Search prayers" });
    expect(search.props.accessibilityHint).toBe("Opens the search field.");
    expect(stands(search)).toEqual({ expanded: false });
    expect(screen.queryByTestId("header-search-input")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  describe("the magnifier opens a real search field (1.3 S1)", () => {
    const open = async (section: "prayers" | "parishes" = "prayers") => {
      await show(<AppBar mode="explore" searchSection={section} />);
      await fireEvent.press(screen.getByTestId("header-search"));
      return screen.getByTestId("header-search-input");
    };

    it("opens a labelled field and a Close button, and the lockup gives way", async () => {
      const field = await open();
      expect(field.props.accessibilityLabel).toBe("Search prayers");
      expect(field.props.placeholder).toBe("Search prayers");
      expect(field.props.returnKeyType).toBe("search");
      expect(field.props.autoFocus).toBe(true);
      expect(screen.queryByText("VIA FIDEI")).toBeNull();
      expect(order()).toEqual(["Back", "Close search", "Open menu"]);
      expect(screen.queryByTestId("header-search")).toBeNull();
    });

    it.each([
      ["ios", 44],
      ["android", 48],
    ] as const)("%s: a touch anywhere in its row, %i high, is in the field", async (os, least) => {
      const was = Platform.OS;
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      try {
        await show(
          <ThemeProvider>
            <AppBar mode="explore" searchSection="prayers" />
          </ThemeProvider>,
        );
        await fireEvent.press(screen.getByTestId("header-search"));
        const field = screen.getByTestId("header-search-input");
        expect(flat(field.props.style).minHeight).toBeGreaterThanOrEqual(least);
      } finally {
        Object.defineProperty(Platform, "OS", { value: was, configurable: true });
      }
    });

    it("parishes: the placeholder is the website's field words, the label the page's", async () => {
      const field = await open("parishes");
      expect(field.props.placeholder).toBe("Name, city or postal code");
      expect(field.props.accessibilityLabel).toBe("Search by name, city or postal code");
    });

    it("submitting opens the section's results with the words, then closes the field", async () => {
      const field = await open();
      await fireEvent.changeText(field, "  holy rosary ");
      await fireEvent(field, "submitEditing");
      expect(mockRouter.push).toHaveBeenCalledWith(
        expect.stringMatching(/\/search\?section=prayers&q=holy%20rosary$/),
        expect.anything(),
      );
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      expect(stands(screen.getByTestId("header-search"))).toEqual({
        expanded: false,
      });
    });

    it("the list's filter rides along", async () => {
      useLists.getState().set("prayers", { filter: "marian" });
      const field = await open();
      await fireEvent.changeText(field, "ave");
      await fireEvent(field, "submitEditing");
      expect(mockRouter.push).toHaveBeenCalledWith(
        expect.stringMatching(/\/search\?section=prayers&filter=marian&q=ave$/),
        expect.anything(),
      );
      useLists.setState({ lists: {} });
    });

    it("an empty submit, Close and a blur with nothing typed all put it away", async () => {
      let field = await open();
      await fireEvent(field, "submitEditing");
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(screen.getByTestId("header-search")).toBeTruthy();
      field = await (async () => {
        await fireEvent.press(screen.getByTestId("header-search"));
        return screen.getByTestId("header-search-input");
      })();
      await fireEvent.press(screen.getByRole("button", { name: "Close search" }));
      expect(screen.getByRole("button", { name: "Search prayers" })).toBeTruthy();
      await fireEvent.press(screen.getByTestId("header-search"));
      await fireEvent(screen.getByTestId("header-search-input"), "blur");
      expect(screen.getByRole("button", { name: "Search prayers" })).toBeTruthy();
      expect(field).toBeTruthy();
    });

    it("an empty Search key gives the screen reader back to the magnifier (its blur comes after)", async () => {
      const moved: string[] = [];
      jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (type === "focus" && id) moved.push(id);
      });
      const field = await open();
      // The keyboard's Search key: iOS says "submit", then the field loses the keyboard.
      await act(async () => {
        field.props.onSubmitEditing();
        field.props.onBlur();
      });
      await act(() => new Promise((r) => setTimeout(r, 300)));
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      expect(moved).toContain("header-search");
    });

    it("a blur with nothing typed gives the screen reader back to the magnifier, as Close does (1.3.1 Q1)", async () => {
      const moved: string[] = [];
      jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (type === "focus" && id) moved.push(id);
      });
      const field = await open();
      await fireEvent(field, "blur");
      await act(() => new Promise((r) => setTimeout(r, 300)));
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      expect(moved).toContain("header-search");
    });

    it("but not on a page being left (the tap that took the keyboard away opened another page)", async () => {
      const moved: string[] = [];
      jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (type === "focus" && id) moved.push(id);
      });
      const enter = () => {
        const leave = mockFocus.effect?.();
        return () => {
          if (typeof leave === "function") leave();
        };
      };
      // The field's blur first, then the page is left before the magnifier is given focus.
      let field = await open();
      let leave = enter();
      await act(async () => {
        field.props.onBlur();
      });
      await act(async () => leave());
      await act(() => new Promise((r) => setTimeout(r, 300)));
      expect(moved).not.toContain("header-search");
      // The page is left first, then the field's blur arrives.
      leave = enter();
      await fireEvent.press(screen.getByTestId("header-search"));
      field = screen.getByTestId("header-search-input");
      const blur = field.props.onBlur as () => void;
      await act(async () => leave());
      await act(async () => blur());
      await act(() => new Promise((r) => setTimeout(r, 300)));
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      expect(moved).not.toContain("header-search");
    });

    it("a blur with words typed keeps the field open", async () => {
      const field = await open();
      await fireEvent.changeText(field, "ros");
      await fireEvent(field, "blur");
      expect(screen.getByTestId("header-search-input")).toBeTruthy();
    });

    it("the escape gesture closes it", async () => {
      await open();
      await act(async () => {
        screen.getByTestId("header-search-open").props.onAccessibilityEscape();
      });
      expect(screen.queryByTestId("header-search-input")).toBeNull();
    });

    it("Reduce Motion: the field is whole at once", async () => {
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
      await open();
      await act(async () => {});
      expect(flat(screen.getByTestId("header-search-open").props.style).opacity).toBe(1);
    });
  });

  it("pure: a search's address carries its words", () => {
    expect(sectionSearchHref("prayers", null, "a b&c")).toBe("/search?section=prayers&q=a%20b%26c");
    expect(sectionSearchHref(undefined, null, "rosary")).toBe("/search?q=rosary");
    expect(sectionSearchHref("prayers", null, "   ")).toBe("/search?section=prayers&focus=1");
  });

  it("pure: the bar's name begins with the words it draws, in any language (F39)", () => {
    const en = { label: "Search prayers", full: "Search prayers", short: "Search" };
    expect(searchBarName("full", en)).toBe("Search prayers");
    expect(searchBarName("short", en)).toBe("Search prayers");
    expect(searchBarName("icon", en)).toBe("Search prayers");
    const de = { label: "Gebete durchsuchen", full: "Gebete durchsuchen", short: "Suche" };
    expect(searchBarName("short", de)).toBe("Suche: Gebete durchsuchen");
    expect(searchBarName("icon", de)).toBe("Gebete durchsuchen");
    // "Recherche" is not the word "Rechercher"; Chinese needs no space after its word.
    const fr = {
      label: "Rechercher une prière",
      full: "Rechercher une prière",
      short: "Recherche",
    };
    expect(searchBarName("short", fr)).toBe("Recherche: Rechercher une prière");
    const zh = { label: "搜索祈祷文", full: "搜索祈祷文", short: "搜索" };
    expect(searchBarName("short", zh)).toBe("搜索祈祷文");
  });

  it("pure: on any tablet the field stops at a field's width (F42)", () => {
    expect(searchFieldMax(false, "compact")).toBeUndefined();
    expect(searchFieldMax(false, "medium")).toBe(SEARCH_FIELD_MAX_WIDE);
    expect(searchFieldMax(false, "expanded")).toBe(SEARCH_FIELD_MAX_WIDE);
    // An iPad's floating tab bar asks for a little less.
    expect(searchFieldMax(true, "expanded")).toBe(260);
  });

  it("an Android tablet: the open field stops at 320 instead of running across the bar (F42)", async () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    try {
      windowOf(1280);
      await show(<AppBar mode="explore" searchSection="prayers" />);
      await fireEvent.press(screen.getByTestId("header-search"));
      expect(flat(screen.getByTestId("header-search-open").props.style).maxWidth).toBe(320);
    } finally {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });

  describe("Android: a finger on a bar icon names its button (TalkBack's explore by touch)", () => {
    // On the emulator a touch on the ≡'s bars, the X/arrow or the bell's drawing said nothing:
    // the icon's own views swallowed the hover TalkBack names things from. A bare pad laid over
    // the whole button, drawn after the icon, takes it for the button.
    const os = Platform.OS;
    beforeEach(() => {
      windowOf(390);
      Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    });
    afterEach(() => {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    });
    const padOf = (id: string) => {
      const button = screen.getByTestId(id);
      const pad = within(button).getByTestId(`${id}-hover`, hidden);
      expect(pad.props.importantForAccessibility).toBe("no");
      expect(pad.props.collapsable).toBe(false);
      expect(flat(pad.props.style)).toMatchObject({
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      });
      // Drawn last, so it lies over the icon.
      const kids = button.children.filter((k) => typeof k !== "string");
      expect(kids.length).toBeGreaterThan(1);
      expect(kids[kids.length - 1]).toBe(pad);
    };

    it("the main page: the bell and the ≡", async () => {
      await show(<AppBar mode="explore" home bell={bell()} />);
      ["header-bell", "header-menu"].forEach(padOf);
    });

    it("the menu: its X", async () => {
      await show(<AppBar mode="menu" />);
      padOf("header-menu-close");
    });

    it("a content type's page: the back arrow, the magnifier and the field's Close", async () => {
      await show(<AppBar mode="menuGroup" searchSection="saints" />);
      ["header-back", "header-search"].forEach(padOf);
      await fireEvent.press(screen.getByTestId("header-search"));
      padOf("header-search-close");
    });

    it("not on iOS: VoiceOver finds a button by its frame", async () => {
      Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
      await show(<AppBar mode="explore" home bell={bell()} />);
      expect(screen.queryByTestId("header-menu-hover", hidden)).toBeNull();
      expect(screen.queryByTestId("header-bell-hover", hidden)).toBeNull();
    });
  });

  it("large text: the mark alone and the magnifier, each still named", async () => {
    windowOf(390, 1.5);
    await show(<AppBar mode="explore" searchSection="saints" />);
    expect(screen.queryByText("VIA FIDEI")).toBeNull();
    expect(screen.getByRole("button", { name: "Via Fidei, Home" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Search saints" })).toBeTruthy();
  });

  it("the menu: 'Close menu' at the top left, then the lockup; nothing else", async () => {
    await show(<AppBar mode="menu" />);
    expect(order()).toEqual(["Close menu", "Via Fidei, Home"]);
    await fireEvent.press(screen.getByRole("button", { name: "Close menu" }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  describe("1.3.1 Q1: a content type's page in the menu", () => {
    it("Back, the lockup, then the magnifier at the top right; Back goes back", async () => {
      await show(<AppBar mode="menuGroup" searchSection="prayers" />);
      expect(order()).toEqual(["Back", "Via Fidei, Home", "Search prayers"]);
      expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
      const toggle = screen.getByTestId("header-search");
      expect(toggle.props.accessibilityHint).toBe("Opens the search field.");
      expect(stands(toggle)).toEqual({ expanded: false });
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Back" }));
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });

    it("the magnifier opens the full field across the bar: the lockup gives way, Close at its end", async () => {
      await show(<AppBar mode="menuGroup" searchSection="saints" />);
      await fireEvent.press(screen.getByTestId("header-search"));
      const field = screen.getByTestId("header-search-input");
      expect(field.props.accessibilityLabel).toBe("Search saints");
      expect(field.props.autoFocus).toBe(true);
      expect(screen.queryByText("VIA FIDEI")).toBeNull();
      expect(order()).toEqual(["Back", "Close search"]);
      // A phone: the field takes all the room the row leaves (no field width cap).
      expect(flat(screen.getByTestId("header-search-open").props.style).maxWidth).toBeUndefined();
      await fireEvent.press(screen.getByRole("button", { name: "Close search" }));
      expect(screen.getByRole("button", { name: "Search saints" })).toBeTruthy();
    });

    it("submitting searches the type's own section, without a filter its list may hold", async () => {
      useLists.getState().set("prayers", { filter: "marian" });
      await show(<AppBar mode="menuGroup" searchSection="prayers" />);
      await fireEvent.press(screen.getByTestId("header-search"));
      const field = screen.getByTestId("header-search-input");
      await fireEvent.changeText(field, " rosary ");
      await fireEvent(field, "submitEditing");
      expect(mockRouter.push).toHaveBeenCalledWith(
        expect.stringMatching(/\/search\?section=prayers&q=rosary$/),
        expect.anything(),
      );
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      useLists.setState({ lists: {} });
    });

    it("it puts itself away as on a section's page: an empty submit, a blur with nothing typed, the escape", async () => {
      const moved: string[] = [];
      jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (type === "focus" && id) moved.push(id);
      });
      await show(<AppBar mode="menuGroup" searchSection="liturgy" />);
      const open = async () => {
        await fireEvent.press(screen.getByTestId("header-search"));
        return screen.getByTestId("header-search-input");
      };
      await fireEvent(await open(), "submitEditing");
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      await fireEvent(await open(), "blur");
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      const field = await open();
      await fireEvent.changeText(field, "advent");
      await fireEvent(field, "blur");
      expect(screen.getByTestId("header-search-input")).toBeTruthy();
      await act(async () => {
        screen.getByTestId("header-search-open").props.onAccessibilityEscape();
      });
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      // The screen reader is given back the magnifier once the field is put away.
      await act(() => new Promise((r) => setTimeout(r, 300)));
      expect(moved).toContain("header-search");
    });

    it("an Android tablet: the open field stops at 320 there too", async () => {
      const os = Platform.OS;
      Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
      try {
        windowOf(1280);
        await show(<AppBar mode="menuGroup" searchSection="history" />);
        await fireEvent.press(screen.getByTestId("header-search"));
        expect(flat(screen.getByTestId("header-search-open").props.style).maxWidth).toBe(320);
      } finally {
        Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      }
    });

    it("large text: the mark alone and the magnifier, each still named", async () => {
      windowOf(390, 1.5);
      await show(<AppBar mode="menuGroup" searchSection="history" />);
      expect(screen.queryByText("VIA FIDEI")).toBeNull();
      expect(order()).toEqual(["Back", "Via Fidei, Home", "Search History"]);
    });
  });
});

describe("the other headers as drawn", () => {
  it("a tab's first page: the lockup at the top left, and its action at the top right", async () => {
    const onPress = jest.fn();
    await show(
      <AppBar mode="tab" headerAction={{ label: "Edit", onPress, testID: "edit-parish" }} />,
    );
    expect(order()).toEqual(["Via Fidei, Home", "Edit"]);
    await fireEvent.press(screen.getByTestId("edit-parish"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["its words", { label: "Save" }],
    ["its icon", { label: "More", icon: "more" as const }],
  ])("the page's action under way (%s): said as busy, dim, not pressed again", async (_, look) => {
    const onPress = jest.fn();
    const action = { ...look, onPress };
    await show(<AppBar mode="stack" title="Advent" headerAction={action} />);
    const button = () => screen.getByRole("button", { name: look.label });
    expect(button()).toBeEnabled();
    expect(button()).not.toBeBusy();
    expect(flat(button().props.style).opacity).toBe(1);
    await screen.rerender(
      <SafeAreaProvider initialMetrics={PHONE}>
        <AppBar mode="stack" title="Advent" headerAction={{ ...action, busy: true }} />
      </SafeAreaProvider>,
    );
    expect(button()).toBeDisabled();
    expect(stands(button())).toMatchObject({ busy: true });
    expect(flat(button().props.style).opacity).toBe(0.55);
    await fireEvent.press(button());
    expect(onPress).not.toHaveBeenCalled();
  });

  it("a pushed page: Back (its own onBack when given) and the page's action", async () => {
    const onBack = jest.fn();
    await show(
      <AppBar
        mode="stack"
        title="Hail Mary"
        onBack={onBack}
        headerAction={{ label: "Done", onPress: jest.fn() }}
      />,
    );
    expect(order()).toEqual(["Back", "Done"]);
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it("backShown false: no Back on a tab's first page drawn as a pushed page", async () => {
    await show(<AppBar mode="stack" title="My Parish" backShown={false} />);
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("a prayer opened from a reminder: Back, and the slot (Complete) at the top right", async () => {
    await show(
      <AppBar
        mode="stack"
        title="Hail Mary"
        headerAction={{ label: "Done", onPress: jest.fn() }}
        slot={
          <Text accessibilityRole="button" accessibilityLabel="Complete">
            Complete
          </Text>
        }
      />,
    );
    expect(order()).toEqual(["Back", "Complete"]);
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

  it("a long title has all the room between two equal sides, so it stays centred", async () => {
    await show(
      <AppBar
        mode="stack"
        title="St. John the Evangelist Church"
        compactTitle
        headerAction={{ label: "Done", onPress: jest.fn() }}
      />,
    );
    const start = screen.getByTestId("app-bar-start", hidden);
    const end = screen.getByTestId("app-bar-end", hidden);
    // What each side holds, measured: both sides take the wider one's width.
    await fireEvent(start.children[0] as never, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 44, height: 44 } },
    });
    await fireEvent(end.children[0] as never, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 71.5, height: 44 } },
    });
    for (const id of ["app-bar-start", "app-bar-end"]) {
      const style = flat(screen.getByTestId(id, hidden).props.style);
      expect(style.minWidth).toBe(72);
      // A minimum, never a fixed width: a worded button (the session page's Complete) keeps
      // its whole word, and is measured at its own width, not squeezed to the narrower side's.
      expect(style.width).toBeUndefined();
    }
    expect(flat(screen.getByTestId("app-bar-title", hidden).props.style).flex).toBe(1);
  });

  it("Back says what it does when it does something else than go back (F48)", async () => {
    const ask = jest.fn();
    await show(<AppBar mode="stack" title="Holy Name" onBack={ask} backHint="Asks first." />);
    const back = screen.getByRole("button", { name: "Back" });
    expect(back.props.accessibilityHint).toBe("Asks first.");
    await fireEvent.press(back);
    expect(ask).toHaveBeenCalledTimes(1);
    await show(<AppBar mode="stack" title="Hail Mary" />);
    expect(
      screen.getAllByRole("button", { name: "Back" }).at(-1)!.props.accessibilityHint,
    ).toBeUndefined();
  });

  it("a modal has Close on the left and nothing else; Close closes it", async () => {
    const onClose = jest.fn();
    await show(<AppBar mode="modal" title="Log in" onClose={onClose} />);
    expect(order()).toEqual(["Close"]);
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
