import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";

import { STACKED_CAPS_LINE, Text } from "@/components/Text";
import { FactName } from "@/explore/Home";
import { type } from "@/theme/tokens";

/**
 * 1.3.1 store-picture review: two words the app drew broken.
 * - Android cut the upper mark off Vietnamese capitals with two stacked marks at the largest
 *   text size ("TIÊNG LATINH" for "TIẾNG LATINH").
 * - Today's facts on the German iPad broke a name inside its word ("Wochentagslesej / ahr").
 */

const styleOf = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe("Vietnamese capitals with stacked marks keep their marks on Android", () => {
  const os0 = Platform.OS;
  const setOS = (os: typeof Platform.OS) =>
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  afterEach(() => setOS(os0));

  const usual = Math.round(type.button.size * type.button.line);
  const tall = Math.round(type.button.size * STACKED_CAPS_LINE);

  it("on Android an uppercase label with a stacked mark gets the taller line", async () => {
    setOS("android");
    await render(
      <Text variant="button" uppercase>
        Tiếng Latinh
      </Text>,
    );
    expect(styleOf(screen.getByText("Tiếng Latinh")).lineHeight).toBe(tall);
    expect(tall).toBeGreaterThan(usual);
  });

  it("every stacked letter counts, in either case, and a label made of pieces too", async () => {
    setOS("android");
    for (const word of [
      "Ấn",
      "ầ",
      "Ẩ",
      "ẫ",
      "Ậ",
      "ắ",
      "Ằ",
      "ẳ",
      "Ẵ",
      "ặ",
      "Ế",
      "ề",
      "Ể",
      "ễ",
      "Ệ",
      "ố",
      "Ồ",
      "ổ",
      "Ỗ",
      "ộ",
    ]) {
      const { unmount } = await render(
        <Text variant="button" uppercase>
          {word}
        </Text>,
      );
      expect(styleOf(screen.getByText(word)).lineHeight).toBe(tall);
      await unmount();
    }
    await render(
      <Text variant="button" uppercase>
        {"Tiếng "}
        {"Hy Lạp"}
      </Text>,
    );
    expect(styleOf(screen.getByText("Tiếng Hy Lạp")).lineHeight).toBe(tall);
  });

  it("single marks, lower case, and iOS keep the usual line", async () => {
    setOS("android");
    await render(
      <Text variant="button" uppercase>
        Chia sẻ
      </Text>,
    );
    // One mark (ẻ, ể is two): the store pictures drew CHIA SẺ whole.
    expect(styleOf(screen.getByText("Chia sẻ")).lineHeight).toBe(usual);
    await render(<Text variant="button">tiếng</Text>);
    expect(styleOf(screen.getByText("tiếng")).lineHeight).toBe(usual);
    setOS("ios");
    await render(
      <Text variant="button" uppercase>
        Tiếng Việt
      </Text>,
    );
    expect(styleOf(screen.getByText("Tiếng Việt")).lineHeight).toBe(usual);
  });
});

describe("Today's fact names never break inside a word", () => {
  /** What the text engine reports once it has laid the name out (onTextLayout). */
  const laidOut = (...texts: string[]) => ({
    nativeEvent: { lines: texts.map((text) => ({ text })) },
  });

  it("a name stays in its column while its words fit", async () => {
    await render(<FactName text="Weekday cycle" />);
    const name = screen.getByText("Weekday cycle");
    expect(styleOf(name).width).toBe("42%");
    await fireEvent(name, "textLayout", laidOut("Weekday ", "cycle"));
    expect(styleOf(screen.getByText("Weekday cycle")).width).toBe("42%");
    expect(screen.getByText("Weekday cycle").props.numberOfLines).toBeUndefined();
  });

  it("a word too wide for the column takes the whole row, on one line (the German iPad)", async () => {
    await render(<FactName text="Wochentagslesejahr" />);
    await fireEvent(
      screen.getByText("Wochentagslesejahr"),
      "textLayout",
      laidOut("Wochentagslesej", "ahr"),
    );
    const name = screen.getByText("Wochentagslesejahr");
    expect(styleOf(name).width).toBe("100%");
    expect(name.props.numberOfLines).toBe(1);
    expect(name.props.adjustsFontSizeToFit).toBe(true);
  });

  it("a name of several words takes the whole row and wraps between its words", async () => {
    await render(<FactName text="Lesejahr der Wochentage" />);
    await fireEvent(
      screen.getByText("Lesejahr der Wochentage"),
      "textLayout",
      laidOut("Lesejahr der Wochen", "tage"),
    );
    const name = screen.getByText("Lesejahr der Wochentage");
    expect(styleOf(name).width).toBe("100%");
    expect(name.props.numberOfLines).toBeUndefined();
  });
});
