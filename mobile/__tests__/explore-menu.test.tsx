/**
 * 1.2: Explore's bookshelf menu (E3/E4) and the lockup (E5), with the real Explore stack and
 * menu page under expo-router. Assertions are on the accessibility tree and the stack itself.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { AccessibilityInfo, StyleSheet } from "react-native";

import { Screen } from "@/components";
import { exploreStackOf } from "@/explore/navigation";
import type { SectionKey } from "@/api/types";
import ExploreLayout, * as exploreLayout from "../app/(tabs)/(explore)/_layout";
import ExploreMenu from "../app/(tabs)/(explore)/menu";

const StackLayout = () => <Stack screenOptions={{ headerShown: false }} />;

/** Explore's main page and a section page, with Explore's header (stand-ins for E1 and C). */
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
  return <Screen header="explore" title="Calendar" testID="page" />;
}
function Prayer() {
  return <Screen header="explore" searchSection="prayers" title="Hail Mary" testID="page" />;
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
  "(tabs)/(content)/_layout": { default: StackLayout, unstable_settings: { anchor: "my-content" } },
  "(tabs)/(content)/my-content": () => <Screen header="tab" title="My Content" />,
  "(tabs)/(explore,content)/explore/[section]": Section,
  "(tabs)/(explore,content)/calendar": Calendar,
  "(tabs)/(explore,content)/prayers/[slug]": Prayer,
};

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
/** The route names of the Explore stack. */
function exploreStack(state: NavState | undefined): string[] {
  return exploreStackOf(state)?.routes.map((r) => r.name) ?? [];
}

const MENU = [
  "Home",
  "Prayers",
  "Litanies",
  "Devotions",
  "Novenas",
  "Saints",
  "Our Lady",
  "Doctors of the Church",
  "Popes",
  "Sacraments",
  "Parishes",
  "Spiritual Life",
  "Guides",
  "Liturgy",
  "Liturgical Calendar",
  "Rites",
  "History",
  "Church Documents",
];

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

async function openMenu() {
  await fireEvent.press(await screen.findByRole("button", { name: "Open menu" }));
  return screen.findByTestId("menu-home");
}

it("the ≡ opens the bookshelf: Close menu at the top left, every part of the website", async () => {
  const r = await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  expect(r.getPathname()).toBe("/menu");
  expect(screen.getByRole("button", { name: "Close menu" })).toBeTruthy();
  const entries = screen.getAllByRole("link").map((e) => e.props.accessibilityLabel);
  expect(entries).toEqual(MENU);
  // Opened from the main page: Home is marked as where the reader is.
  expect(screen.getByTestId("menu-home")).toBeSelected();
  expect(screen.getByTestId("menu-prayers")).not.toBeSelected();
  // No Profile or Settings (the app's own Profile tab has them).
  expect(screen.queryByRole("link", { name: "Profile" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
});

it("no 'Contents' heading is drawn, every label is centred, the current page has a mark (1.3 M1)", async () => {
  await renderRouter(FILES as never, { initialUrl: "/" });
  await act(async () => router.push("/prayers/hail-mary"));
  await openMenu();
  expect(screen.queryByText("Contents")).toBeNull();
  expect(screen.queryByRole("header", { name: "Contents" })).toBeNull();
  for (const key of ["home", "prayers", "litanies", "parishes", "church-documents"]) {
    const row = screen.getByTestId(`menu-${key}`);
    const flat = StyleSheet.flatten(
      typeof row.props.style === "function" ? row.props.style({ pressed: false }) : row.props.style,
    );
    expect(flat.alignItems).toBe("center");
    expect(flat.paddingLeft ?? flat.paddingHorizontal).toBe(
      flat.paddingRight ?? flat.paddingHorizontal,
    );
    expect(
      StyleSheet.flatten(within(row).getByText(row.props.accessibilityLabel).props.style).textAlign,
    ).toBe("center");
  }
  // The mark sits under the current page's word, and only there; it is also spoken as selected.
  expect(screen.getByTestId("menu-prayers-mark")).toBeTruthy();
  expect(screen.queryByTestId("menu-home-mark")).toBeNull();
  expect(screen.getByTestId("menu-prayers")).toBeSelected();
});

it("each sub-entry is spoken with its group: Parishes, under Sacraments (E7, not only indented)", async () => {
  await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  const spoken = (key: string) => {
    const e = screen.getByTestId(`menu-${key}`);
    return [e.props.accessibilityLabel, e.props.accessibilityValue?.text].filter(Boolean);
  };
  expect(spoken("parishes")).toEqual(["Parishes", "Under Sacraments"]);
  expect(spoken("spiritual-life")).toEqual(["Spiritual Life", "Under Sacraments"]);
  expect(spoken("litanies")).toEqual(["Litanies", "Under Prayers"]);
  expect(spoken("calendar")).toEqual(["Liturgical Calendar", "Under Liturgy"]);
  // Parents (and Guides, which has no group) are spoken alone.
  expect(spoken("sacraments")).toEqual(["Sacraments"]);
  expect(spoken("guides")).toEqual(["Guides"]);
});

it("the X closes it; so does the screen reader's escape", async () => {
  const r = await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  await fireEvent.press(screen.getByRole("button", { name: "Close menu" }));
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  await openMenu();
  const escape = screen.getByTestId("explore-menu").props.onAccessibilityEscape as () => void;
  await act(async () => escape());
  await waitFor(() => expect(r.getPathname()).toBe("/"));
});

it("a choice slides its page over the menu, with Back to the menu (E4)", async () => {
  const r = await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  await fireEvent.press(screen.getByRole("link", { name: "Prayers" }));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/prayers"));
  expect(exploreStack(r.getRouterState() as NavState)).toEqual([
    "index",
    "menu",
    "explore/[section]",
  ]);
  // The section's header: Back, the lockup, its search bar, the menu.
  expect(screen.getByRole("button", { name: "Search prayers" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Back" }));
  await waitFor(() => expect(r.getPathname()).toBe("/menu"));
});

it("the stack never grows: the menu from a section, another choice → [main, menu, page]", async () => {
  const r = await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  await fireEvent.press(screen.getByRole("link", { name: "Prayers" }));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/prayers"));
  await openMenu();
  // Opened from Prayers: Prayers is marked.
  expect(screen.getByTestId("menu-prayers")).toBeSelected();
  await fireEvent.press(screen.getByRole("link", { name: "Saints" }));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/saints"));
  expect(exploreStack(r.getRouterState() as NavState)).toEqual([
    "index",
    "menu",
    "explore/[section]",
  ]);
  await openMenu();
  await fireEvent.press(screen.getByRole("link", { name: "Liturgical Calendar" }));
  await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
  expect(exploreStack(r.getRouterState() as NavState)).toEqual(["index", "menu", "calendar"]);
});

it("opened from a prayer's page, the menu marks Prayers, as the website's does (F40)", async () => {
  await renderRouter(FILES as never, { initialUrl: "/" });
  await act(async () => router.push("/prayers/hail-mary"));
  await openMenu();
  expect(screen.getByTestId("menu-prayers")).toBeSelected();
  expect(screen.getByTestId("menu-home")).not.toBeSelected();
});

it("Home in the menu, and the lockup anywhere, go back to the main page (E5)", async () => {
  const r = await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  await fireEvent.press(screen.getByRole("link", { name: "Home" }));
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  expect(exploreStack(r.getRouterState() as NavState)).toEqual(["index"]);

  await openMenu();
  await fireEvent.press(screen.getByRole("link", { name: "Saints" }));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/saints"));
  await fireEvent.press(screen.getByRole("button", { name: "Via Fidei, Home" }));
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  expect(exploreStack(r.getRouterState() as NavState)).toEqual(["index"]);
  expect(await screen.findByRole("button", { name: "Notifications" })).toBeTruthy();
});

it("from another tab, the lockup opens Explore's main page (its stack back at the start)", async () => {
  const r = await renderRouter(FILES as never, { initialUrl: "/" });
  await openMenu();
  await fireEvent.press(screen.getByRole("link", { name: "Saints" }));
  await waitFor(() => expect(r.getPathname()).toBe("/explore/saints"));
  await act(async () => {
    // The My Content tab, as its tab bar would.
    const { router } = jest.requireActual("expo-router") as typeof import("expo-router");
    router.navigate("/my-content");
  });
  await waitFor(() => expect(r.getPathname()).toBe("/my-content"));
  await fireEvent.press(await screen.findByRole("button", { name: "Via Fidei, Home" }));
  await waitFor(() => expect(r.getPathname()).toBe("/"));
  expect(exploreStack(r.getRouterState() as NavState)).toEqual(["index"]);
});
