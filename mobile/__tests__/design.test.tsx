/**
 * The design pass (2026-12-05): the website's rules the app now follows in its shared parts,
 * so every screen gets them at once. Each test fails on the code before the pass.
 */
import { render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Dimensions, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  Accordion,
  Button,
  ButtonRow,
  EmptyState,
  Eyebrow,
  eyebrowKind,
  FormPanel,
  IconButton,
  Labelled,
  lineHeightFor,
  ListRow,
  Notice,
  Paper,
  Screen,
  SegmentedControl,
  Sheet,
  Skeleton,
  Text,
  TextActions,
  TextField,
  Toggle,
} from "@/components";
import { contrastRatio } from "@/theme/contrast";
import { dark, fonts, light, size, type } from "@/theme/tokens";

import { stands } from "./support/reader";

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => [],
    useRouter: () => ({
      push: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      canGoBack: () => false,
    }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const styleOf = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) ?? {};
const flat = (s: unknown) => StyleSheet.flatten(s as never) ?? {};
const hidden = { includeHiddenElements: true } as const;

/** The phone's text size (React Native's test setup starts at 2, the largest sizes). */
function textSize(fontScale: number) {
  const window = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
}
beforeEach(() => textSize(1));

describe("the website's eyebrow rule", () => {
  it("spaced capitals for a word or two, sentence case past 24 characters", () => {
    expect(eyebrowKind("Rosary")).toBe("capitals");
    expect(eyebrowKind("Bishop · Doctor of Church")).toBe("sentence"); // 25
    expect(eyebrowKind("Roman calendar for the United States")).toBe("sentence");
  });

  it("draws a short label in capitals, a long one as written, both read as written", async () => {
    await render(
      <>
        <Eyebrow testID="short">Cathedral</Eyebrow>
        <Eyebrow testID="long">Roman calendar for the United States</Eyebrow>
      </>,
    );
    const short = screen.getByTestId("short");
    const long = screen.getByTestId("long");
    expect(flat(short.props.style).textTransform).toBe("uppercase");
    expect(flat(long.props.style).textTransform).toBeUndefined();
    expect(flat(long.props.style).fontSize).toBe(type.eyebrowLong.size);
    // The words themselves are never changed (the screen reader never spells out capitals).
    expect(short.props.children).toBe("Cathedral");
  });
});

describe("buttons", () => {
  it("a quiet button is the website's text action: sentence case in the link colour", async () => {
    await render(
      <Button variant="quiet" label="Forgot password?" onPress={jest.fn()} testID="q" />,
    );
    const label = screen.getByText("Forgot password?");
    expect(flat(label.props.style).textTransform).toBeUndefined();
    expect(flat(label.props.style).color).toBe(light.link);
    expect(flat(label.props.style).fontSize).toBe(type.action.size);
  });

  it("danger is the website's red, with white words at 4.5:1 in both themes", async () => {
    await render(<Button variant="danger" label="Delete account" onPress={jest.fn()} testID="d" />);
    const style = styleOf(screen.getByTestId("d"));
    expect(style.backgroundColor).toBe(light.destructive);
    expect(contrastRatio(light.onAccent, light.destructive)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark.onAccent, dark.destructive)).toBeGreaterThanOrEqual(4.5);
  });

  it("every outlined and filled button has the same 1 pt edge, so all are the same height", async () => {
    await render(
      <>
        <Button label="A" onPress={jest.fn()} testID="p" />
        <Button variant="secondary" label="B" onPress={jest.fn()} testID="s" />
      </>,
    );
    expect(styleOf(screen.getByTestId("p")).borderWidth).toBe(1);
    expect(styleOf(screen.getByTestId("s")).borderWidth).toBe(1);
  });

  it("a row shares its width equally, two to a line, an odd last one alone", async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ButtonRow testID="row">
          <Button variant="secondary" label="Share" onPress={jest.fn()} testID="b1" />
          <Button variant="secondary" label="Download" onPress={jest.fn()} testID="b2" />
          <Button variant="secondary" label="Favorite" onPress={jest.fn()} testID="b3" />
        </ButtonRow>
      </SafeAreaProvider>,
    );
    const row = screen.getByTestId("row");
    const lines = (row.children as unknown as { props: { children: unknown[] } }[]).length;
    expect(lines).toBe(2);
    // Each button fills its slot (equal widths, equal heights).
    for (const id of ["b1", "b2", "b3"]) {
      const s = styleOf(screen.getByTestId(id));
      expect(s.alignSelf).toBe("stretch");
      expect(s.flexGrow).toBe(1);
    }
  });

  it.each([
    ["a label too long for half the width (Polish)", 1, "Ustaw przypomnienie"],
    ["Android's 1.3 text size", 1.3, "Ulubione"],
  ])("%s: the buttons stack, so no word breaks in the middle", async (_name, scale, label) => {
    textSize(scale);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ButtonRow testID="row">
          <Button variant="secondary" label="Udostępnij" onPress={jest.fn()} />
          <Button variant="secondary" label={label} onPress={jest.fn()} testID="long" />
        </ButtonRow>
      </SafeAreaProvider>,
    );
    const row = screen.getByTestId("row");
    expect((row.children as unknown[]).length).toBe(2);
    // 1.3.1: no word is ever cut, not even with a hyphen (Android): the label watches its own
    // lines and draws its words whole where one would break (wholeWords.tsx).
    expect(screen.getByText(label).props.android_hyphenationFrequency).toBeUndefined();
    expect(screen.getByText(label).props.onTextLayout).toEqual(expect.any(Function));
  });

  it("with large text the buttons stack, one to a line", async () => {
    textSize(2);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ButtonRow testID="row">
          <Button variant="secondary" label="Share" onPress={jest.fn()} />
          <Button variant="secondary" label="Favorite" onPress={jest.fn()} />
        </ButtonRow>
      </SafeAreaProvider>,
    );
    expect((screen.getByTestId("row").children as unknown[]).length).toBe(2);
  });

  it("an icon button is a named 44 pt square", async () => {
    await render(
      <IconButton icon="chevronLeft" label="Previous day" onPress={jest.fn()} testID="i" />,
    );
    const el = screen.getByRole("button", { name: "Previous day" });
    expect(styleOf(el).width).toBeGreaterThanOrEqual(44);
    expect(styleOf(el).height).toBeGreaterThanOrEqual(44);
  });
});

describe("rows, labels and choices", () => {
  it("a list row's name is set at the website's link-row size", async () => {
    await render(<ListRow title="Litanies" onPress={jest.fn()} />);
    expect(flat(screen.getByText("Litanies").props.style).fontSize).toBe(type.rowTitle.size);
  });

  it("a chosen row shows a drawn tick, not a text glyph", async () => {
    await render(<ListRow title="English" role="radio" selected onPress={jest.fn()} />);
    expect(screen.queryByText("✓")).toBeNull();
    expect(stands(screen.getByRole("button", { name: "English" }))).toEqual({ selected: true });
  });

  it("segments are choices: sentence case, as the website's chips", async () => {
    await render(
      <SegmentedControl
        label="Appearance"
        value="system"
        onChange={jest.fn()}
        options={[
          { key: "light", label: "Light" },
          { key: "system", label: "Same as phone" },
        ]}
      />,
    );
    expect(flat(screen.getByText("Same as phone").props.style).textTransform).toBeUndefined();
  });

  it("a field's name is the website's label (Inter 500, 14, sentence case), not read twice", async () => {
    await render(<TextField label="Email" value="" onChangeText={jest.fn()} />);
    const drawn = screen.getByText("Email", hidden);
    expect(flat(drawn.props.style).fontSize).toBe(type.fieldLabel.size);
    expect(flat(drawn.props.style).textTransform).toBeUndefined();
    expect(drawn.props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByLabelText("Email")).toBeTruthy();
  });

  it("an action on the label's line comes after the field for the screen reader", async () => {
    await render(
      <TextField
        label="Password"
        value=""
        onChangeText={jest.fn()}
        testID="pw"
        labelAction={<Button variant="quiet" label="Show password" onPress={jest.fn()} />}
      />,
    );
    const field = screen.getByTestId("pw");
    const action = screen.getByRole("button", { name: "Show password" });
    // Tree order is the reading order: the field first, the action next.
    const order: string[] = [];
    const walk = (n: {
      props?: { testID?: string; accessibilityLabel?: string };
      children?: unknown[];
    }) => {
      if (n === field || n === action) order.push(n === field ? "field" : "action");
      for (const c of (n.children ?? []) as never[]) if (typeof c === "object") walk(c);
    };
    walk(screen.root as never);
    expect(order).toEqual(["field", "action"]);
  });

  it("a group of choices has its name close above it, and it is heard (voice-groups.test)", async () => {
    await render(
      <Labelled label="Speed" testID="speed">
        <View testID="ctl" />
      </Labelled>,
    );
    expect(screen.getByText("Speed").props.accessibilityElementsHidden).toBeUndefined();
    expect(styleOf(screen.getByTestId("speed")).gap).toBe(6);
  });

  it("a switch's off track holds 3:1 against the page in both themes", () => {
    expect(contrastRatio(light.switchTrackOff, light.paper)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(dark.switchTrackOff, dark.paper)).toBeGreaterThanOrEqual(3);
  });

  it("the switch row stays one stop that says its state", async () => {
    await render(<Toggle label="Daily reading reminder" value={false} onChange={jest.fn()} />);
    const sw = screen.getByRole("switch", { name: "Daily reading reminder" });
    expect(stands(sw)).toMatchObject({ checked: false });
  });
});

describe("disclosure cards", () => {
  it("a novena day reads 'Day 1: …' with the eyebrow drawn over the title", async () => {
    await render(
      <Accordion title="All mankind, especially sinners" eyebrow="Day 1" testID="d1">
        <View />
      </Accordion>,
    );
    const trigger = screen.getByTestId("d1");
    expect(trigger.props.accessibilityLabel).toBe("Day 1: All mankind, especially sinners");
    expect(stands(trigger)).toMatchObject({ expanded: false });
  });

  it("is drawn as a card: the website's fill, hairline edge and 3 pt corners (1.2)", async () => {
    await render(
      <Accordion title="Hail Mary" testID="h">
        <View />
      </Accordion>,
    );
    const s = styleOf(screen.getByTestId("h-card"));
    expect(s.borderWidth).toBe(1);
    expect(s.borderRadius).toBe(3);
    expect(s.backgroundColor).toBe(light.surfaceCard);
  });
});

describe("loading shapes", () => {
  it("a skeleton line is as tall as the real line it stands for, at every text size", () => {
    expect(lineHeightFor("rowTitle", 1)).toBe(Math.round(20 * 1.3));
    expect(lineHeightFor("body", 2)).toBe(Math.round(19 * 2 * 1.62));
    // Capped roles stop where the text stops.
    expect(lineHeightFor("pageTitle", 3)).toBe(Math.round(36 * 2 * 1.16));
  });

  it("a prayer page loads in a prayer's shape: one busy stop, chips then lines", async () => {
    await render(<Skeleton what="Hail Mary" layout="prayer" rows={4} testID="sk" />);
    const sk = screen.getByTestId("sk");
    expect(sk.props.accessibilityRole).toBe("progressbar");
    expect(sk.props.accessibilityLabel).toBe("Loading Hail Mary");
    expect(screen.queryByText("Hail Mary")).toBeNull();
  });

  it("a list skeleton row is at least a real row tall", () => {
    const row = 12 + lineHeightFor("rowTitle") + 2 + lineHeightFor("meta") + 12;
    expect(row).toBeGreaterThanOrEqual(size.linkRow);
  });
});

describe("italic", () => {
  it("on iOS an italic line also says italic, so the italic face is the one drawn", async () => {
    await render(
      <Text variant="lede" italic>
        Saturday, December 5, 2026
      </Text>,
    );
    const style = flat(screen.getByText("Saturday, December 5, 2026").props.style);
    expect(style.fontFamily).toBe(fonts.serifItalic);
    expect(style.fontStyle).toBe("italic");
  });
});

describe("long lists", () => {
  it("a list's whole first page (30 rows) is drawn, so the screen reader finds every row", async () => {
    const rows = Array.from({ length: 30 }, (_, i) => `Row ${i + 1}`);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen<string>
          header="none"
          title="Saints"
          list={{
            data: rows,
            keyExtractor: (r) => r,
            renderItem: (r) => <ListRow title={r} onPress={jest.fn()} />,
          }}
        />
      </SafeAreaProvider>,
    );
    expect(screen.getByRole("header", { name: "Saints" })).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(30);
  });
});

describe("empty pages and forms", () => {
  it("an empty list says so, centred under the website's short rule", async () => {
    await render(<EmptyState text="Nothing yet." testID="e" />);
    expect(flat(screen.getByText("Nothing yet.").props.style).textAlign).toBe("center");
  });

  it("a form sits on a card (the website's fill and 3 pt corners, 1.2)", async () => {
    await render(
      <FormPanel testID="f">
        <View />
      </FormPanel>,
    );
    const s = styleOf(screen.getByTestId("f"));
    expect(s.backgroundColor).toBe(light.surfaceCard);
    expect(s.borderRadius).toBe(3);
  });

  it("two text actions sit at the two ends of one line", async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TextActions testID="ta">
          <Button variant="quiet" label="Forgot password?" onPress={jest.fn()} />
          <Button variant="quiet" label="Create account" onPress={jest.fn()} />
        </TextActions>
      </SafeAreaProvider>,
    );
    expect(styleOf(screen.getByTestId("ta")).justifyContent).toBe("space-between");
  });

  it("two text actions too long for one line stand one under the other, never past the edge", async () => {
    const drawn = async (first: string, second: string) => {
      const { unmount } = await render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <TextActions testID="ta">
            <Button variant="quiet" label={first} onPress={jest.fn()} />
            <Button variant="quiet" label={second} onPress={jest.fn()} />
          </TextActions>
        </SafeAreaProvider>,
      );
      const { flexDirection, alignItems } = styleOf(screen.getByTestId("ta"));
      await unmount();
      return { flexDirection, alignItems };
    };
    const window = jest.spyOn(Dimensions, "get");
    try {
      for (const width of [375, 411]) {
        window.mockReturnValue({ width, height: 900, scale: 3, fontScale: 1 });
        // The page of new Terms on a 411 dp phone: the second ended outside the screen.
        expect(
          await drawn("Not now (logs out of the account)", "Delete my account instead"),
        ).toEqual({ flexDirection: undefined, alignItems: "center" });
        for (const [a, b] of [
          ["Forgot password?", "Create account"],
          ["Passwort vergessen?", "Konto erstellen"],
        ] as const) {
          expect((await drawn(a, b)).flexDirection).toBe("row");
        }
      }
      window.mockReturnValue({ width: 1280, height: 800, scale: 2, fontScale: 1 });
      expect(
        (await drawn("Not now (logs out of the account)", "Delete my account instead"))
          .flexDirection,
      ).toBe("row");
    } finally {
      window.mockRestore();
    }
  });

  it("a notice's bar is the link colour (the light blue in dark), its words Inter", async () => {
    await render(<Notice text="Saved." testID="n" />);
    expect(styleOf(screen.getByTestId("n")).borderLeftColor).toBe(light.link);
    expect(contrastRatio(dark.link, dark.paperWarm)).toBeGreaterThanOrEqual(3);
    expect(flat(screen.getByText("Saved.").props.style).fontSize).toBe(type.meta.size);
  });
});

describe("the paper", () => {
  it("is drawn anew for the page as it is: a turned iPad's shading ends where the page does", async () => {
    await render(<Paper />);
    // Stretched over whatever the page is by now.
    const drawing = JSON.stringify(screen.toJSON());
    expect(drawing).toMatch(/"align":"none"[^}]*"vbHeight":100|"vbHeight":100[^}]*"align":"none"/);
    expect(drawing).toMatch(/"width":"?100"?[,}]/);
  });

  it("no drawn shape has a size in per cent: it would keep the size of its first drawing", () => {
    const root = path.join(__dirname, "..");
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
        const file = path.join(dir, f.name);
        if (f.isDirectory()) return files(file);
        return f.name.endsWith(".tsx") ? [file] : [];
      });
    const inPerCent = [...files(path.join(root, "src")), ...files(path.join(root, "app"))].filter(
      (file) =>
        /<(?:Rect|Circle|Ellipse|Line|Use|Path|Polygon|Polyline|G)\b[^>]*=(?:"|\{["'`])[\d.]+%/.test(
          readFileSync(file, "utf8"),
        ),
    );
    expect(inPerCent).toEqual([]);
  });
});

describe("wide screens (iPad, tablets)", () => {
  const IPAD = {
    frame: { x: 0, y: 0, width: 1032, height: 1376 },
    insets: { top: 24, left: 0, right: 0, bottom: 20 },
  };
  const column = { width: "100%", maxWidth: 736, alignSelf: "center" };
  const scrollers = () => screen.container.queryAll((n) => n.type === "RCTScrollView");

  it("a page keeps the website's 736 pt column, centred, so its lines stay readable", async () => {
    await render(
      <SafeAreaProvider initialMetrics={IPAD}>
        <Screen header="none" title="Today" lede="The day in the Church.">
          <Text>Saturday of the 1st Week of Advent</Text>
        </Screen>
      </SafeAreaProvider>,
    );
    expect(scrollers()).toHaveLength(1);
    expect(flat(scrollers()[0].props.contentContainerStyle)).toMatchObject(column);
  });

  it("a long list keeps the same column", async () => {
    await render(
      <SafeAreaProvider initialMetrics={IPAD}>
        <Screen<string>
          header="none"
          title="Saints"
          list={{
            data: ["Saint Nicholas", "Saint Lucy"],
            keyExtractor: (r) => r,
            renderItem: (r) => <ListRow title={r} onPress={jest.fn()} />,
          }}
        />
      </SafeAreaProvider>,
    );
    expect(flat(scrollers()[0].props.contentContainerStyle)).toMatchObject(column);
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("a sheet rises in the same column", async () => {
    await render(
      <SafeAreaProvider initialMetrics={IPAD}>
        <Sheet visible title="Language" onClose={jest.fn()} testID="sheet">
          <Text>English</Text>
        </Sheet>
      </SafeAreaProvider>,
    );
    expect(styleOf(screen.getByTestId("sheet"))).toMatchObject(column);
  });
});
