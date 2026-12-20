import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Keyboard, StyleSheet, Text as RNText } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useState } from "react";

import {
  Accordion,
  Box,
  BoxRow,
  Button,
  Card,
  cardLines,
  dailyReminder,
  dailyReminderFor,
  DetailHeader,
  heroLabel,
  shareUrl,
  checkboxA11y,
  disclosureA11y,
  ChipGroup,
  ListRow,
  Notice,
  SegmentedControl,
  Sheet,
  Skeleton,
  Text,
  TextField,
  Toggle,
  serifFamilyFor,
} from "@/components";
import { loadingA11y, stateInWords } from "@/a11y";
import { breaksInsideWord, wordsOf } from "@/components/wholeWords";
import { translate, type Locale, type MessageKey, type Translate } from "@/i18n";
import { useSettings } from "@/store/settings";
import { fonts, normalizeLiturgicalColor } from "@/theme/tokens";

import { stands } from "./support/reader";

const tIn = (locale: Locale): Translate =>
  Object.assign(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    { locale, speechLanguage: locale },
  );

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => [],
    useRouter: () => ({
      push: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      navigate: jest.fn(),
      canGoBack: () => false,
    }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const minHeightOf = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never)?.minHeight ?? 0;

describe("Button", () => {
  it("is a named button at least 44 pt tall, and says why it is disabled", async () => {
    const onPress = jest.fn();
    await render(
      <Button label="Pray" onPress={onPress} disabled disabledHint="Choose a prayer first." />,
    );
    const b = screen.getByRole("button", { name: "Pray" });
    expect(b).toBeDisabled();
    expect(b.props.accessibilityHint).toBe("Choose a prayer first.");
    expect(minHeightOf(b)).toBeGreaterThanOrEqual(44);
    await fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("presses and reports busy", async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} busy />);
    expect(stands(screen.getByRole("button", { name: "Save" }))).toMatchObject({ busy: true });
  });

  it("draws its label uppercase in Inter, as the website's buttons", async () => {
    await render(<Button label="Save" onPress={() => undefined} />);
    const style = StyleSheet.flatten(screen.getByText("Save").props.style);
    expect(style.textTransform).toBe("uppercase");
    expect(style.fontFamily).toBe(fonts.sansMedium);
  });
});

describe("choice controls", () => {
  it("chips are a radio group with one checked", async () => {
    const onChange = jest.fn();
    await render(
      <ChipGroup
        label="Filters"
        value="marian"
        onChange={onChange}
        options={[
          { key: "marian", label: "Marian" },
          { key: "daily", label: "Daily", count: 12 },
        ]}
      />,
    );
    // The group is not one stop (its chips are); its name is a stop of its own just before them
    // (1.5 round 4: r4-polish.test.tsx), and the group itself is not named again.
    const name = screen.getByLabelText("Filters");
    expect(name.props.accessible).toBe(true);
    expect(name.props.accessibilityRole).toBeUndefined();
    const group = screen.root as unknown as { props: Record<string, unknown> };
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(group.props.accessibilityLabel).toBeUndefined();
    expect(screen.getByRole("button", { name: "Marian" })).toBeSelected();
    const daily = screen.getByRole("button", { name: "Daily, 12" });
    expect(daily).not.toBeSelected();
    await fireEvent.press(daily);
    expect(onChange).toHaveBeenCalledWith("daily");
  });

  it("the segmented control says which look is chosen", async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl
        label="Appearance"
        value="light"
        onChange={onChange}
        options={[
          { key: "light", label: "Light" },
          { key: "dark", label: "Dark" },
          { key: "system", label: "Same as phone" },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: "Light" })).toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "Same as phone" }));
    expect(onChange).toHaveBeenCalledWith("system");
    for (const r of screen.getAllByRole("button"))
      expect(minHeightOf(r)).toBeGreaterThanOrEqual(44);
  });

  it("the toggle is a switch that says on or off", async () => {
    const onChange = jest.fn();
    await render(<Toggle label="Daily reading reminder" value={false} onChange={onChange} />);
    const s = screen.getByRole("switch", { name: "Daily reading reminder" });
    expect(s).not.toBeChecked();
    await fireEvent.press(s);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("disclosure", () => {
  it("says expanded / collapsed and shows its content in place", async () => {
    await render(
      <Accordion title="The Sorrowful Mysteries">
        <RNText>The Agony in the Garden</RNText>
      </Accordion>,
    );
    const header = screen.getByRole("button", { name: "The Sorrowful Mysteries" });
    expect(stands(header)).toEqual({ expanded: false });
    expect(screen.queryByText("The Agony in the Garden")).toBeNull();
    await fireEvent.press(header);
    expect(stands(header)).toEqual({ expanded: true });
    expect(screen.getByText("The Agony in the Garden")).toBeTruthy();
  });

  it("VoiceOver hears 'collapsed' and 'expanded' as its value, and what a double tap does", async () => {
    await render(
      <Accordion title="Day 1">
        <RNText>Inside</RNText>
      </Accordion>,
    );
    const row = screen.getByRole("button", { name: "Day 1" });
    // The state itself is not given on iOS: React Native would say it there, in English.
    expect(row.props.accessibilityState?.expanded).toBeUndefined();
    expect(row.props.accessibilityValue).toMatchObject({ text: "collapsed" });
    expect(row.props.accessibilityHint).toBe("Opens here, on this page.");
    await act(async () => fireEvent.press(row));
    expect(row.props.accessibilityState?.expanded).toBeUndefined();
    expect(row.props.accessibilityValue).toMatchObject({ text: "expanded" });
    expect(row.props.accessibilityHint).toBe("Closes it again.");
  });

  it("a fold-out that is a heading still says it is closed and that it opens", async () => {
    await render(
      <Accordion title="Part 3. Giving" role="header" titleVariant="section">
        <RNText>Inside</RNText>
      </Accordion>,
    );
    const heading = screen.getByRole("header", { name: "Part 3. Giving" });
    expect(heading.props.accessibilityValue).toMatchObject({ text: "collapsed" });
    expect(heading.props.accessibilityHint).toBe("Opens here, on this page.");
  });

  it("in the reader's language on iOS; TalkBack takes the state alone (it says collapsed itself)", () => {
    const told = (open: boolean, l: Locale, os: string) => {
      const given = disclosureA11y(open, tIn(l));
      return { ...given, ...stateInWords(given, tIn(l), os) };
    };
    expect(told(false, "es", "ios")).toMatchObject({
      accessibilityState: {},
      accessibilityHint: "Se abre aquí, en esta página.",
      accessibilityValue: { text: "contraído" },
    });
    expect(told(true, "es", "ios")).toMatchObject({
      accessibilityState: {},
      accessibilityHint: "Lo vuelve a cerrar.",
      accessibilityValue: { text: "expandido" },
    });
    expect(told(false, "en", "android")).toEqual({
      accessibilityState: { expanded: false },
      accessibilityHint: "Opens here, on this page.",
    });
    // Every language has its own words for all four.
    for (const l of ["fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"] as Locale[]) {
      const closed = told(false, l, "ios");
      const open = told(true, l, "ios");
      expect(closed.accessibilityValue?.text).not.toBe("collapsed");
      expect(open.accessibilityValue?.text).not.toBe("expanded");
      expect(closed.accessibilityHint).not.toBe("Opens here, on this page.");
      expect(open.accessibilityHint).not.toBe("Closes it again.");
    }
  });

  it("follows the app's language setting", async () => {
    await act(async () => useSettings.setState({ locale: "fr" }));
    await render(
      <Accordion title="Jour 1">
        <RNText>Inside</RNText>
      </Accordion>,
    );
    expect(screen.getByRole("button", { name: "Jour 1" }).props.accessibilityValue).toMatchObject({
      text: "réduit",
    });
    await act(async () => useSettings.setState({ locale: null }));
  });
});

describe("a checkbox with an error", () => {
  it("VoiceOver hears the error after the state; TalkBack with the label", () => {
    expect(checkboxA11y("I agree.", "Check this box to continue.", "ios")).toEqual({
      accessibilityLabel: "I agree.",
      accessibilityValue: { text: "Check this box to continue." },
    });
    expect(checkboxA11y("I agree.", null, "ios")).toEqual({
      accessibilityLabel: "I agree.",
      accessibilityValue: undefined,
    });
    // Its next sentence: no second full stop after a sentence that has one (TalkBack says "dot").
    expect(checkboxA11y("I agree.", "Check this box to continue.", "android")).toEqual({
      accessibilityLabel: "I agree. Check this box to continue.",
    });
    expect(checkboxA11y("I agree", "Check this box to continue.", "android")).toEqual({
      accessibilityLabel: "I agree. Check this box to continue.",
    });
    expect(checkboxA11y("I agree.", null, "android")).toEqual({ accessibilityLabel: "I agree." });
  });
});

describe("a sheet and the keyboard", () => {
  it("puts the keyboard away as it opens, so iOS cannot hand it back over the form", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    const ui = (visible: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet visible={visible} title="Month of birth" onClose={() => undefined}>
          <RNText>May</RNText>
        </Sheet>
      </SafeAreaProvider>
    );
    const r = await render(ui(false));
    expect(dismiss).not.toHaveBeenCalled();
    await r.rerender(ui(true));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });
});

describe("a sheet pulled down", () => {
  /** A finger as React Native tells a view about it: at `y`, `t` milliseconds after it landed. */
  const finger = (y: number, t: number, before = y) => ({
    nativeEvent: { touches: [{}], changedTouches: [{}] },
    touchHistory: {
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: t,
      numberActiveTouches: 1,
      touchBank: [
        {
          touchActive: true,
          startPageX: 200,
          startPageY: 540,
          startTimeStamp: 0,
          currentPageX: 200,
          currentPageY: y,
          currentTimeStamp: t,
          previousPageX: 200,
          previousPageY: before,
          previousTimeStamp: t - 16,
        },
      ],
    },
  });
  type Hand = Record<
    "onStartShouldSetResponder" | "onResponderGrant" | "onResponderMove" | "onResponderRelease",
    (e: ReturnType<typeof finger>) => unknown
  >;
  const open = async (onClose: () => void) => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet visible title="Language" onClose={onClose} testID="sheet">
          <RNText>English</RNText>
        </Sheet>
      </SafeAreaProvider>,
    );
    const top = screen.getByTestId("sheet").children[0] as ReturnType<typeof screen.getByTestId>;
    expect(within(top).getByRole("header", { name: "Language" })).toBeTruthy();
    return top.props as unknown as Hand;
  };

  it("takes the finger as it lands: the Modal keeps every touch not taken then", async () => {
    const top = await open(jest.fn());
    expect(top.onStartShouldSetResponder(finger(540, 1))).toBe(true);
  });

  it.each([
    ["far enough", 640, 400, 1],
    ["not far enough", 600, 400, 0],
    ["a quick flick", 590, 20, 1],
    ["upwards", 440, 400, 0],
  ])("%s", async (_name, y, ms, closes) => {
    const onClose = jest.fn();
    const top = await open(onClose);
    await act(async () => {
      top.onStartShouldSetResponder(finger(540, 1));
      top.onResponderGrant(finger(540, 1));
      top.onResponderMove(finger(y, ms, 540));
      top.onResponderRelease(finger(y, ms, 540));
    });
    expect(onClose).toHaveBeenCalledTimes(closes);
  });
});

describe("rows and cards", () => {
  it("a card is one stop with its whole sentence, each of its lines a sentence", async () => {
    await render(
      <Card
        title="Hail Mary"
        subtitle="Marian prayer"
        meta={["Marian", "Daily", "Marian prayer"]}
        onPress={() => undefined}
      />,
    );
    // A line that only says again what is already said is left out ("Marian prayer").
    expect(
      screen.getByRole("link", { name: "Hail Mary. Marian prayer. Marian. Daily" }),
    ).toBeTruthy();
  });

  it("a radio row says it is selected", async () => {
    await render(
      <ListRow title="Latina" role="radio" selected onPress={() => undefined} lang="la" />,
    );
    const row = screen.getByRole("button", { name: "Latina" });
    expect(row).toBeSelected();
    expect(minHeightOf(row)).toBeGreaterThanOrEqual(44);
  });
});

describe("feedback", () => {
  it("a live notice is spoken once when it appears", async () => {
    const spy = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await render(<Notice live text="You're offline." spokenText="You are offline." />);
    await waitFor(() => expect(spy).toHaveBeenCalledWith("You are offline.", { queue: true }));
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("the skeleton is one stop whose name says what is coming", async () => {
    await render(<Skeleton what="Prayers" testID="sk" />);
    const sk = screen.getByTestId("sk");
    expect(sk.props.accessibilityLabel).toBe("Loading Prayers");
    expect(sk.props.accessible).toBe(true);
    expect(sk.props.accessibilityRole).toBe("progressbar");
    // Its name says that it is loading: the state besides would be English on iOS.
    expect(sk.props.accessibilityState).toBeUndefined();
    expect(loadingA11y("Loading Prayers", "android").accessibilityState).toEqual({ busy: true });
  });

  it("the field is labelled, and an error makes it invalid and is spoken", async () => {
    await render(<TextField label="Email" error="Enter an email address." />);
    const field = screen.getByLabelText("Email");
    expect(field.props["aria-invalid"]).toBe(true);
    expect(field.props.accessibilityHint).toContain("Enter an email address.");
  });

  it("the sheet is modal for the screen reader and closes on escape", async () => {
    const onClose = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet visible title="Language" onClose={onClose} testID="sheet">
          <RNText>English</RNText>
        </Sheet>
      </SafeAreaProvider>,
    );
    const sheet = screen.getByTestId("sheet");
    expect(sheet.props.accessibilityViewIsModal).toBe(true);
    await act(async () => sheet.props.onAccessibilityEscape());
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByRole("header", { name: "Language" })).toBeTruthy();
  });

  it("the dimmed page closes a sheet for a finger, and is no stop for a keyboard", async () => {
    const onClose = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet visible title="Language" onClose={onClose} testID="sheet">
          <RNText>English</RNText>
        </Sheet>
      </SafeAreaProvider>,
    );
    const dimmed = screen.getByTestId("sheet").parent?.children[0];
    if (!dimmed || typeof dimmed === "string") throw new Error("nothing behind the sheet");
    expect(dimmed.props).toMatchObject({ accessible: false, focusable: false });
    await fireEvent.press(dimmed);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a sheet closes with Close and gives under the finger, unless it asks for other", async () => {
    const onClose = jest.fn();
    const ui = (options?: { closeLabel: string; still: boolean }) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet visible title="Language" onClose={onClose} testID="sheet" {...options}>
          <RNText>English</RNText>
        </Sheet>
      </SafeAreaProvider>
    );
    const page = () => {
      let node = screen.getByText("English").parent;
      while (node && node.props.alwaysBounceVertical === undefined) node = node.parent;
      return node!.props;
    };
    const r = await render(ui());
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual(["Close"]);
    expect(page().alwaysBounceVertical).toBe(true);
    // The wheel's sheet (1.4): the choice is taken as it stands, and only the wheel turns.
    await r.rerender(ui({ closeLabel: "Done", still: true }));
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual(["Done"]);
    expect(page().alwaysBounceVertical).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("liturgical colour", () => {
  it("knows the website's spellings", () => {
    expect(normalizeLiturgicalColor("Purple")).toBe("violet");
    expect(normalizeLiturgicalColor("rose")).toBe("rose");
    expect(normalizeLiturgicalColor(" Pink ")).toBe("rose");
    for (const none of ["teal", "", "toString", null, undefined])
      expect(normalizeLiturgicalColor(none)).toBe("unknown");
  });
});

describe("type", () => {
  it("Greek text is set in the Greek-capable Garamond; other text in Cormorant", () => {
    expect(serifFamilyFor("Κύριε ἐλέησον")).toBe(fonts.serifGreek);
    expect(serifFamilyFor("Kyrie eleison")).toBe(fonts.serif);
  });

  it("reading text uses Cormorant 500 with lining figures and carries its voice", async () => {
    await render(
      <Text variant="prayer" lang="la">
        Ave Maria
      </Text>,
    );
    const t = screen.getByText("Ave Maria");
    const style = StyleSheet.flatten(t.props.style);
    expect(style.fontFamily).toBe(fonts.serif);
    expect(style.fontVariant).toContain("lining-nums");
    // iOS has no Latin voice: an Italian one says it as the Church does.
    expect(t.props.accessibilityLanguage).toBe("it-IT");
  });
});

describe("1.2: the website's boxes", () => {
  it("a box is the website's small outlined button: 44 pt, 3 pt corners, its whole name spoken", async () => {
    await render(
      <Box
        label="Share"
        spokenLabel="Share Hail Mary"
        hint="Sends its address."
        onPress={() => undefined}
      />,
    );
    const b = screen.getByRole("button", { name: "Share Hail Mary" });
    expect(b.props.accessibilityHint).toBe("Sends its address.");
    expect(minHeightOf(b)).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(b.props.style)).toMatchObject({ borderRadius: 3, borderWidth: 1 });
    // Drawn in capitals, as the website's .vf-btn (the name stays as written).
    expect(screen.getByText("Share")).toBeTruthy();
  });

  it("a box that is on or off is a toggle button that says so, filled blue when on", async () => {
    function Latin() {
      const [on, setOn] = useState(false);
      return <Box label="Latin" pressed={on} onPress={() => setOn(!on)} />;
    }
    await render(<Latin />);
    const off = screen.getByRole("togglebutton", { name: "Latin" });
    expect(stands(off)).toMatchObject({ checked: false });
    const offFill = StyleSheet.flatten(off.props.style).backgroundColor;
    await fireEvent.press(off);
    const on = screen.getByRole("togglebutton", { name: "Latin" });
    expect(stands(on)).toMatchObject({ checked: true });
    expect(StyleSheet.flatten(on.props.style).backgroundColor).not.toBe(offFill);
  });

  it("a busy box says busy and cannot be pressed twice", async () => {
    const press = jest.fn();
    await render(<Box label="Download for offline" busy onPress={press} />);
    const b = screen.getByRole("button", { name: "Download for offline" });
    expect(stands(b)).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(b);
    expect(press).not.toHaveBeenCalled();
  });

  it("a round box is an icon alone, the height of the boxes beside it; its name is only spoken", async () => {
    await render(
      <Box round icon="megaphone" label="Pray along: Hail Mary" onPress={() => undefined} />,
    );
    const b = screen.getByRole("button", { name: "Pray along: Hail Mary" });
    // React Native's test window has a font scale of 2: a box of one line beside it is 18 × 2 + 14
    // tall, and the round box grows with it (1.5 round 5, iPad F8; never under 44).
    expect(StyleSheet.flatten(b.props.style)).toMatchObject({
      width: 50,
      height: 50,
      minHeight: 50,
    });
    expect(screen.queryByText("Pray along: Hail Mary")).toBeNull();
  });

  it("a row of boxes wraps, 8 pt apart, in the order given (the screen reader's order too)", async () => {
    await render(
      <BoxRow label="Hail Mary language" testID="row">
        <Box label="Latin" pressed={false} onPress={() => undefined} />
        <Box label="Greek" pressed={false} onPress={() => undefined} />
      </BoxRow>,
    );
    const row = screen.getByTestId("row");
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    });
    expect(row.props.accessibilityLabel).toBe("Hail Mary language");
    expect(screen.getAllByRole("togglebutton").map((n) => n.props.accessibilityLabel)).toEqual([
      "Latin",
      "Greek",
    ]);
  });

  describe("1.3.1: a label wraps only between words, never inside one", () => {
    const window0 = Dimensions.get("window");
    const screen0 = Dimensions.get("screen");
    /** The reader's text size on a 402 pt iPhone (3.571 is iOS's largest, AX5). */
    function textSize(fontScale: number) {
      const window = { width: 402, height: 874, scale: 3, fontScale };
      Dimensions.set({ window, screen: window });
    }
    afterEach(() => Dimensions.set({ window: window0, screen: screen0 }));
    /** What the text engine reports once it has laid the label out (onTextLayout). */
    const laidOut = (...texts: string[]) => ({
      nativeEvent: { lines: texts.map((text) => ({ text })) },
    });
    const flexOf = (b: { props: { style?: unknown } }) =>
      StyleSheet.flatten(b.props.style as never)?.flexDirection;

    it("pure: a line may end at a space, after a written hyphen, or beside a Chinese character", () => {
      const lines = (...texts: string[]) => texts.map((text) => ({ text }));
      // The store pictures (es, pt, pl at AX5 on a 402 pt iPhone).
      expect(breaksInsideWord(lines("COMPARTI", "R"))).toBe(true);
      expect(breaksInsideWord(lines("COMPARTI", "LHAR"))).toBe(true);
      expect(breaksInsideWord(lines("UDOSTĘPN", "IJ"))).toBe(true);
      expect(breaksInsideWord(lines("DO ", "ULUBIONYC", "H"))).toBe(true);
      // Between words: the engine leaves the space at the end of the line (or the start).
      expect(breaksInsideWord(lines("PRAY THIS ", "DAILY"))).toBe(false);
      expect(breaksInsideWord(lines("TIẾNG", " LATINH"))).toBe(false);
      expect(breaksInsideWord(lines("VIA-FIDEI-", "VEREINBARUNG"))).toBe(false);
      expect(breaksInsideWord(lines("下载以离线", "使用"))).toBe(false);
      // Korean keeps its words whole.
      expect(breaksInsideWord(lines("계속하", "기"))).toBe(true);
      expect(breaksInsideWord(lines("SHARE"))).toBe(false);
      expect(wordsOf("Do ulubionych")).toEqual([["Do"], ["ulubionych"]]);
      expect(wordsOf("Via-Fidei-Vereinbarung lesen")).toEqual([
        ["Via-", "Fidei-", "Vereinbarung"],
        ["lesen"],
      ]);
      expect(wordsOf("Dasalin araw-araw")).toEqual([["Dasalin"], ["araw-", "araw"]]);
      // A no-break space holds its words together.
      expect(wordsOf("1\u00a0×")).toEqual([["1\u00a0×"]]);
    });

    it("at the default size a box is drawn as before: its label one text beside its icon", async () => {
      textSize(1);
      await render(<Box icon="share" label="Share" onPress={() => undefined} />);
      const b = screen.getByRole("button", { name: "Share" });
      expect(flexOf(b)).toBe("row");
      const label = screen.getByText("Share");
      expect(StyleSheet.flatten(label.props.style)).toMatchObject({
        flexShrink: 1,
        textAlign: "center",
      });
      expect(label.props.numberOfLines).toBeUndefined();
      expect(label.props.adjustsFontSizeToFit).toBeUndefined();
      // Words that wrap between words keep the usual look.
      await fireEvent(label, "textLayout", laidOut("SHARE"));
      expect(screen.queryByTestId("whole-words")).toBeNull();
    });

    it("a box whose word broke draws its icon above and each word whole (Compartir, AX5)", async () => {
      textSize(3.571);
      await render(
        <Box
          icon="share"
          label="Compartir"
          spokenLabel="Compartir Ave María"
          onPress={() => undefined}
        />,
      );
      await fireEvent(screen.getByText("Compartir"), "textLayout", laidOut("COMPARTI", "R"));
      const b = screen.getByRole("button", { name: "Compartir Ave María" });
      expect(flexOf(b)).toBe("column");
      expect(screen.getByTestId("whole-words")).toBeTruthy();
      const word = screen.getByText("Compartir");
      // One line, the reader's size unless the word alone is wider than the box.
      expect(word.props.numberOfLines).toBe(1);
      expect(word.props.adjustsFontSizeToFit).toBe(true);
      expect(StyleSheet.flatten(word.props.style)).toMatchObject({ textTransform: "uppercase" });
    });

    it("each word of a box takes its own place, wrapping between words (Do ulubionych, AX5)", async () => {
      textSize(3.571);
      function Favorite() {
        const [on, setOn] = useState(false);
        return (
          <Box
            label={on ? "W ulubionych" : "Do ulubionych"}
            pressed={on}
            onPress={() => setOn(!on)}
          />
        );
      }
      await render(<Favorite />);
      // A late report of other words is not taken.
      await fireEvent(screen.getByText("Do ulubionych"), "textLayout", laidOut("FAVORI", "TE"));
      expect(screen.queryByTestId("whole-words")).toBeNull();
      await fireEvent(
        screen.getByText("Do ulubionych"),
        "textLayout",
        laidOut("DO ", "ULUBIONYC", "H"),
      );
      expect(screen.getByText("Do").props.numberOfLines).toBe(1);
      expect(screen.getByText("ulubionych").props.numberOfLines).toBe(1);
      // Still one control with its whole name and state.
      const off = screen.getByRole("togglebutton", { name: "Do ulubionych" });
      expect(stands(off)).toMatchObject({ checked: false });
      // New words are drawn as one text again until their own lines are seen.
      await fireEvent.press(off);
      expect(screen.getByText("W ulubionych")).toBeTruthy();
      expect(screen.queryByTestId("whole-words")).toBeNull();
    });

    it("a button whose word broke does the same, its trailing icon after the last word", async () => {
      textSize(3.571);
      await render(
        <>
          <Button icon="share" label="Compartilhar" onPress={() => undefined} testID="b" />
          <Button
            variant="quiet"
            iconAfter="chevronRight"
            label="Ver todos"
            onPress={() => undefined}
          />
        </>,
      );
      await fireEvent(screen.getByText("Compartilhar"), "textLayout", laidOut("COMPARTI", "LHAR"));
      expect(flexOf(screen.getByTestId("b"))).toBe("column");
      expect(screen.getByText("Compartilhar").props.numberOfLines).toBe(1);
      expect(screen.getByRole("button", { name: "Compartilhar" })).toBeTruthy();
      // Between words: the quiet button keeps its look.
      await fireEvent(screen.getByText("Ver todos"), "textLayout", laidOut("Ver ", "todos"));
      expect(screen.getAllByTestId("whole-words")).toHaveLength(1);
      await fireEvent(screen.getByText("Ver todos"), "textLayout", laidOut("Ver tod", "os"));
      expect(screen.getAllByTestId("whole-words")).toHaveLength(2);
      expect(screen.getByText("todos").props.numberOfLines).toBe(1);
    });

    it("a sheet's title: beside the button, or over it where a word would break (AX5)", async () => {
      textSize(3.571);
      await render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <Sheet visible title="Buwan ng kapanganakan" onClose={() => undefined} testID="sheet">
            <RNText>Mayo</RNText>
          </Sheet>
        </SafeAreaProvider>,
      );
      const header = () => screen.getByRole("button", { name: "Close" }).parent!;
      const title = () => screen.getByRole("header", { name: "Buwan ng kapanganakan" });
      await fireEvent(title(), "textLayout", laidOut("Buwan ", "ng ", "kapanganakan"));
      expect(flexOf(header())).toBe("row");
      await fireEvent(title(), "textLayout", laidOut("Buwan ", "ng kapa", "ngana", "kan"));
      expect(flexOf(header())).toBe("column");
      // Still one heading, before the button; its words from the leading edge, each whole.
      expect(header().children[0]).toBe(title());
      expect(StyleSheet.flatten(within(title()).getByTestId("whole-words").props.style)).toEqual(
        expect.objectContaining({ justifyContent: "flex-start", flexWrap: "wrap" }),
      );
      expect(screen.getByText("kapanganakan").props.numberOfLines).toBe(1);
    });

    it("a toggle whose word broke stacks its choices, and is side by side again in a wider window", async () => {
      textSize(1.1);
      const onChange = jest.fn();
      await render(
        <SegmentedControl
          testID="kind"
          label="Étapes à afficher"
          value="one"
          onChange={onChange}
          options={[
            { key: "one", label: "Sacrements" },
            { key: "two", label: "Spirituelles" },
            { key: "three", label: "Personnelles" },
          ]}
        />,
      );
      const direction = () => flexOf(screen.getByTestId("kind"));
      expect(direction()).toBe("row");
      // Whole words, and a late report of other words: nothing changes.
      await fireEvent(screen.getByText("Personnelles"), "textLayout", laidOut("Personnelles"));
      await fireEvent(screen.getByText("Personnelles"), "textLayout", laidOut("Personal", "es"));
      expect(direction()).toBe("row");
      await fireEvent(screen.getByText("Personnelles"), "textLayout", laidOut("Personnell", "es"));
      expect(direction()).toBe("column");
      // Full width each, the same choices, and each can still be chosen.
      expect(screen.getByRole("button", { name: "Sacrements" })).toBeSelected();
      await fireEvent.press(screen.getByRole("button", { name: "Personnelles" }));
      expect(onChange).toHaveBeenCalledWith("three");
      const wide = { width: 874, height: 402, scale: 3, fontScale: 1.1 };
      await act(async () => Dimensions.set({ window: wide, screen: wide }));
      expect(direction()).toBe("row");
    });

    it("a stacked choice wider than the whole toggle stays one whole word, set just small enough", async () => {
      textSize(3.571);
      await render(
        <SegmentedControl
          testID="kind"
          label="Hitos que mostrar"
          value="one"
          onChange={() => undefined}
          options={[
            { key: "one", label: "Sacramentos" },
            { key: "two", label: "Personales" },
          ]}
        />,
      );
      expect(flexOf(screen.getByTestId("kind"))).toBe("column");
      expect(screen.getByText("Sacramentos").props.numberOfLines).toBeUndefined();
      await fireEvent(screen.getByText("Sacramentos"), "textLayout", laidOut("Sacramento", "s"));
      const word = screen.getByText("Sacramentos");
      expect(word.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
      // The other one fits at the reader's size, and both keep their names.
      expect(screen.getByText("Personales").props.numberOfLines).toBeUndefined();
      expect(screen.getByRole("button", { name: "Sacramentos" })).toBeSelected();
    });

    it("never a hyphen inserted inside a word (Android): the label watches its own lines", async () => {
      await render(
        <>
          <Box label="Udostępnij" onPress={() => undefined} />
          <Button label="Ulubione" onPress={() => undefined} />
        </>,
      );
      for (const label of ["Udostępnij", "Ulubione"]) {
        const text = screen.getByText(label);
        expect(text.props.android_hyphenationFrequency).toBeUndefined();
        expect(text.props.onTextLayout).toEqual(expect.any(Function));
      }
    });
  });

  it("an item page's header: the label, then the title as the one heading, then its subtitle", async () => {
    await render(
      <DetailHeader
        eyebrow="Devotion"
        title="Litany of Loreto (Litany of the Blessed Virgin Mary)"
        subtitle="Prayed after the Rosary"
      />,
    );
    const heading = screen.getByRole("header");
    expect(heading.props.accessibilityLabel).toBe(
      "Litany of Loreto (Litany of the Blessed Virgin Mary)",
    );
    expect(heading.props.testID).toBe("screen-title");
    // The closing bracket is set on its own line, in the lighter voice of the website's prayers.
    expect(screen.getByText("Litany of Loreto")).toBeTruthy();
    expect(screen.getByText("(Litany of the Blessed Virgin Mary)")).toBeTruthy();
    expect(screen.getByText("Devotion")).toBeTruthy();
    expect(screen.getByText("Prayed after the Rosary")).toBeTruthy();
  });

  it("pure: a label that repeats the title, a line that repeats it, a shared address", () => {
    expect(heroLabel("Prayers", "Prayers")).toBeNull();
    expect(heroLabel("Nine days of prayer", "Novenas")).toBe("Nine days of prayer");
    expect(heroLabel(null, "Novenas")).toBeNull();
    expect(cardLines("Hail Mary", "Hail Mary", ["Marian", " ", null, "Marian"])).toEqual([
      "Marian",
    ]);
    // A parish's kind is always printed, as the website's ParishCard (keepSubtitle).
    expect(cardLines("St. Mary Parish", "Parish", ["2 km away"])).toEqual(["2 km away"]);
    expect(cardLines("St. Mary Parish", "Parish", ["2 km away"], true)).toEqual([
      "Parish",
      "2 km away",
    ]);
    expect(cardLines("Cathedral of St. Peter", "Cathedral", ["Cathedral"], true)).toEqual([
      "Cathedral",
    ]);
    expect(shareUrl("https://etviafidei.com/prayers/hail-mary", "/x")).toBe(
      "https://etviafidei.com/prayers/hail-mary",
    );
    // Only etviafidei.com is shared: anything else falls back to the page's own address.
    expect(shareUrl("https://evil.example/prayers/hail-mary", "/prayers/hail-mary")).toBe(
      "https://etviafidei.com/prayers/hail-mary",
    );
  });

  it("pure: Pray this daily adds 8:00 every day (an Hour at its own time) and finds what it added", () => {
    const prayer = {
      kind: "prayer" as const,
      type: "prayer" as const,
      slug: "hail-mary",
      title: "Hail Mary",
    };
    const r = dailyReminder(prayer, [], 1_000);
    expect(r).toMatchObject({
      kind: "prayer",
      enabled: true,
      hour: 8,
      minute: 0,
      repeat: { kind: "daily" },
      prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
    });
    expect(dailyReminderFor([r], prayer)).toBe(r);
    expect(dailyReminderFor([{ ...r, enabled: false }], prayer)).toBeNull();
    expect(dailyReminderFor([r], { kind: "rosary" })).toBeNull();
    // 1.2: a novena (or a devotion) is prayed each day the same way, keeping its own type; a
    // novena and a prayer of the same name are two different things to pray.
    const novena = {
      kind: "prayer" as const,
      type: "novena" as const,
      slug: "saint-joseph",
      title: "Novena to Saint Joseph",
    };
    const n = dailyReminder(novena, [], 2_000);
    expect(n).toMatchObject({
      kind: "prayer",
      hour: 8,
      repeat: { kind: "daily" },
      prayer: { type: "novena", slug: "saint-joseph", title: "Novena to Saint Joseph" },
    });
    expect(dailyReminderFor([n], novena)).toBe(n);
    expect(dailyReminderFor([n], { ...prayer, slug: "saint-joseph" })).toBeNull();
    // A reminder stored by 1.1 (always a prayer) is found from the prayer's page.
    const v11 = { ...r, prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" } };
    expect(dailyReminderFor([v11], prayer)).toBe(v11);
    const vespers = dailyReminder({ kind: "hour", hourKey: "evening" }, []);
    expect(vespers).toMatchObject({ id: "hour-evening", kind: "hour", repeat: { kind: "daily" } });
    // An Hour already kept keeps its own time.
    const kept = { ...vespers, hour: 19, minute: 30, enabled: false };
    expect(dailyReminder({ kind: "hour", hourKey: "evening" }, [kept])).toMatchObject({
      hour: 19,
      minute: 30,
      enabled: true,
    });
  });
});
