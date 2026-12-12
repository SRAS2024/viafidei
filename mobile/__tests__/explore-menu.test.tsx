/**
 * Explore's bookshelf menu (1.2 E3/E4, 1.3 M1; 1.3.1 M2 two levels, Q1 search at the top
 * right) and the lockup (E5), with the real Explore stack, the menu's two pages and the real
 * app bar under expo-router. Assertions are on the accessibility tree and the stack itself.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { renderHook } from "@testing-library/react-native";
import {
  AccessibilityInfo,
  BackHandler,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Screen } from "@/components";
import { exploreStackOf } from "@/explore/navigation";
import type { SectionKey } from "@/api/types";
import { stackAnimation, useStackOptions } from "@/shell/stack";
import { useLists } from "@/store/lists";
import ExploreLayout, * as exploreLayout from "../app/(tabs)/(explore)/_layout";
import ExploreMenu from "../app/(tabs)/(explore)/menu";
import MenuTypePage from "../app/(tabs)/(explore)/menu/[group]";

import { stands } from "./support/reader";

const StackLayout = () => <Stack screenOptions={{ headerShown: false }} />;

/** Explore's main page and the pages a menu opens, with Explore's header (stand-ins). */
function Main() {
  return <Screen header="explore" home title="Explore" testID="main" />;
}
function Section() {
  const { section } = useLocalSearchParams<{ section: SectionKey }>();
  return (
    <Screen header="explore" searchSection={section} title={`Section ${section}`} testID="page" />
  );
}
function Calendar() {
  return <Screen header="explore" searchSection="liturgy" title="Calendar" testID="page" />;
}
function Parishes() {
  return <Screen header="explore" searchSection="parishes" title="Parishes" testID="page" />;
}
function Prayer() {
  return <Screen header="explore" searchSection="prayers" title="Hail Mary" testID="page" />;
}
/** Search, as far as these tests need it: what it was asked. */
function Search() {
  const params = useLocalSearchParams<{ section?: string; q?: string; filter?: string }>();
  return (
    <View>
      <Text accessibilityRole="header">Search</Text>
      <Text testID="search-asked">{JSON.stringify(params)}</Text>
    </View>
  );
}

const FILES = {
  _layout: StackLayout,
  "(tabs)/_layout": () => (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(explore)" />
      <Tabs.Screen name="(content)" />
    </Tabs>
  ),
  "(tabs)/(explore)/_layout": {
    default: ExploreLayout,
    unstable_settings: exploreLayout.unstable_settings,
  },
  "(tabs)/(explore)/index": Main,
  "(tabs)/(explore)/menu": ExploreMenu,
  "(tabs)/(explore)/menu/[group]": MenuTypePage,
  "(tabs)/(content)/_layout": { default: StackLayout, unstable_settings: { anchor: "my-content" } },
  "(tabs)/(content)/my-content": () => <Screen header="tab" title="My Content" />,
  "(tabs)/(explore,content)/explore/[section]": Section,
  "(tabs)/(explore,content)/calendar": Calendar,
  "(tabs)/(explore,content)/parishes/index": Parishes,
  "(tabs)/(explore,content)/prayers/[slug]": Prayer,
  "(tabs)/(explore,content)/search": Search,
};

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
/** The route names of the Explore stack. */
function exploreStack(state: NavState | undefined): string[] {
  return exploreStackOf(state)?.routes.map((r) => r.name) ?? [];
}
const stackOf = (r: { getRouterState: () => unknown }) =>
  exploreStack(r.getRouterState() as NavState);

/** The menu's first level (M2.1): exactly these, in this order. */
const TYPES = ["Prayers", "Saints", "Sacraments", "Guides", "Liturgy", "History"];
/** Each content type's page (M2.2): the type's own section first, then its sub-sections. */
const SECTIONS: Record<string, string[]> = {
  prayers: ["Prayers", "Litanies", "Devotions", "Novenas"],
  saints: ["Saints", "Our Lady", "Doctors of the Church", "Popes"],
  sacraments: ["Sacraments", "Parishes", "Spiritual Life"],
  liturgy: ["Liturgy", "Liturgical Calendar", "Rites"],
  history: ["History", "Church Documents"],
};

const flat = (s: unknown) => StyleSheet.flatten(s as never) ?? {};
/** The header's drawings are hidden from the screen reader (the button carries the words). */
const hidden = { includeHiddenElements: true } as const;
/** A row's own style (Focusable's style is a function of the press). */
const rowStyle = (row: { props: { style?: unknown } }) =>
  flat(
    typeof row.props.style === "function"
      ? (row.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
      : row.props.style,
  );

type HostNode = { type?: unknown; props: Record<string, unknown>; children?: unknown[] };
/** The first scroller inside a page (the page's column is its content's style). */
function scrollerIn(page: unknown): HostNode {
  const find = (n: HostNode): HostNode | null => {
    if (n.type === "RCTScrollView") return n;
    for (const child of n.children ?? []) {
      const hit = typeof child === "object" && child ? find(child as HostNode) : null;
      if (hit) return hit;
    }
    return null;
  };
  const hit = find(page as HostNode);
  if (!hit) throw new Error("no scroller");
  return hit;
}

/** The controls of the bar on screen, in the order the screen reader meets them. */
const barOrder = () =>
  within(screen.getByTestId("app-bar"))
    .getAllByRole(/^(button|link)$/)
    .map((e) => e.props.accessibilityLabel as string);
/** The rows of the menu page on screen, as spoken. */
const rowNames = () => screen.getAllByRole("link").map((e) => e.props.accessibilityLabel);

/** Where the screen reader is moved (by test id), recorded. */
let moved: string[] = [];
/** Android's Back: the handlers registered last answer first, as BackHandler does. */
let backHandlers: (() => boolean | null | undefined)[] = [];
async function pressAndroidBack() {
  await act(async () => {
    for (let i = backHandlers.length - 1; i >= 0; i--) if (backHandlers[i]!()) return;
  });
}

// Whole journeys through the stack: more than the default 5 s on a busy machine.
jest.setTimeout(30_000);

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  moved = [];
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) moved.push(id);
  });
  backHandlers = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    const h = handler as () => boolean | null | undefined;
    backHandlers.push(h);
    return {
      remove: () => {
        backHandlers = backHandlers.filter((x) => x !== h);
      },
    };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  useLists.setState({ lists: {} });
});

async function openMenu() {
  await fireEvent.press(await screen.findByRole("button", { name: "Open menu" }));
  return screen.findByTestId("explore-menu");
}
/** Opens a content type's page from the menu's first page. */
async function openType(r: { getPathname: () => string }, name: string, key: string) {
  await fireEvent.press(await screen.findByRole("link", { name }));
  await waitFor(() => expect(r.getPathname()).toBe(`/menu/${key}`));
  return screen.findByTestId(`menu-type-${key}`);
}
/** Lets the screen's focus move happen (450 ms after it appears; renderRouter's clock is fake). */
const settle = () => act(async () => jest.advanceTimersByTime(520));

describe("the menu's first page (M2.1)", () => {
  it("the ≡ opens it: Close menu at the top left, then exactly the six content types, in order", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    expect(r.getPathname()).toBe("/menu");
    expect(barOrder()).toEqual(["Close menu", "Via Fidei, Home"]);
    expect(rowNames()).toEqual(TYPES);
    // No Home (the X and the lockup go home), no Profile or Settings (the Profile tab has them).
    for (const name of ["Home", "Profile", "Settings", "Litanies", "Parishes"]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
    // Opened from the main page: no type is where the reader is.
    for (const key of ["prayers", "saints", "sacraments", "guides", "liturgy", "history"]) {
      expect(screen.getByTestId(`menu-${key}`)).not.toBeSelected();
      expect(screen.queryByTestId(`menu-${key}-mark`)).toBeNull();
    }
  });

  it("a type that opens a page of sections says so; Guides, which opens its list, needs no hint", async () => {
    await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    for (const key of ["prayers", "saints", "sacraments", "liturgy", "history"]) {
      expect(screen.getByTestId(`menu-${key}`).props.accessibilityHint).toBe("Shows its sections.");
    }
    expect(screen.getByTestId("menu-guides").props.accessibilityHint).toBeUndefined();
    // The first page's rows are the types themselves: nothing said after the word.
    for (const row of screen.getAllByRole("link")) {
      expect(row.props.accessibilityValue?.text).toBeUndefined();
    }
  });

  it("no heading is drawn, every word is centred between symmetric insets (M1 kept)", async () => {
    await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    expect(screen.queryByText("Contents")).toBeNull();
    expect(screen.queryByRole("header")).toBeNull();
    for (const key of ["prayers", "guides", "history"]) {
      const row = screen.getByTestId(`menu-${key}`);
      const style = rowStyle(row);
      expect(style.alignItems).toBe("center");
      expect(style.paddingLeft ?? style.paddingHorizontal).toBe(
        style.paddingRight ?? style.paddingHorizontal,
      );
      const word = within(row).getByText(row.props.accessibilityLabel);
      expect(flat(word.props.style).textAlign).toBe("center");
      // Large text wraps a long word onto another line instead of cutting it.
      expect(word.props.numberOfLines).toBeUndefined();
    }
  });

  it.each([
    ["/explore/litanies", "prayers"],
    ["/prayers/hail-mary", "prayers"],
    ["/explore/popes", "saints"],
    ["/parishes", "sacraments"],
    ["/explore/guides", "guides"],
    ["/calendar", "liturgy"],
    ["/explore/church-documents", "history"],
  ])(
    "opened from %s, %s carries the mark, is spoken as selected, and the screen reader lands on it",
    async (url, type) => {
      const r = await renderRouter(FILES as never, { initialUrl: "/" });
      await act(async () => router.push(url));
      await waitFor(() => expect(r.getPathname()).toBe(url));
      await openMenu();
      expect(screen.getByTestId(`menu-${type}`)).toBeSelected();
      expect(screen.getByTestId(`menu-${type}-mark`)).toBeTruthy();
      expect(screen.getAllByTestId(/^menu-[a-z]+-mark$/)).toHaveLength(1);
      moved = [];
      await settle();
      expect(moved.at(-1)).toBe(`menu-${type}`);
    },
  );

  it("opened from the main page, the screen reader lands on the first type", async () => {
    await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    moved = [];
    await settle();
    expect(moved.at(-1)).toBe("menu-prayers");
  });

  it("the X closes it; so does the screen reader's escape, and Android's Back", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await fireEvent.press(screen.getByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    await openMenu();
    const escape = screen.getByTestId("explore-menu").props.onAccessibilityEscape as () => void;
    await act(async () => escape());
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    await openMenu();
    await pressAndroidBack();
    await waitFor(() => expect(r.getPathname()).toBe("/"));
  });
});

describe("a content type's page (M2.2)", () => {
  it("slides in over the first page: the X has turned into the back arrow, the search icon at the top right", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Prayers", "prayers");
    expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]"]);
    // Back (drawn as the X turning into the arrow), the lockup, the magnifier; no ≡ on the menu's own page.
    expect(barOrder()).toEqual(["Back", "Via Fidei, Home", "Search prayers"]);
    expect(
      within(screen.getByTestId("header-back")).getByTestId("morph-from-close", hidden),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close menu" })).toBeNull();
    // The magnifier alone until it is pressed (Q1).
    expect(stands(screen.getByTestId("header-search"))).toEqual({
      expanded: false,
    });
    expect(screen.queryByTestId("header-search-input")).toBeNull();
    // Back goes to the first page.
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    expect(stackOf(r)).toEqual(["index", "menu"]);
  });

  it("each type's page lists its sections in order, centred as the first page's rows", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    const names: Record<string, string> = {
      prayers: "Prayers",
      saints: "Saints",
      sacraments: "Sacraments",
      liturgy: "Liturgy",
      history: "History",
    };
    for (const [key, sections] of Object.entries(SECTIONS)) {
      const page = await openType(r, names[key]!, key);
      expect(
        within(page)
          .getAllByRole("link")
          .map((e) => e.props.accessibilityLabel),
      ).toEqual(sections);
      // The page is named by its type: its first row says the type's word, every other row
      // is spoken as under it ("Litanies, under Prayers"), wherever the reader lands.
      expect(
        within(page)
          .getAllByRole("link")
          .map((e) => e.props.accessibilityValue?.text),
      ).toEqual(sections.map((_, i) => (i === 0 ? undefined : `Under ${names[key]}`)));
      // No heading drawn; no row marked when the menu was opened from the main page.
      expect(within(page).queryByRole("header")).toBeNull();
      for (const row of within(page).getAllByRole("link")) {
        expect(row).not.toBeSelected();
        expect(rowStyle(row).alignItems).toBe("center");
        const word = within(row).getByText(row.props.accessibilityLabel);
        expect(flat(word.props.style).textAlign).toBe("center");
        expect(word.props.numberOfLines).toBeUndefined();
      }
      await fireEvent.press(screen.getByRole("button", { name: "Back" }));
      await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    }
  });

  it("the section the menu was opened from is selected, marked, and where the screen reader lands; elsewhere the first row", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await act(async () => router.push("/explore/litanies"));
    await openMenu();
    await openType(r, "Prayers", "prayers");
    expect(screen.getByTestId("menu-section-litanies")).toBeSelected();
    // Where the reader lands, it hears the section, whose page it is, and that it is selected.
    expect(screen.getByTestId("menu-section-litanies").props.accessibilityLabel).toBe("Litanies");
    expect(screen.getByTestId("menu-section-litanies").props.accessibilityValue?.text).toBe(
      "Under Prayers",
    );
    expect(screen.getByTestId("menu-section-litanies-mark")).toBeTruthy();
    expect(screen.getByTestId("menu-section-prayers")).not.toBeSelected();
    expect(screen.queryByTestId("menu-section-prayers-mark")).toBeNull();
    moved = [];
    await settle();
    expect(moved.at(-1)).toBe("menu-section-litanies");
    // Another type's page: the reader did not come from it, so its first row.
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    await openType(r, "Saints", "saints");
    expect(within(screen.getByTestId("menu-type-saints")).queryAllByTestId(/-mark$/)).toEqual([]);
    moved = [];
    await settle();
    expect(moved.at(-1)).toBe("menu-section-saints");
  });

  it("opened from the main page, the screen reader lands on the first section", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Liturgy", "liturgy");
    moved = [];
    await settle();
    expect(moved.at(-1)).toBe("menu-section-liturgy");
  });

  it.each([
    ["/calendar", "Liturgy", "liturgy", "calendar"],
    ["/parishes", "Sacraments", "sacraments", "parishes"],
    ["/prayers/hail-mary", "Prayers", "prayers", "prayers"],
    ["/explore/our-lady", "Saints", "saints", "our-lady"],
    ["/explore/church-documents", "History", "history", "church-documents"],
  ])("opened from %s, %s's page marks its section", async (url, name, key, section) => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await act(async () => router.push(url));
    await waitFor(() => expect(r.getPathname()).toBe(url));
    await openMenu();
    await openType(r, name, key);
    expect(screen.getByTestId(`menu-section-${section}`)).toBeSelected();
    expect(screen.getAllByTestId(/^menu-section-[a-z-]+-mark$/)).toHaveLength(1);
  });

  it("its search (Q1): the icon opens the full field across the bar, and searches the type's own section", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    // A filter chosen on the Prayers list earlier is not carried: this page shows no list.
    useLists.getState().set("prayers", { filter: "marian" });
    await openMenu();
    await openType(r, "Prayers", "prayers");
    const toggle = screen.getByRole("button", { name: "Search prayers" });
    expect(toggle.props.accessibilityHint).toBe("Opens the search field.");
    await fireEvent.press(toggle);
    const field = screen.getByTestId("header-search-input");
    expect(field.props.accessibilityLabel).toBe("Search prayers");
    // The field takes the bar: the lockup gives way, nothing stands to its right but Close.
    expect(screen.queryByText("VIA FIDEI")).toBeNull();
    expect(barOrder()).toEqual(["Back", "Close search"]);
    await fireEvent.changeText(field, "rosary");
    await fireEvent(field, "submitEditing");
    await waitFor(() => expect(r.getPathname()).toBe("/search"));
    expect(r.getSearchParams()).toEqual({ section: "prayers", q: "rosary" });
  });

  it("each type's search looks in its own section", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    const cases: [string, string, string][] = [
      ["Saints", "saints", "Search saints"],
      ["Sacraments", "sacraments", "Search Sacraments"],
      ["Liturgy", "liturgy", "Search the liturgy"],
      ["History", "history", "Search History"],
    ];
    for (const [name, key, label] of cases) {
      await openType(r, name, key);
      await fireEvent.press(screen.getByRole("button", { name: label }));
      const field = screen.getByTestId("header-search-input");
      await fireEvent.changeText(field, "peter");
      await fireEvent(field, "submitEditing");
      await waitFor(() => expect(r.getPathname()).toBe("/search"));
      expect(r.getSearchParams()).toEqual({ section: key, q: "peter" });
      expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "search"]);
      await act(async () => router.back());
      await waitFor(() => expect(r.getPathname()).toBe(`/menu/${key}`));
      await fireEvent.press(screen.getByRole("button", { name: "Back" }));
      await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    }
  });

  it("Android's Back puts the open field away first, then steps back to the first page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "History", "history");
    await fireEvent.press(screen.getByTestId("header-search"));
    expect(screen.getByTestId("header-search-input")).toBeTruthy();
    await pressAndroidBack();
    expect(screen.queryByTestId("header-search-input")).toBeNull();
    expect(r.getPathname()).toBe("/menu/history");
    await pressAndroidBack();
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
  });

  it("the screen reader's escape goes back to the first page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    const page = await openType(r, "Saints", "saints");
    await act(async () => (page.props.onAccessibilityEscape as () => void)());
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
  });
});

describe("choosing a page (M2.3, M2.4)", () => {
  it("Guides opens the Guides list at once, its X turned into the back arrow, back to the first page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await fireEvent.press(screen.getByRole("link", { name: "Guides" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/guides"));
    expect(stackOf(r)).toEqual(["index", "menu", "explore/[section]"]);
    expect(
      within(screen.getByTestId("header-back")).getByTestId("morph-from-close", hidden),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
  });

  it("a section slides in over the type's page, its back arrow an arrow from the start; Back steps one level at a time", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Prayers", "prayers");
    await fireEvent.press(screen.getByRole("link", { name: "Litanies" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/litanies"));
    expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "explore/[section]"]);
    // The type's page already showed the arrow: no X turning into it here.
    expect(
      within(screen.getByTestId("header-back")).getByTestId("morph-from-arrow", hidden),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu/prayers"));
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    await fireEvent.press(screen.getByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(stackOf(r)).toEqual(["index"]);
  });

  it("Android's Back steps back one level at a time too", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Liturgy", "liturgy");
    await fireEvent.press(screen.getByRole("link", { name: "Liturgical Calendar" }));
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    for (const path of ["/menu/liturgy", "/menu", "/"]) {
      await pressAndroidBack();
      await waitFor(() => expect(r.getPathname()).toBe(path));
    }
  });

  it("every section on every type's page opens its own page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    const pages: Record<string, [string, string][]> = {
      Prayers: [
        ["prayers", "/explore/prayers"],
        ["litanies", "/explore/litanies"],
        ["devotions", "/explore/devotions"],
        ["novenas", "/explore/novenas"],
      ],
      Saints: [
        ["saints", "/explore/saints"],
        ["our-lady", "/explore/our-lady"],
        ["doctors", "/explore/doctors"],
        ["popes", "/explore/popes"],
      ],
      Sacraments: [
        ["sacraments", "/explore/sacraments"],
        ["parishes", "/parishes"],
        ["spiritual-life", "/explore/spiritual-life"],
      ],
      Liturgy: [
        ["liturgy", "/explore/liturgy"],
        ["calendar", "/calendar"],
        ["rites", "/explore/rites"],
      ],
      History: [
        ["history", "/explore/history"],
        ["church-documents", "/explore/church-documents"],
      ],
    };
    for (const [name, sections] of Object.entries(pages)) {
      for (const [key, href] of sections) {
        await openMenu();
        await openType(r, name, name.toLowerCase());
        await fireEvent.press(screen.getByTestId(`menu-section-${key}`));
        await waitFor(() => expect(r.getPathname()).toBe(href));
        // However many times the menu was used, the stack keeps its shape (M2.5).
        const chosen =
          href === "/parishes"
            ? "parishes/index"
            : href === "/calendar"
              ? "calendar"
              : "explore/[section]";
        expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", chosen]);
      }
    }
  });
});

describe("the stack stays bounded (M2.5)", () => {
  it("opening ≡ again from a deeper page and choosing prunes back to [main page, menu, type's page, chosen page]", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Prayers", "prayers");
    await fireEvent.press(screen.getByRole("link", { name: "Litanies" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/litanies"));
    // A page the section opens, then the ≡ from there.
    await act(async () => router.push("/prayers/hail-mary"));
    await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
    expect(stackOf(r)).toEqual([
      "index",
      "menu",
      "menu/[group]",
      "explore/[section]",
      "prayers/[slug]",
    ]);
    await openMenu();
    expect(screen.getByTestId("menu-prayers")).toBeSelected();
    await openType(r, "Saints", "saints");
    await fireEvent.press(screen.getByRole("link", { name: "Popes" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/popes"));
    expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "explore/[section]"]);
    // Guides from the first page: [main page, menu, Guides].
    await openMenu();
    await fireEvent.press(screen.getByRole("link", { name: "Guides" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/guides"));
    expect(stackOf(r)).toEqual(["index", "menu", "explore/[section]"]);
    // And back to a type's section.
    await openMenu();
    await openType(r, "Liturgy", "liturgy");
    await fireEvent.press(screen.getByRole("link", { name: "Liturgical Calendar" }));
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "calendar"]);
  });

  it("a search from a type's page is a choice too: reopened from a deeper page, it lands as [main page, menu, type's page, Search], however often", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Prayers", "prayers");
    await fireEvent.press(screen.getByRole("link", { name: "Litanies" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/litanies"));
    // A page the section opens; each round reopens the ≡ from a page like it.
    await act(async () => router.push("/prayers/hail-mary"));
    await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
    for (let round = 1; round <= 3; round++) {
      await openMenu();
      await openType(r, "Saints", "saints");
      await fireEvent.press(screen.getByRole("button", { name: "Search saints" }));
      const field = screen.getByTestId("header-search-input");
      await fireEvent.changeText(field, "peter");
      await fireEvent(field, "submitEditing");
      await waitFor(() => expect(r.getPathname()).toBe("/search"));
      expect(r.getSearchParams()).toEqual({ section: "saints", q: "peter" });
      // What the earlier visits left under the menu is gone, as after any choice.
      expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "search"]);
      // A result opens its page (what the chosen page opens stays on top of it).
      await act(async () => router.push("/prayers/hail-mary"));
      await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
      expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "search", "prayers/[slug]"]);
    }
    // Back steps one level at a time: the results, the type's page, the menu; the X, home.
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/search"));
    await pressAndroidBack();
    await waitFor(() => expect(r.getPathname()).toBe("/menu/saints"));
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    await fireEvent.press(screen.getByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(stackOf(r)).toEqual(["index"]);
  });

  it("looking through the menu and closing it takes nothing away: the X returns to the page it was opened from", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Liturgy", "liturgy");
    await fireEvent.press(screen.getByRole("link", { name: "Liturgical Calendar" }));
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    await openMenu();
    await openType(r, "History", "history");
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/menu"));
    await fireEvent.press(screen.getByRole("button", { name: "Close menu" }));
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    expect(stackOf(r)).toEqual(["index", "menu", "menu/[group]", "calendar"]);
  });
});

describe("search at the top right of the pages the menu opens (Q1)", () => {
  it("section pages and item pages show the magnifier, not a full bar, and it still opens the field", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    for (const [url, label] of [
      ["/explore/litanies", "Search litanies"],
      ["/explore/church-documents", "Search Church documents"],
      ["/calendar", "Search the liturgy"],
      ["/parishes", "Search by name, city or postal code"],
      ["/prayers/hail-mary", "Search prayers"],
    ] as const) {
      await act(async () => router.push(url));
      await waitFor(() => expect(r.getPathname()).toBe(url));
      expect(barOrder()).toEqual(["Back", "Via Fidei, Home", label, "Open menu"]);
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      await fireEvent.press(screen.getByTestId("header-search"));
      expect(screen.getByTestId("header-search-input").props.accessibilityLabel).toBe(label);
      await fireEvent.press(screen.getByRole("button", { name: "Close search" }));
      expect(screen.getByTestId("header-search")).toBeTruthy();
    }
  });
});

describe("the lockup (E5)", () => {
  it("on the menu's pages and anywhere in Explore, it goes back to the main page", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Saints", "saints");
    await fireEvent.press(screen.getByRole("button", { name: "Via Fidei, Home" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(stackOf(r)).toEqual(["index"]);

    await openMenu();
    await openType(r, "Saints", "saints");
    await fireEvent.press(screen.getByRole("link", { name: "Saints" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/saints"));
    await fireEvent.press(screen.getByRole("button", { name: "Via Fidei, Home" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(stackOf(r)).toEqual(["index"]);
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeTruthy();
  });

  it("from another tab, the lockup opens Explore's main page (its stack back at the start)", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/" });
    await openMenu();
    await openType(r, "Saints", "saints");
    await fireEvent.press(screen.getByRole("link", { name: "Popes" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/popes"));
    await act(async () => {
      // The My Content tab, as its tab bar would.
      const { router } = jest.requireActual("expo-router") as typeof import("expo-router");
      router.navigate("/my-content");
    });
    await waitFor(() => expect(r.getPathname()).toBe("/my-content"));
    await fireEvent.press(await screen.findByRole("button", { name: "Via Fidei, Home" }));
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(stackOf(r)).toEqual(["index"]);
  });
});

describe("how the menu's pages arrive (M2.2) and fit (M2.6)", () => {
  it("in Explore's stack, they slide in from the right as every page does (Reduce Motion: a cross-fade); the edge swipe goes back", async () => {
    expect(stackAnimation(false)).toBe("slide_from_right");
    expect(stackAnimation(true)).toBe("fade");
    // (renderRouter's fake clock is not needed here.)
    jest.useRealTimers();
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const hook = await renderHook(() => useStackOptions());
    expect(hook.result.current).toMatchObject({
      animation: "slide_from_right",
      gestureEnabled: true,
      headerShown: false,
    });
    // The layout gives no page options of its own: the menu's two pages take the stack's.
    expect(ExploreLayout.toString()).not.toMatch(/Stack\.Screen/);
  });

  it.each([
    ["an iPad", "ios", 1032, 3.12],
    ["an Android tablet", "android", 1280, 2],
  ] as const)(
    "%s at the largest text: the rows stay centred in the page's centred column",
    async (_name, os, width, fontScale) => {
      const was = Platform.OS;
      const before = Dimensions.get("window");
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      const window = { width, height: 1366, scale: 2, fontScale };
      Dimensions.set({ window, screen: window });
      /** The page fills the window: its column and its rows. */
      const expectCentred = async (id: string) => {
        const page = screen.getByTestId(id);
        await act(async () => {
          page.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 1366 } } });
        });
        // The website's 736 pt column, centred in the window (columnFrame).
        const column = flat(scrollerIn(page).props.contentContainerStyle);
        expect(column.width).toBe(736);
        expect(column.marginLeft).toBe((width - 736) / 2);
        for (const row of within(page).getAllByRole("link")) {
          expect(rowStyle(row).alignItems).toBe("center");
          expect(rowStyle(row).height).toBeUndefined();
          // On Android the row's value is in its name: "Litanies, Under Prayers".
          const word = within(row).getByText(row.props.accessibilityLabel.split(", Under ")[0]);
          expect(flat(word.props.style).textAlign).toBe("center");
          expect(word.props.numberOfLines).toBeUndefined();
        }
      };
      try {
        const r = await renderRouter(FILES as never, { initialUrl: "/" });
        await openMenu();
        await expectCentred("explore-menu");
        await openType(r, "Prayers", "prayers");
        await expectCentred("menu-type-prayers");
      } finally {
        Object.defineProperty(Platform, "OS", { value: was, configurable: true });
        Dimensions.set({ window: before, screen: before });
      }
    },
  );
});
