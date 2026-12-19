/**
 * r4 sac (Pixel F5): the shared bottom sheet (src/components/Sheet.tsx) has the screen reader say
 * its title first, on Android and iOS. VoiceOver starts on the title, a heading, by itself (the
 * first by place). TalkBack says it as the window's title (the window's first text) and then starts
 * on Close by itself. Round 2: TalkBack is no longer moved to the title 600 ms after the window is
 * shown, which cut its own "Close" off at faster speech; and where the largest text draws the
 * title's words one by one, the whole title is the window's first text all the same (it was the
 * first word). Every sheet of the app is this one (thirteen: Settings' three, the calendar's, the
 * date picker, a birth date, the avatar, the journal's menu, the parts of a list, the prayer's
 * voice, the blocks of a page, and the sacraments' two). And one of several choices says one
 * state, checked, as TalkBack meets it ("selected. checked. Priest. Radio button" was two), in
 * every component that draws one. The title tests fail on ee7370ba; the state tests on 230c3158.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { GroupedRow, ListRow, SegmentedControl, Sheet, WeekStrip } from "@/components";
import { heardAll, listen } from "./support/app";

const setOs = (value: string) =>
  Object.defineProperty(Platform, "OS", { value, configurable: true });
const was = Platform.OS;

beforeEach(() => {
  jest.useFakeTimers();
  listen();
});
afterEach(() => {
  setOs(was);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const passing = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const moves = () => heardAll().filter((h) => h.startsWith("focus:"));

function Language({
  visible,
  onClose = () => undefined,
}: {
  visible: boolean;
  onClose?: () => void;
}) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <Sheet visible={visible} title="Language" onClose={onClose} testID="language-sheet">
        <ListRow title="English" role="radio" selected onPress={() => undefined} />
        <ListRow title="Deutsch" role="radio" onPress={() => undefined} />
      </Sheet>
    </SafeAreaProvider>
  );
}
type Host = { type: unknown; props: Record<string, unknown>; parent: Host | null };
/** The sheet's window, as the phone shows it (onShow: React Native's Modal, once it is shown). */
const shown = (testID: string) =>
  act(async () => {
    let at: Host | null = screen.getByTestId(testID) as unknown as Host;
    while (at && at.type !== "Modal") at = at.parent;
    (at!.props.onShow as (() => void) | undefined)?.();
  });
const ALL = { includeHiddenElements: true } as const;
/** The window's texts in order: the first is what TalkBack says as the window's title. */
const textsOf = (testID: string) => within(screen.getByTestId(testID)).getAllByText(/./, ALL);

describe("the sheet's title first", () => {
  it("Android: the title is the window's first text (TalkBack's window title), a heading; nothing is moved, at any time after the window is shown", async () => {
    setOs("android");
    await render(<Language visible />);
    const heading = screen.getByTestId("language-sheet-heading");
    expect(heading.props.accessibilityRole).toBe("header");
    expect(heading.props.children).toBe("Language");
    expect(textsOf("language-sheet")[0]).toBe(heading);
    // TalkBack starts on Close by itself, after the title: nothing races it.
    await shown("language-sheet");
    for (const ms of [120, 600, 900, 1200, 3000]) {
      await passing(ms);
      expect([ms, moves()]).toEqual([ms, []]);
    }
    // Close is still there, after it.
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("iOS: VoiceOver starts on the title by itself, the first stop of the window by place; nothing is moved", async () => {
    setOs("ios");
    await render(<Language visible />);
    await shown("language-sheet");
    await passing(2000);
    expect(moves()).toEqual([]);
    // The header's row: the title at the leading edge, then Close.
    const heading = screen.getByTestId("language-sheet-heading");
    const close = screen.getByRole("button", { name: "Close" });
    expect(heading.parent).toBe(close.parent);
    expect(heading.parent!.children.indexOf(heading)).toBeLessThan(
      heading.parent!.children.indexOf(close),
    );
    expect(screen.getAllByRole("header").map((h) => h.props.testID)).toEqual([
      "language-sheet-heading",
    ]);
  });

  it("opened again and again, nothing is moved", async () => {
    setOs("android");
    const view = await render(<Language visible />);
    for (let i = 0; i < 3; i++) {
      await shown("language-sheet");
      await passing(i === 1 ? 300 : 1500);
      await view.rerender(<Language visible={false} />);
      await passing(1500);
      await view.rerender(<Language visible />);
    }
    await shown("language-sheet");
    await passing(2000);
    expect(moves()).toEqual([]);
  });

  describe("at the largest text, where the title's words are drawn one by one", () => {
    const window0 = Dimensions.get("window");
    const screen0 = Dimensions.get("screen");
    afterEach(() => act(async () => Dimensions.set({ window: window0, screen: screen0 })));
    const TITLE = "Ordination received";

    it("the whole title is still the window's first text (not its first word), never seen and no stop of its own; the heading says it whole; nothing is moved (Android)", async () => {
      setOs("android");
      const big = { width: 402, height: 874, scale: 3, fontScale: 3.571 };
      Dimensions.set({ window: big, screen: big });
      await render(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 402, height: 874 },
            insets: { top: 0, left: 0, right: 0, bottom: 0 },
          }}
        >
          <Sheet visible title={TITLE} onClose={() => undefined} testID="orders-sheet">
            <ListRow title="Priest" role="radio" selected onPress={() => undefined} />
          </Sheet>
        </SafeAreaProvider>,
      );
      // The engine breaks "received" beside Close: the title takes the whole width, its words
      // drawn one by one (useWholeWords).
      await fireEvent(screen.getByText(TITLE), "textLayout", {
        nativeEvent: {
          lines: [
            { text: "Ordination rece", width: 240 },
            { text: "ived", width: 90 },
          ],
        },
      });
      const heading = screen.getByTestId("orders-sheet-heading");
      expect(within(heading).getByTestId("whole-words")).toBeTruthy();
      expect(heading.props).toMatchObject({
        accessible: true,
        accessibilityRole: "header",
        accessibilityLabel: TITLE,
      });
      const texts = textsOf("orders-sheet");
      expect(texts.map((t) => t.props.children).slice(0, 3)).toEqual([
        TITLE,
        "Ordination",
        "received",
      ]);
      const whole = texts[0]!;
      expect(whole.props).toMatchObject({
        testID: "orders-sheet-title",
        accessible: false,
        importantForAccessibility: "no",
        accessibilityElementsHidden: true,
      });
      expect(StyleSheet.flatten(whole.props.style)).toMatchObject({
        position: "absolute",
        opacity: 0,
      });
      expect(screen.queryAllByText(TITLE)).toEqual([]);
      await shown("orders-sheet");
      await passing(3000);
      expect(moves()).toEqual([]);
    });
  });
});

describe("one of several choices says one state: checked", () => {
  /** The states the element gives the screen reader (React Native's View folds aria-* in). */
  const states = (el: { props: Record<string, unknown> }) => {
    const given = (el.props.accessibilityState ?? {}) as { checked?: unknown; selected?: unknown };
    return {
      checked: el.props["aria-checked"] ?? given.checked,
      selected: el.props["aria-selected"] ?? given.selected,
    };
  };

  it("a radio row (ListRow), as the orders and the languages draw it", async () => {
    setOs("android");
    await render(
      <>
        <ListRow title="Priest" role="radio" selected onPress={() => undefined} testID="priest" />
        <ListRow title="Bishop" role="radio" onPress={() => undefined} testID="bishop" />
      </>,
    );
    expect(states(screen.getByTestId("priest"))).toEqual({ checked: true, selected: undefined });
    expect(states(screen.getByTestId("bishop"))).toEqual({ checked: false, selected: undefined });
    // iOS still makes the chosen one selected, as VoiceOver says it (stateInWords).
    setOs("ios");
    await screen.rerender(
      <ListRow title="Priest" role="radio" selected onPress={() => undefined} testID="priest" />,
    );
    const row = screen.getByTestId("priest");
    expect(row.props.accessibilityState).toMatchObject({ selected: true });
    expect([row.props["aria-checked"], row.props["aria-selected"]]).toEqual([undefined, undefined]);
  });

  it("a radio row of a grouped list (GroupedRow)", async () => {
    setOs("android");
    await render(
      <>
        <GroupedRow title="Roman" role="radio" selected onPress={() => undefined} testID="roman" />
        <GroupedRow title="Byzantine" role="radio" onPress={() => undefined} testID="byzantine" />
      </>,
    );
    expect(states(screen.getByTestId("roman"))).toEqual({ checked: true, selected: undefined });
    expect(states(screen.getByTestId("byzantine"))).toEqual({
      checked: false,
      selected: undefined,
    });
  });

  it("a segment (SegmentedControl)", async () => {
    setOs("android");
    await render(
      <SegmentedControl
        label="Appearance"
        value="light"
        onChange={() => undefined}
        options={[
          { key: "light", label: "Light" },
          { key: "dark", label: "Dark" },
        ]}
      />,
    );
    const [light, dark] = screen.getAllByRole("radio");
    expect(states(light!)).toEqual({ checked: true, selected: undefined });
    expect(states(dark!)).toEqual({ checked: false, selected: undefined });
  });

  it("a day of the week strip (WeekStrip)", async () => {
    setOs("android");
    await render(
      <WeekStrip
        start="2026-12-13"
        value="2026-12-19"
        colors={{}}
        onSelect={() => undefined}
        onWeek={() => undefined}
      />,
    );
    const days = screen.getAllByRole("radio");
    expect(days).toHaveLength(7);
    expect(days.map((d) => states(d))).toEqual([
      ...Array.from({ length: 6 }, () => ({ checked: false, selected: undefined })),
      { checked: true, selected: undefined },
    ]);
  });
});
