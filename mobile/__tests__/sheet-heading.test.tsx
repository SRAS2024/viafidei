/**
 * r4 sac (Pixel F5): the shared bottom sheet (src/components/Sheet.tsx) has the screen reader start
 * on its title, a heading, on Android and iOS, and nothing moves it there. VoiceOver starts on the
 * title by itself (the first by place). TalkBack says a new window's title, its first text, then
 * starts by itself on the first stop that does not say that title (heard on the Pixel, TalkBack
 * 15). Round 3: the window's first text is a word joiner, which TalkBack does not hear, so it
 * starts on the title, said once ("Holy Orders. Heading"); in round 2 the title was the window's,
 * so it passed over the heading and started on Close, and in round 1 a move to the title 600 ms
 * after the window was shown cut TalkBack's own "Close" off at faster speech. Every sheet of the
 * app is this one (thirteen: Settings' three, the calendar's, the date picker, a birth date, the
 * avatar, the journal's menu, the parts of a list, the prayer's voice, the blocks of a page, and
 * the sacraments' two). And one of several choices says one state, checked, as TalkBack meets it
 * ("selected. checked. Priest. Radio button" was two), in every component that draws one. The title
 * tests fail on 018606c7; the state tests on 230c3158.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { GroupedRow, ListRow, SegmentedControl, Sheet, WeekStrip } from "@/components";
import { SILENT_WINDOW_TITLE } from "@/components/Sheet";
import { heardAll, listen } from "./support/app";
import { stopsIn, talkBackStartIn } from "./support/reader";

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
  it("Android: TalkBack starts on the title, a heading, by itself: the window's title (its first text) is a word joiner it does not hear, so the first stop that does not say it is the heading; nothing is moved, at any time after the window is shown", async () => {
    setOs("android");
    await render(<Language visible />);
    const sheet = screen.getByTestId("language-sheet");
    const heading = screen.getByTestId("language-sheet-heading");
    expect(heading.props.accessibilityRole).toBe("header");
    expect(heading.props.children).toBe("Language");
    // TalkBack's title for the window is its first text; it starts on the first stop that does
    // not say that title: the title, then Close, then the choices.
    const [first] = textsOf("language-sheet");
    expect(talkBackStartIn(sheet, first!.props.children as string)).toBe("Language");
    expect(stopsIn(sheet).slice(0, 2)).toEqual(["Language", "Close"]);
    // That first text: never seen, no stop of its own, first by place (the header's top left
    // corner) and in the tree.
    expect(first).toBe(screen.getByTestId("language-sheet-window-title", ALL));
    expect(first!.props.children).toBe("\u2060");
    expect(SILENT_WINDOW_TITLE).toBe("\u2060");
    expect(first!.props).toMatchObject({
      accessible: false,
      importantForAccessibility: "no",
      accessibilityElementsHidden: true,
    });
    expect(StyleSheet.flatten(first!.props.style)).toMatchObject({
      position: "absolute",
      left: 0,
      top: 0,
      opacity: 0,
    });
    // Nothing races it.
    await shown("language-sheet");
    for (const ms of [120, 600, 900, 1200, 3000]) {
      await passing(ms);
      expect([ms, moves()]).toEqual([ms, []]);
    }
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
    // VoiceOver has no window titles: the iPhone's sheet is drawn as before.
    expect(screen.queryByTestId("language-sheet-window-title", ALL)).toBeNull();
    expect(textsOf("language-sheet")[0]).toBe(heading);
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

    it("the window's title is still the word joiner, before the title's words; TalkBack starts on the heading, which says the title whole; nothing is moved (Android)", async () => {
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
      const sheet = screen.getByTestId("orders-sheet");
      const heading = screen.getByTestId("orders-sheet-heading");
      expect(within(heading).getByTestId("whole-words")).toBeTruthy();
      expect(heading.props).toMatchObject({
        accessible: true,
        accessibilityRole: "header",
        accessibilityLabel: TITLE,
      });
      // TalkBack starts on the heading: the window's first text, its title, is the word joiner,
      // not the title's first word ("Ordination") nor the whole title drawn unseen (round 2).
      const texts = textsOf("orders-sheet");
      expect(talkBackStartIn(sheet, texts[0]!.props.children as string)).toBe(TITLE);
      expect(stopsIn(sheet).slice(0, 2)).toEqual([TITLE, "Close"]);
      expect(texts.map((t) => t.props.children).slice(0, 3)).toEqual([
        "\u2060",
        "Ordination",
        "received",
      ]);
      expect(texts[0]).toBe(screen.getByTestId("orders-sheet-window-title", ALL));
      expect(screen.queryByTestId("orders-sheet-title", ALL)).toBeNull();
      expect(screen.queryAllByText(TITLE, ALL)).toEqual([]);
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
