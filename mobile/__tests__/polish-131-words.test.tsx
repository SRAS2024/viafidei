import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";

import { STACKED_CAPS_LINE, stackedLine, Text } from "@/components/Text";
import { behindKeyboard } from "@/components/anchors";
import { Eyebrow } from "@/components/Eyebrow";
import { FactName } from "@/explore/Home";
import { LinkAction } from "@/explore/HomeParts";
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

  it("single marks and lower case keep the usual line", async () => {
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
  });
});

describe("1.4: those capitals on the iPhone too, and at Android's larger sizes", () => {
  const os0 = Platform.OS;
  const version0 = Platform.Version;
  const set = (os: typeof Platform.OS, version: number | string = version0) => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    Object.defineProperty(Platform, "Version", { value: version, configurable: true });
  };
  afterEach(() => set(os0));

  it("the iPhone gets the taller line, in a button and in a small heading drawn in capitals", async () => {
    set("ios");
    await render(
      <Text variant="button" uppercase>
        Hoàn tất
      </Text>,
    );
    expect(styleOf(screen.getByText("Hoàn tất")).lineHeight).toBe(
      Math.round(type.button.size * STACKED_CAPS_LINE),
    );
    await render(<Eyebrow>Tiếng</Eyebrow>);
    expect(styleOf(screen.getByText("Tiếng")).lineHeight).toBe(
      Math.round(type.label.size * STACKED_CAPS_LINE),
    );
  });

  // Android 14's own tables (FontScaleConverterFactory): what a size becomes at a text size.
  const FROM = [8, 10, 12, 14, 18, 20, 24, 30, 100];
  const TO: Record<string, number[]> = {
    "1.15": [9.2, 11.5, 13.8, 16.4, 19.8, 21.8, 25.2, 30, 100],
    "1.3": [10.4, 13, 15.6, 18.8, 21.6, 23.6, 26.4, 30, 100],
    "1.5": [12, 15, 18, 22, 24, 26, 28, 30, 100],
    "1.8": [14.4, 18, 21.6, 24.4, 27.6, 30.8, 32.8, 34.8, 100],
    "2": [16, 20, 24, 26, 30, 34, 36, 38, 100],
  };
  const grown = (size: number, at: string) => {
    const i = Math.max(
      1,
      FROM.findIndex((f) => f >= size),
    );
    const [f0, f1] = [FROM[i - 1]!, FROM[i]!];
    const [t0, t1] = [TO[at]![i - 1]!, TO[at]![i]!];
    return t0 + ((size - f0) / (f1 - f0)) * (t1 - t0);
  };
  /** Inter's ascent and descent, and the height of a capital with two stacked marks, in sizes. */
  const [ASCENT, DESCENT, TALLEST] = [0.969, 0.242, 1.105];

  it("at every larger size of Android 14 the upper mark stands inside its line", () => {
    set("android", 34);
    for (const at of Object.keys(TO)) {
      for (const size of [type.label.size, type.button.size]) {
        const font = grown(size, at);
        const line = grown(Math.round(size * stackedLine(Number(at))), at);
        const above = (line - (ASCENT + DESCENT) * font) / 2 + ASCENT * font;
        expect(above).toBeGreaterThanOrEqual(TALLEST * font);
        expect(line).toBeLessThan(1.85 * font);
      }
    }
  });

  it("where a line grows as its letters do (the iPhone, Android 13) it is the same at every size", () => {
    set("ios");
    expect(stackedLine(2)).toBe(STACKED_CAPS_LINE);
    set("android", 33);
    expect(stackedLine(2)).toBe(STACKED_CAPS_LINE);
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

  it("1.4: the card widens the names' column first, so the value stays beside its name", async () => {
    const onWide = jest.fn();
    const { rerender } = await render(<FactName text="Wochentagslesejahr" onWide={onWide} />);
    const broken = laidOut("Wochentagslesej", "ahr");
    await fireEvent(screen.getByText("Wochentagslesejahr"), "textLayout", broken);
    expect(onWide).toHaveBeenCalledTimes(1);
    expect(styleOf(screen.getByText("Wochentagslesejahr")).width).toBe("42%");
    await rerender(<FactName text="Wochentagslesejahr" onWide={onWide} wide />);
    expect(styleOf(screen.getByText("Wochentagslesejahr")).width).toBe("50%");
    // Still too narrow there: the whole row, as before.
    await fireEvent(screen.getByText("Wochentagslesejahr"), "textLayout", broken);
    expect(styleOf(screen.getByText("Wochentagslesejahr")).width).toBe("100%");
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

describe("a link standing alone keeps its room when it needs two lines", () => {
  it("(the Sunday vigil under the blue button)", async () => {
    await render(
      <LinkAction label="Vorabendmesse zum Sonntag" testID="link" onPress={jest.fn()} />,
    );
    expect(styleOf(screen.getByTestId("link")).paddingVertical).toBe(8);
  });
});

describe("a field stays above the keyboard when the page grows above it (a goal's New step)", () => {
  it("the page goes on by what stands behind the keyboard, and 8 pt more", () => {
    // Seen on the iPhone: the field at 527 to 567, the keyboard's bar at 539.
    expect(behindKeyboard(567, 539)).toBe(36);
    expect(behindKeyboard(458, 539)).toBe(0);
    expect(behindKeyboard(567, undefined)).toBe(0);
  });
});
