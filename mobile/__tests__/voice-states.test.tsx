/**
 * How a control stands, as VoiceOver says it. React Native's iOS side says a role or a state that
 * iOS has no trait for in words of its own, and the framework it ships has those words in English
 * only. So on iPhone and iPad the app says them itself, in its own language, once, and gives React
 * Native nothing to say; Android keeps every role and state, which TalkBack names itself.
 */
import { act, cleanup, render, screen } from "@testing-library/react-native";
import fs from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { loadingA11y, stateInWords } from "@/a11y";
import {
  Accordion,
  AppBar,
  Box,
  Button,
  Checkbox,
  ChipGroup,
  GroupedRow,
  ListRow,
  SegmentedControl,
  Skeleton,
  Toggle,
  WeekStrip,
} from "@/components";
import { TermsCheck } from "@/components/TermsCheck";
import { MenuRows } from "@/explore/MenuRows";
import { SUPPORTED_LOCALES, translatorFor, type Locale } from "@/i18n";
import { comma } from "@/i18n/typography";
import { OnboardingButton } from "@/onboarding/OnboardingButton";
import { GroupRow } from "@/profile/Group";
import { DayBodySkeleton } from "@/screens/DayView";
import { useSettings } from "@/store/settings";

import { elements, sources } from "./support/source";

jest.mock("expo-router", () => ({
  useSegments: () => [],
  usePathname: () => "/",
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: () => undefined,
}));

type State = {
  checked?: boolean | "mixed";
  expanded?: boolean;
  busy?: boolean;
  selected?: boolean;
  disabled?: boolean;
};
type Host = {
  accessible?: boolean;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  accessibilityState?: State;
  accessibilityValue?: { text?: string };
  "aria-checked"?: unknown;
  "aria-expanded"?: unknown;
  "aria-busy"?: unknown;
};
const METRICS = {
  frame: { x: 0, y: 0, width: 402, height: 874 },
  insets: { top: 62, left: 0, right: 0, bottom: 34 },
};
const LANGUAGES: readonly Locale[] = SUPPORTED_LOCALES;
const noop = () => undefined;
const speak = (locale: Locale) => act(async () => useSettings.setState({ locale }));

/**
 * What React Native 0.88 puts before an element's own value on iOS
 * (React/Fabric/Mounting/ComponentViews/View/RCTViewComponentView.mm, accessibilityValue):
 * English, whatever the phone's language.
 */
function addedByReactNative({ accessibilityRole, accessibilityState }: Host): string[] {
  const state = accessibilityState ?? {};
  if (accessibilityRole === "switch") return [];
  return [
    accessibilityRole === "checkbox" && "checkbox",
    accessibilityRole === "radio" && "radio button",
    state.checked === true && "checked",
    state.checked === false && "unchecked",
    state.checked === "mixed" && "mixed",
    state.expanded && "expanded",
    state.busy && "busy",
  ].filter((word) => typeof word === "string");
}

/** Everything that is drawn, as React Native is given it. */
function hosts(): Host[] {
  type Node = { props: Host; children: unknown[] | null };
  const walk = (node: unknown): Host[] => {
    if (Array.isArray(node)) return node.flatMap(walk);
    if (!node || typeof node !== "object") return [];
    const { props, children } = node as Node;
    return [props, ...walk(children)];
  };
  return walk(screen.toJSON());
}
const named = (label: string) => hosts().find((h) => h.accessibilityLabel === label);

async function show(ui: ReactElement) {
  await cleanup();
  await render(<SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>);
}

async function on(os: "ios" | "android", run: () => Promise<void>) {
  const was = Platform.OS;
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  try {
    await run();
  } finally {
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
  }
}

afterEach(async () => {
  await cleanup();
  await act(async () => useSettings.setState({ locale: null }));
});

const WEEK = (
  <WeekStrip
    start="2026-12-06"
    value="2026-12-08"
    colors={{ "2026-12-08": "white" }}
    onSelect={noop}
    onWeek={noop}
  />
);
/** Every control that has a state, by what it is. */
const CONTROLS: [string, ReactElement][] = [
  ["an empty box", <Checkbox key="1" label="Fish" checked={false} onChange={noop} />],
  ["a ticked box", <Checkbox key="1" label="Fish" checked onChange={noop} />],
  [
    "a box that can only be read",
    <Checkbox key="1" label="Fish" checked disabled onChange={noop} />,
  ],
  ["a refused box", <Checkbox key="1" label="Fish" checked={false} error="Why." onChange={noop} />],
  ["the agreement's box", <TermsCheck key="1" checked={false} error="Why." onChange={noop} />],
  [
    "a toggle of choices",
    <SegmentedControl
      key="1"
      label="Look"
      value="a"
      options={[
        { key: "a", label: "Light" },
        { key: "b", label: "Dark" },
      ]}
      onChange={noop}
    />,
  ],
  [
    "filter chips",
    <ChipGroup
      key="1"
      label="Filters"
      value="a"
      options={[
        { key: "a", label: "Marian" },
        { key: "b", label: "Daily", count: 3 },
      ]}
      onChange={noop}
    />,
  ],
  ["a chosen row", <ListRow key="1" title="Row" role="radio" selected onPress={noop} />],
  ["a row not chosen", <ListRow key="1" title="Row" role="radio" onPress={noop} />],
  [
    "a chosen row of a card",
    <GroupedRow key="1" title="Row" role="radio" selected onPress={noop} />,
  ],
  ["the week", WEEK],
  ["a box that is on", <Box key="1" label="Favorite" pressed onPress={noop} />],
  ["a box that is off", <Box key="1" label="Favorite" pressed={false} onPress={noop} />],
  ["a box under way", <Box key="1" label="Favorite" pressed busy onPress={noop} />],
  ["a switch", <Toggle key="1" label="Reminder" value onChange={noop} />],
  [
    "a fold-out",
    <Accordion key="1" title="Day 1">
      {null}
    </Accordion>,
  ],
  [
    "an open fold-out",
    <Accordion key="1" title="Day 1" initiallyOpen>
      {null}
    </Accordion>,
  ],
  [
    "a fold-out that is a heading",
    <Accordion key="1" title="Day 1" role="header" initiallyOpen>
      {null}
    </Accordion>,
  ],
  ["a button under way", <Button key="1" label="Save" busy onPress={noop} />],
  ["a row under way", <GroupRow key="1" title="Log out" role="button" busy onPress={noop} />],
  [
    "a menu row under way",
    <MenuRows
      key="1"
      testIDPrefix="row"
      rows={[{ key: "out", label: "Log out", onPress: noop, busy: true }]}
    />,
  ],
  ["a first page's button under way", <OnboardingButton key="1" label="Go" busy onPress={noop} />],
  [
    "the bell",
    <AppBar key="1" mode="explore" home bell={{ open: true, unread: 2, onToggle: noop }} />,
  ],
  ["the magnifier", <AppBar key="1" mode="explore" searchSection="prayers" />],
  [
    "the bar's action under way",
    <AppBar
      key="1"
      mode="stack"
      title="A"
      headerAction={{ label: "Go", onPress: noop, busy: true }}
    />,
  ],
  ["what is still coming", <Skeleton key="1" what="Prayers" />],
  ["a day that is still coming", <DayBodySkeleton key="1" what="Today" />],
];

describe("on iPhone and iPad", () => {
  it.each(CONTROLS)("%s: nothing is left for React Native to say in English", async (_, ui) => {
    for (const locale of LANGUAGES) {
      await speak(locale);
      await show(ui);
      for (const host of hosts()) {
        expect({ locale, host, added: addedByReactNative(host) }).toEqual({
          locale,
          host,
          added: [],
        });
        for (const aria of ["aria-checked", "aria-expanded", "aria-busy"] as const) {
          if (host.accessibilityRole !== "switch") expect(host[aria]).toBeUndefined();
        }
      }
    }
  });

  it("a box: what it is and how it stands, then why it was refused, in the app's language", async () => {
    const said = async (locale: Locale, ui: ReactElement) => {
      await speak(locale);
      await show(ui);
      return named("Fish");
    };
    const off = <Checkbox label="Fish" checked={false} onChange={noop} />;
    const ticked = <Checkbox label="Fish" checked onChange={noop} />;
    const refused = <Checkbox label="Fish" checked={false} error="Why." onChange={noop} />;
    expect(await said("en", off)).toMatchObject({
      accessible: true,
      accessibilityRole: "none",
      accessibilityValue: { text: "checkbox, not checked" },
    });
    expect((await said("en", ticked))?.accessibilityValue?.text).toBe("checkbox, checked");
    expect((await said("en", refused))?.accessibilityValue?.text).toBe(
      "checkbox, not checked, Why.",
    );
    expect((await said("de", ticked))?.accessibilityValue?.text).toBe(
      translatorFor("de")("a11y.box.checked"),
    );
    // Chinese joins with its own comma.
    expect((await said("zh", refused))?.accessibilityValue?.text).toBe(
      `${translatorFor("zh")("a11y.box.unchecked")}${comma("zh")}Why.`,
    );
    const seen = new Set<string | undefined>();
    for (const locale of LANGUAGES)
      seen.add((await said(locale, ticked))?.accessibilityValue?.text);
    expect(seen.size).toBe(LANGUAGES.length);
  });

  it("one of several: the chosen one is selected, a state iOS has and names itself", async () => {
    await speak("fr");
    await show(
      <SegmentedControl
        label="Apparence"
        value="a"
        options={[
          { key: "a", label: "Clair" },
          { key: "b", label: "Sombre" },
        ]}
        onChange={noop}
      />,
    );
    expect(named("Clair")).toMatchObject({
      accessibilityRole: "button",
      accessibilityState: { selected: true },
    });
    expect(named("Sombre")).toMatchObject({
      accessibilityRole: "button",
      accessibilityState: { selected: false },
    });
    expect(named("Clair")?.accessibilityValue?.text).toBeUndefined();
    expect(named("Sombre")?.accessibilityValue?.text).toBeUndefined();
    await show(WEEK);
    const days = hosts().filter((h) => h.accessibilityState?.selected !== undefined);
    expect(days.map((d) => d.accessibilityState?.selected)).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((i) => i === 2),
    );
  });

  it("on and off, open and closed, and busy, each in the app's language; dimmed stays a state", async () => {
    for (const locale of LANGUAGES) {
      const t = translatorFor(locale);
      await speak(locale);
      const valueOf = async (ui: ReactElement, label: string) => {
        await show(ui);
        return named(label);
      };
      expect(
        (await valueOf(<Box label="Favorite" pressed onPress={noop} />, "Favorite"))
          ?.accessibilityValue,
      ).toEqual({ text: t("a11y.on") });
      expect(
        (await valueOf(<Box label="Favorite" pressed={false} onPress={noop} />, "Favorite"))
          ?.accessibilityValue,
      ).toEqual({ text: t("a11y.off") });
      expect(
        (await valueOf(<Accordion title="Day 1">{null}</Accordion>, "Day 1"))?.accessibilityValue,
      ).toEqual({ text: t("a11y.collapsed") });
      expect(
        (
          await valueOf(
            <Accordion title="Day 1" initiallyOpen>
              {null}
            </Accordion>,
            "Day 1",
          )
        )?.accessibilityValue,
      ).toEqual({ text: t("a11y.expanded") });
      expect(await valueOf(<Button label="Save" busy onPress={noop} />, "Save")).toMatchObject({
        accessibilityState: { disabled: true },
        accessibilityValue: { text: t("a11y.busy") },
      });
      // The bell: that its panel is open, then how many are unread.
      const bell = { open: true, unread: 2, onToggle: noop };
      expect(
        (
          await valueOf(<AppBar mode="explore" home bell={bell} />, t("bell.label"))
        )?.accessibilityValue?.text?.startsWith(`${t("a11y.expanded")}${comma(locale)}`),
      ).toBe(true);
    }
  });

  it("the switch keeps its state: iOS says on and off for it", async () => {
    await speak("it");
    await show(<Toggle label="Promemoria" value onChange={noop} />);
    const [host] = hosts().filter((h) => h.accessibilityRole === "switch");
    expect(host?.["aria-checked"] ?? host?.accessibilityState?.checked).toBe(true);
    expect(host?.accessibilityValue?.text).toBeUndefined();
  });
});

describe("what a control is told, part by part", () => {
  const t = translatorFor("en");
  it("only what iOS has no trait for is put into words, before the control's own value", () => {
    const told = (props: Parameters<typeof stateInWords>[0]) => stateInWords(props, t, "ios");
    expect(told({ accessibilityRole: "button" })).toBeNull();
    expect(told({ accessibilityRole: "link", accessibilityState: { selected: true } })).toBeNull();
    expect(
      told({ accessibilityRole: "button", accessibilityState: { disabled: true } }),
    ).toBeNull();
    expect(told({ accessibilityRole: "switch", "aria-checked": true })).toBeNull();
    expect(
      told({
        accessibilityRole: "button",
        accessibilityValue: { text: "3" },
        accessibilityState: { expanded: false, disabled: true },
      }),
    ).toMatchObject({
      accessibilityRole: "button",
      accessibilityState: { disabled: true },
      accessibilityValue: { text: "collapsed, 3" },
    });
    // Not busy is not said, and a value that is not words stays as it was.
    expect(
      told({
        accessibilityRole: "button",
        accessibilityState: { busy: false },
        accessibilityValue: { min: 0, max: 5, now: 2 },
      }),
    ).toMatchObject({ accessibilityValue: { min: 0, max: 5, now: 2 }, accessibilityState: {} });
    // The web's names for a state win over the other way of giving it, as in React Native.
    expect(
      told({
        accessibilityRole: "radio",
        "aria-checked": true,
        accessibilityState: { checked: false },
      }),
    ).toMatchObject({ accessibilityRole: "button", accessibilityState: { selected: true } });
  });

  it("on Android every role and state is given as it is", async () => {
    expect(
      stateInWords({ accessibilityRole: "checkbox", "aria-checked": true }, t, "android"),
    ).toBeNull();
    expect(loadingA11y("Loading", "android").accessibilityState).toEqual({ busy: true });
    await on("android", async () => {
      await show(<Checkbox label="Fish" checked onChange={noop} />);
      expect(named("Fish")).toMatchObject({
        accessibilityRole: "checkbox",
        accessibilityState: { checked: true },
      });
      expect(named("Fish")?.accessibilityValue?.text).toBeUndefined();
      await show(<ListRow title="Row" role="radio" selected onPress={noop} />);
      expect(named("Row")?.accessibilityRole).toBe("radio");
      expect(screen.getByRole("radio", { name: "Row" })).toBeChecked();
      await show(<Box label="Favorite" pressed={false} onPress={noop} />);
      expect(named("Favorite")?.accessibilityRole).toBe("togglebutton");
      expect(named("Favorite")?.accessibilityState).toMatchObject({ checked: false });
      await show(<Accordion title="Day 1">{null}</Accordion>);
      expect(screen.getByRole("button", { name: "Day 1" })).toBeCollapsed();
      expect(named("Day 1")?.accessibilityValue?.text).toBeUndefined();
    });
  });

  it("on Android what was true a moment ago is not in the name: React Native would keep it there", async () => {
    // It writes the name again for a word that comes, never for one that goes: so the words that
    // it would add are in the name the app gives, and it has none of its own.
    const told = (said: Parameters<typeof stateInWords>[0]) => stateInWords(said, t, "android");
    const row = { accessibilityRole: "button", accessibilityLabel: "Baptism" } as const;
    expect(told({ ...row, accessibilityState: { disabled: true, busy: true } })).toMatchObject({
      accessibilityLabel: "Baptism, busy",
      accessibilityState: { disabled: true },
    });
    expect(told({ ...row, accessibilityValue: { text: "Already recorded" } })).toMatchObject({
      accessibilityLabel: "Baptism, Already recorded",
      accessibilityValue: { text: undefined },
    });
    expect(told(row)).toBeNull();
    expect(told({ ...row, accessibilityRole: "adjustable", "aria-busy": false })).toBeNull();
    await on("android", async () => {
      await show(<Button label="Save" busy onPress={noop} />);
      const busy = named("Save, busy");
      expect(busy?.accessibilityState?.busy).toBeUndefined();
      expect(screen.getByRole("button", { name: "Save, busy" })).toBeDisabled();
      await show(<Button label="Save" busy={false} onPress={noop} />);
      expect(named("Save")?.accessibilityState?.busy).toBeUndefined();
    });
  });
});

describe("for every place", () => {
  const STATE = /\b(checked|expanded|busy)\b/;
  const ROLE = /["'](checkbox|radio|togglebutton)["']/;

  it("no element of React Native's own is given a role or state that it would say in English", () => {
    const wrong = sources(/\.tsx$/)
      .flatMap(elements)
      .filter(({ native, props }) => {
        if (!native) return false;
        const roles = `${props.accessibilityRole ?? ""} ${props.role ?? ""}`;
        return (
          ROLE.test(roles) ||
          STATE.test(props.accessibilityState ?? "") ||
          ["aria-checked", "aria-expanded", "aria-busy"].some((aria) => aria in props)
        );
      })
      // Focusable's own element takes what stateInWords gives it.
      .map((e) => `${e.where} <${e.tag}>`);
    expect(wrong).toEqual([]);
  });

  it("React Native still says these words itself, and nothing more (else: src/a11y/state.ts)", () => {
    const source = fs.readFileSync(
      path.join(
        path.dirname(require.resolve("react-native/package.json")),
        "React/Fabric/Mounting/ComponentViews/View/RCTViewComponentView.mm",
      ),
      "utf8",
    );
    const start = source.indexOf("- (NSString *)accessibilityValue");
    const body = source.slice(start, source.indexOf("#pragma mark", start));
    const words = [...body.matchAll(/RCTLocalizedString\(\s*"([^"]+)"/g)].map((m) => m[1]);
    expect(words).toEqual([
      "checkbox",
      "radio button",
      "checked",
      "unchecked",
      "mixed",
      "expanded",
      "busy",
    ]);
  });
});
