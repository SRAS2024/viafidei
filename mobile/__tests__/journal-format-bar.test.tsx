/**
 * 1.3, J1: the formatting bar's hosts. iOS: the keyboard's own accessory (InputAccessoryView).
 * Android: a bar above the keyboard, drawn only while the text field is being written in and
 * the keyboard is up, and the page kept clear of it.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Keyboard, Platform, StyleSheet, Text } from "react-native";

import { FORMAT_BAR_ID, FormatBar, FormatBarHost } from "@/journal/FormatBar";
import type { Format } from "@/journal/model";

/** The system bars' insets; `bottom` is the navigation bar (a phone's gesture bar, a tablet's taskbar). */
const mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => mockInsets,
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

describe("the bar", () => {
  it("six named buttons, each calling back with its mark", async () => {
    const seen: Format[] = [];
    await render(<FormatBar onFormat={(f) => seen.push(f)} />);
    expect(screen.getByTestId("journal-format-bar").props.role).toBe("toolbar");
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual([
      "Bold",
      "Italic",
      "Heading",
      "Quote",
      "Bulleted list",
      "Numbered list",
    ]);
    for (const b of buttons) await fireEvent.press(b);
    expect(seen).toEqual(["bold", "italic", "heading", "quote", "bullet", "numbered"]);
  });

  it("names the accessory the text field points at", () => {
    expect(FORMAT_BAR_ID).toBe("journal-format-bar");
  });
});

describe("on Android", () => {
  let listeners: Record<string, (e: unknown) => void>;
  beforeEach(() => {
    listeners = {};
    jest.replaceProperty(Platform, "OS", "android");
    jest.spyOn(Keyboard, "addListener").mockImplementation(((
      name: string,
      fn: (e: unknown) => void,
    ) => {
      listeners[name] = fn;
      return { remove: () => undefined };
    }) as never);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    mockInsets.bottom = 0;
  });

  const page = (active: boolean) => (
    <FormatBarHost active={active} onFormat={() => undefined}>
      <Text testID="page">The page</Text>
    </FormatBarHost>
  );

  it("shows no bar until the keyboard is up and the field is being written in", async () => {
    const { rerender } = await render(page(true));
    expect(screen.queryByTestId("journal-format-bar")).toBeNull();
    await act(async () => listeners.keyboardDidShow!({ endCoordinates: { height: 300 } }));
    expect(screen.getByTestId("journal-format-bar")).toBeTruthy();
    await rerender(page(false));
    expect(screen.queryByTestId("journal-format-bar")).toBeNull();
    await rerender(page(true));
    await act(async () => listeners.keyboardDidHide!({}));
    expect(screen.queryByTestId("journal-format-bar")).toBeNull();
  });

  it("sits on the keyboard's top: the navigation bar under the keyboard is counted too", async () => {
    // React Native's keyboard height leaves out the navigation bar under the keyboard; lifted by
    // that height alone, the bar sat behind the keyboard by the navigation bar's height, its
    // buttons half hidden (a phone's 24 pt gesture bar, a tablet's 32 pt taskbar).
    mockInsets.bottom = 32;
    await render(page(true));
    await act(async () => listeners.keyboardDidShow!({ endCoordinates: { height: 336 } }));
    const holder = screen.getByTestId("journal-format-bar").parent!;
    expect(StyleSheet.flatten(holder.props.style)).toMatchObject({
      position: "absolute",
      bottom: 368,
    });
  });

  it("the page ends at the keyboard's top, and at the bar's while it is shown", async () => {
    // The window is not made shorter for the keyboard: a page left full height went on under
    // the keyboard and could not be scrolled, the text being written hidden behind it.
    mockInsets.bottom = 32;
    const { rerender } = await render(page(true));
    const box = () => StyleSheet.flatten(screen.getByTestId("journal-format-page").props.style);
    expect(box().marginBottom).toBe(0);
    await act(async () => listeners.keyboardDidShow!({ endCoordinates: { height: 336 } }));
    await fireEvent.layout(screen.getByTestId("journal-format-bar").parent!, { height: 65 });
    expect(box().marginBottom).toBe(368 + 65);
    // The title being written in: no bar, the page still ends at the keyboard.
    await rerender(page(false));
    expect(box().marginBottom).toBe(368);
    await act(async () => listeners.keyboardDidHide!({}));
    expect(box().marginBottom).toBe(0);
    expect(screen.getByTestId("page")).toBeTruthy();
  });
});
