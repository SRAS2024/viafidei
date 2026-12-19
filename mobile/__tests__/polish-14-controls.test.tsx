import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { Dimensions, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ChipGroup } from "@/components";
import { JumpChips } from "@/components/anchors";
import { NotificationsPanel } from "@/explore/NotificationsPanel";
import { LinkAction } from "@/explore/HomeParts";
import { SUPPORTED_LOCALES, translate, type Locale } from "@/i18n";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { useInbox } from "@/inbox/store";
import { FilterControl } from "@/screens/SectionParts";
import { M3NavigationBar } from "@/shell/NavigationBar";
import { NAV_LABEL_MAX_SCALE } from "@/shell/NavItem";
import { TABS } from "@/shell/tabs";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { type } from "@/theme/tokens";

/**
 * 1.4 (design section 5, item 7): words inside buttons, chips and tab labels at the largest
 * text sizes: they wrap between words, and none is shrunk, cut or run into its neighbour.
 */

jest.mock("expo-router", () => ({
  usePathname: () => "/",
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: () => undefined,
}));

// Nothing moves here: the pills and the panel are simply where they end up.
jest.mock("@/a11y", () => ({
  ...jest.requireActual("@/a11y"),
  useReduceMotion: () => true,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 402, height: 874 },
  insets: { top: 62, left: 0, right: 0, bottom: 34 },
};
const window0 = Dimensions.get("window");
const screen0 = Dimensions.get("screen");
const textSize = (fontScale: number, width = 402) => {
  const window = { width, height: 874, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
};
const read = (locale: Locale) => useSettings.getState().setLocale(locale);
const flat = (el: { props: { style?: unknown } }) => {
  const style = el.props.style;
  return StyleSheet.flatten(
    (typeof style === "function"
      ? (style as (s: object) => object)({ pressed: false })
      : style) as object,
  ) as Record<string, unknown>;
};
const laidOut = (...lines: [string, number][]) => ({
  nativeEvent: { lines: lines.map(([text, width]) => ({ text, width })) },
});

afterEach(async () => {
  await cleanup();
  read("en");
  Dimensions.set({ window: window0, screen: screen0 });
});

describe("Android's navigation bar", () => {
  const props = (locale: Locale) =>
    ({
      state: {
        index: 0,
        routes: TABS.map((tab) => ({ key: tab.name, name: tab.name })),
      },
      descriptors: Object.fromEntries(
        TABS.map((tab) => [tab.name, { options: { title: translate(locale, tab.title) } }]),
      ),
      emitter: { emit: () => ({ defaultPrevented: false }) },
      navigateToTab: jest.fn(),
      insets: { top: 0, right: 0, bottom: 24, left: 0 },
    }) as unknown as ComponentProps<typeof M3NavigationBar>;

  it("a long label takes a second line instead of shrinking, in every language", async () => {
    textSize(2, 360);
    for (const locale of SUPPORTED_LOCALES) {
      read(locale);
      const r = await render(<M3NavigationBar {...props(locale)} />);
      for (const tab of TABS) {
        const label = screen.getByText(translate(locale, tab.title));
        expect(label.props.numberOfLines).toBeUndefined();
        expect(label.props.adjustsFontSizeToFit).toBeUndefined();
        expect(label.props.maxFontSizeMultiplier).toBe(NAV_LABEL_MAX_SCALE);
      }
      await r.unmount();
    }
  });

  it("the pills stay in one row whatever the labels take, and the bar is as tall as they need", async () => {
    await render(<M3NavigationBar {...props("en")} />);
    const bar = screen.getByTestId("nav-bar");
    expect(flat(bar).height).toBeUndefined();
    for (const tab of within(bar).getAllByRole("tab")) {
      expect(flat(tab)).toMatchObject({ justifyContent: "flex-start", paddingTop: 12, flex: 1 });
      expect(flat(tab).height).toBeUndefined();
    }
  });

  it("one word wider than its tab is drawn just small enough, whole (German, 360 dp)", async () => {
    textSize(2, 360);
    read("de");
    await render(<M3NavigationBar {...props("de")} />);
    const label = screen.getByText("Gespeichert");
    await fireEvent(label, "textLayout", laidOut(["Gespeicher", 87], ["t", 6]));
    const size = flat(screen.getByText("Gespeichert")).fontSize as number;
    expect(size).toBeLessThan(type.label.size);
    expect(size).toBeGreaterThan(type.label.size * 0.85);
    // Its neighbours keep theirs.
    expect(flat(screen.getByText("Entdecken")).fontSize).toBe(type.label.size);
  });
});

describe("chips and the filter at large text", () => {
  it("a long choice wraps beside the filter's arrow, off the edges", async () => {
    const filters = ["Apariciones de Nuestra Señora", "Novenas", "Letanías", "Rosario"].map(
      (label, i) => ({ key: `k${i}`, label }),
    );
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <FilterControl
          label="Filtrar por tema:"
          filters={filters}
          value="k0"
          allowAll
          onChange={() => undefined}
        />
      </SafeAreaProvider>,
    );
    expect(flat(screen.getByText("Apariciones de Nuestra Señora"))).toMatchObject({
      flexShrink: 1,
      textAlign: "center",
    });
    expect(flat(screen.getByTestId("filter-trigger"))).toMatchObject({
      flexShrink: 1,
      paddingVertical: 6,
    });
  });

  it("chips and the page's jump chips wrap their words centred, off the edges", async () => {
    await render(
      <>
        <ChipGroup
          label="Filter"
          options={[{ key: "a", label: "Marian prayers" }]}
          value={null}
          onChange={() => undefined}
        />
        <JumpChips
          links={[
            { id: "one", title: "Prayers and devotions" },
            { id: "two", title: "Saints" },
          ]}
        />
      </>,
    );
    expect(flat(screen.getByText("Marian prayers"))).toMatchObject({ textAlign: "center" });
    expect(flat(screen.getByText("Prayers and devotions"))).toMatchObject({ textAlign: "center" });
    expect(flat(screen.getByTestId("jump-one"))).toMatchObject({ paddingVertical: 6 });
  });

  it("a closing arrow never stands alone on the next line", async () => {
    await render(<LinkAction label="Open the liturgical calendar" onPress={() => undefined} />);
    expect(screen.getByText(/→/u).props.children).toBe("Open the liturgical calendar\u00a0→");
    expect(screen.getByRole("link", { name: "Open the liturgical calendar" })).toBeTruthy();
  });
});

describe("the bell's panel", () => {
  it("where the largest text breaks the heading beside Close, Close goes under it", async () => {
    textSize(3.571);
    read("de");
    await render(
      <NotificationsPanel open top={100} onClose={() => undefined} onOpenEntry={() => undefined} />,
    );
    const heading = () => screen.getByRole("header", { name: "Mitteilungen" });
    const row = () => screen.getByText("Mitteilungen").parent!.parent!;
    expect(flat(heading())).toMatchObject({ flex: 1 });
    await fireEvent(
      screen.getByText("Mitteilungen"),
      "textLayout",
      laidOut(["Mitteilu", 240], ["ngen", 130]),
    );
    expect(flat(heading())).toMatchObject({ alignSelf: "stretch" });
    expect(flat(row())).toMatchObject({ flexDirection: "column", alignItems: "flex-end" });
    expect(screen.getByRole("button", { name: "Schließen" })).toBeTruthy();
    // A smaller text size puts them side by side again.
    await act(async () => textSize(1));
    expect(flat(heading())).toMatchObject({ flex: 1 });
  });
});

describe("the bell's panel with a week of many prayers", () => {
  it("lists them all, and draws those near the window", async () => {
    textSize(1);
    read("en");
    const entries = Array.from({ length: 350 }, (_, i) => ({
      id: `e${i}`,
      kind: "general" as const,
      title: `Notice ${i}`,
      url: "/my-content",
      firedAt: new Date(Date.now() - i * 60_000).toISOString(),
    }));
    useInbox.setState({ entries });
    await render(
      <NotificationsPanel open top={100} onClose={() => undefined} onOpenEntry={() => undefined} />,
    );
    const list = screen.getByTestId("notifications-list");
    expect(within(list).getByTestId("inbox-e0")).toBeTruthy();
    const drawn = within(list).getAllByTestId(/^inbox-e/).length;
    expect(drawn).toBeGreaterThanOrEqual(30);
    expect(drawn).toBeLessThan(150);
    expect(list.props.data).toHaveLength(350);
    useInbox.setState({ entries: [] });
  });
});

describe("the session button in the bar", () => {
  it("grows as the bar's other words do, and a long press shows it large (iPhone)", async () => {
    textSize(3.571);
    read("vi");
    // Its reminder is in Saved (1.5 round 4: one removed offers no Complete).
    useReminders.setState({
      items: [
        { id: "r1", kind: "rosary", enabled: true, hour: 7, minute: 0, repeat: { kind: "daily" } },
      ],
    });
    await render(<SessionCompleteButton reminderId="r1" />);
    const button = screen.getByTestId("session-complete");
    const label = within(button).getByText(translate("vi", "myContent.complete"));
    expect(label.props.maxFontSizeMultiplier).toBe(1.5);
    expect(button.props.accessibilityShowsLargeContentViewer).toBe(true);
    expect(button.props.accessibilityLargeContentTitle).toBe(translate("vi", "myContent.complete"));
  });
});
