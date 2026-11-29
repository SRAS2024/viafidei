import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, Text as RNText } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  Accordion,
  Button,
  Card,
  ChipGroup,
  ListRow,
  LiturgicalColorBar,
  Notice,
  SegmentedControl,
  Sheet,
  Skeleton,
  Text,
  TextField,
  Toggle,
  normalizeLiturgicalColor,
  serifFamilyFor,
} from "@/components";
import { fonts } from "@/theme/tokens";

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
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
    expect(screen.getByRole("button", { name: "Save" })).toBeBusy();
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
    // The group is not one stop (its chips are); it names itself for the screen reader.
    expect(screen.getByLabelText("Filters").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByRole("radio", { name: "Marian" })).toBeChecked();
    const daily = screen.getByRole("radio", { name: "Daily, 12" });
    expect(daily).not.toBeChecked();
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
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Same as phone" }));
    expect(onChange).toHaveBeenCalledWith("system");
    for (const r of screen.getAllByRole("radio")) expect(minHeightOf(r)).toBeGreaterThanOrEqual(44);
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
    expect(header).toBeCollapsed();
    expect(screen.queryByText("The Agony in the Garden")).toBeNull();
    await fireEvent.press(header);
    expect(header).toBeExpanded();
    expect(screen.getByText("The Agony in the Garden")).toBeTruthy();
  });
});

describe("rows and cards", () => {
  it("a card is one stop with its whole sentence", async () => {
    await render(
      <Card
        title="Hail Mary"
        subtitle="Marian prayer"
        meta={["Marian", "Daily"]}
        onPress={() => undefined}
      />,
    );
    expect(
      screen.getByRole("link", { name: "Hail Mary. Marian prayer. Marian, Daily" }),
    ).toBeTruthy();
  });

  it("a radio row says it is selected", async () => {
    await render(
      <ListRow title="Latina" role="radio" selected onPress={() => undefined} lang="la" />,
    );
    const row = screen.getByRole("radio", { name: "Latina" });
    expect(row).toBeChecked();
    expect(minHeightOf(row)).toBeGreaterThanOrEqual(44);
  });
});

describe("feedback", () => {
  it("a live notice is spoken once when it appears", async () => {
    const spy = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await render(<Notice live text="You're offline." spokenText="You are offline." />);
    expect(spy).toHaveBeenCalledWith("You are offline.", { queue: true });
    spy.mockRestore();
  });

  it("the skeleton is one busy stop named after what is coming", async () => {
    await render(<Skeleton what="Prayers" testID="sk" />);
    const sk = screen.getByTestId("sk");
    expect(sk.props.accessibilityLabel).toBe("Loading Prayers");
    expect(sk).toBeBusy();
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
});

describe("liturgical colour", () => {
  it("writes the colour's name (never colour alone) and is one stop", async () => {
    await render(<LiturgicalColorBar color="green" testID="c" />);
    expect(screen.getByTestId("c").props.accessibilityLabel).toBe("Liturgical colour: Green");
    expect(screen.getByText("Green")).toBeTruthy();
  });

  it("knows the website's spellings", () => {
    expect(normalizeLiturgicalColor("Purple")).toBe("violet");
    expect(normalizeLiturgicalColor("rose")).toBe("rose");
    expect(normalizeLiturgicalColor("teal")).toBe("unknown");
  });
});

describe("type", () => {
  it("Greek text is set in the Greek-capable Garamond; other text in Cormorant", () => {
    expect(serifFamilyFor("Κύριε ἐλέησον")).toBe(fonts.serifGreek);
    expect(serifFamilyFor("Kyrie eleison")).toBe(fonts.serif);
  });

  it("reading text uses Cormorant 500 with lining figures and carries its language", async () => {
    await render(
      <Text variant="prayer" lang="la">
        Ave Maria
      </Text>,
    );
    const t = screen.getByText("Ave Maria");
    const style = StyleSheet.flatten(t.props.style);
    expect(style.fontFamily).toBe(fonts.serif);
    expect(style.fontVariant).toContain("lining-nums");
    expect(t.props.accessibilityLanguage).toBe("la");
  });
});
