/**
 * r4 sac (Pixel F5): the shared bottom sheet (src/components/Sheet.tsx) gives the screen reader its
 * title first, a heading, on Android and iOS: TalkBack put its cursor on Close, the window's first
 * control, and said nothing of what the sheet is; it is put on the title once the window is shown.
 * VoiceOver starts on the title by itself (the first by place), as it did. Every sheet of the app is this one (thirteen:
 * Settings' three, the calendar's, the date picker, a birth date, the avatar, the journal's menu,
 * the parts of a list, the prayer's voice, the blocks of a page, and the sacraments' two). And one
 * of several choices says one state, checked, as TalkBack meets it ("selected. checked. Priest.
 * Radio button" was two), in every component that draws one. Fails on 230c3158.
 */
import { act, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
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
const shown = () =>
  act(async () => {
    let at: Host | null = screen.getByTestId("language-sheet-heading") as unknown as Host;
    while (at && at.type !== "Modal") at = at.parent;
    (at!.props.onShow as (() => void) | undefined)?.();
  });

describe("the sheet's title first", () => {
  it("Android: TalkBack is put on the title, a heading, once the window is shown (600 ms), and nowhere else", async () => {
    setOs("android");
    await render(<Language visible />);
    // Not before the window is shown: TalkBack would undo it and say the title twice.
    await passing(1000);
    expect(moves()).toEqual([]);
    await shown();
    await passing(599);
    expect(moves()).toEqual([]);
    await passing(1);
    expect(moves()).toEqual(["focus:language-sheet-heading"]);
    const heading = screen.getByTestId("language-sheet-heading");
    expect(heading.props.accessibilityRole).toBe("header");
    expect(heading.props.children).toBe("Language");
    // Close is still there, after it.
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    await passing(2000);
    expect(moves()).toHaveLength(1);
  });

  it("iOS: VoiceOver starts on the title by itself, the first stop of the window by place; nothing is moved", async () => {
    setOs("ios");
    await render(<Language visible />);
    await shown();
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

  it("opened again, the title is first again; closed before the move was due, it is given up", async () => {
    setOs("android");
    const view = await render(<Language visible />);
    await shown();
    await passing(700);
    await view.rerender(<Language visible={false} />);
    await passing(1500);
    await view.rerender(<Language visible />);
    await shown();
    await passing(700);
    expect(moves()).toEqual(["focus:language-sheet-heading", "focus:language-sheet-heading"]);
    await view.rerender(<Language visible={false} />);
    await passing(1500);
    await view.rerender(<Language visible />);
    await shown();
    await passing(300);
    await view.rerender(<Language visible={false} />);
    await passing(2000);
    expect(moves()).toHaveLength(2);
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
