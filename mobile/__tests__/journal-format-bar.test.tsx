/**
 * 1.3, J1: the formatting bar's hosts. iOS: the keyboard's own accessory (InputAccessoryView).
 * Android: a bar above the keyboard, drawn only while the text field is being written in and
 * the keyboard is up, and the page kept clear of it.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Keyboard, Platform, Text } from "react-native";

import { FORMAT_BAR_ID, FormatBar, FormatBarHost } from "@/journal/FormatBar";
import type { Format } from "@/journal/model";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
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
  afterEach(() => jest.restoreAllMocks());

  const page = (active: boolean) => (
    <FormatBarHost active={active} onFormat={() => undefined}>
      {(h) => <Text testID="page">{`clear ${h}`}</Text>}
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
});
