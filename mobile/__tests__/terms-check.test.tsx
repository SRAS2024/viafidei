/**
 * The one agreement control (1.4, design D7; src/components/TermsCheck.tsx): an empty box and
 * one sentence, "I Agree with Terms & Conditions", in two stops for a screen reader: the box,
 * named by the whole sentence, and the underlined link to the app's own page.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { useState } from "react";
import { Platform, StyleSheet } from "react-native";

import { TermsCheck, termsSentence } from "@/components/TermsCheck";
import { translate, type Locale, type MessageKey, type Translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { useSettings } from "@/store/settings";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));

const MISSING = "Check this box to continue.";
const tIn = (locale: Locale): Translate =>
  Object.assign((key: MessageKey) => translate(locale, key), { locale, speechLanguage: locale });
const speak = (locale: Locale | null) => act(async () => useSettings.setState({ locale }));

function Held({ error }: { error?: string | null }) {
  const [checked, setChecked] = useState(false);
  return <TermsCheck checked={checked} onChange={setChecked} error={checked ? null : error} />;
}

const styleOf = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

beforeEach(async () => {
  mockRouter.push.mockClear();
  await speak(null);
});

describe("the one agreement control", () => {
  it("starts empty: one box with the owner's words as its name, and the link beside it", async () => {
    await render(<Held />);
    const box = screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" });
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    const link = screen.getByRole("link", { name: "Terms & Conditions" });
    expect(screen.getAllByRole("link")).toHaveLength(1);
    // Two stops side by side: a link inside the box would be pressed instead of it.
    expect(within(box).queryByTestId("terms-link")).toBeNull();
    expect(within(link).queryByTestId("check-agreement")).toBeNull();
    // The link is underlined; nothing else is drawn (no point, no note, no second box).
    expect(styleOf(screen.getByText("Terms & Conditions")).textDecorationLine).toBe("underline");
    expect(screen.getByTestId("terms-check")).toHaveTextContent("I Agree withTerms & Conditions");
  });

  it("pressing the box ticks it and unticks it; the link only opens the app's page", async () => {
    await render(<Held />);
    await fireEvent.press(screen.getByTestId("check-agreement"));
    expect(screen.getByTestId("check-agreement").props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("terms-link"));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith("/account/terms");
    expect(screen.getByTestId("check-agreement").props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(screen.getByTestId("check-agreement"));
    expect(screen.getByTestId("check-agreement").props.accessibilityState).toMatchObject({
      checked: false,
    });
  });

  it("while the answer is on its way neither the box nor the link does anything, and both say so", async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<TermsCheck checked busy onChange={onChange} />);
    for (const id of ["check-agreement", "terms-link"]) {
      const stop = screen.getByTestId(id);
      expect(stop.props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(stop);
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    // Still checked, and still said to be.
    expect(screen.getByTestId("check-agreement").props.accessibilityState).toMatchObject({
      checked: true,
    });
    await rerender(<TermsCheck checked onChange={onChange} />);
    await fireEvent.press(screen.getByTestId("check-agreement"));
    expect(onChange.mock.calls).toEqual([[false]]);
  });

  it("both stops are full targets, on iOS and on Android", async () => {
    await render(<Held />);
    for (const id of ["check-agreement", "terms-link"]) {
      expect(styleOf(screen.getByTestId(id)).minHeight).toBeGreaterThanOrEqual(44);
      expect(styleOf(screen.getByTestId(id)).minWidth).toBeGreaterThanOrEqual(44);
    }
  });

  it("an empty box says why: spoken with the box (a value on iOS), drawn under it once", async () => {
    await render(<Held error={MISSING} />);
    const box = screen.getByTestId("check-agreement");
    expect(box.props.accessibilityLabel).toBe("I Agree with Terms & Conditions");
    expect(box.props.accessibilityValue).toMatchObject({ text: MISSING });
    const drawn = screen.getByTestId("check-agreement-error", { includeHiddenElements: true });
    expect(drawn).toHaveTextContent(MISSING);
    // Seen, and never a second stop that says the same.
    expect(drawn.props.accessibilityElementsHidden).toBe(true);
    expect(drawn.props.importantForAccessibility).toBe("no");
    await fireEvent.press(box);
    expect(
      screen.queryByTestId("check-agreement-error", { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId("check-agreement").props.accessibilityValue?.text).toBeUndefined();
  });

  it("on Android the reason is part of the box's name", async () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    try {
      await render(<Held error={MISSING} />);
      expect(screen.getByTestId("check-agreement").props.accessibilityLabel).toBe(
        `I Agree with Terms & Conditions. ${MISSING}`,
      );
    } finally {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });
});

describe("the sentence in every language", () => {
  it.each([...SUPPORTED_LOCALES])(
    "%s: the box's name is the drawn sentence, the link is the terms' own words in it",
    async (locale) => {
      const t = tIn(locale);
      await speak(locale);
      await render(<Held />);
      const name = screen.getByTestId("check-agreement").props.accessibilityLabel as string;
      expect(name).toBe(termsSentence(t));
      expect(name).toBe(name.trim());
      const link = screen.getByTestId("terms-link").props.accessibilityLabel as string;
      expect(link).toBe(t("agree.link"));
      expect(name).toContain(link);
      // What is drawn, letter for letter, is what is spoken.
      const drawn = (screen.getByTestId("terms-check") as unknown as { children: unknown[] })
        .children;
      const letters = (n: unknown): string =>
        typeof n === "string"
          ? n
          : ((n as { children?: unknown[] }).children ?? []).map(letters).join("");
      expect(drawn.map(letters).join("").replace(/\s/g, "")).toBe(name.replace(/\s/g, ""));
    },
  );

  it("German ends after the link: those words press the box too, and are no stop of their own", async () => {
    await speak("de");
    await render(<Held />);
    expect(screen.getByTestId("check-agreement").props.accessibilityLabel).toBe(
      "Ich stimme den Allgemeinen Geschäftsbedingungen zu",
    );
    const end = screen.getByText("zu", { includeHiddenElements: true });
    expect(screen.queryByText("zu")).toBeNull();
    await fireEvent.press(end);
    expect(screen.getByTestId("check-agreement").props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it("Korean opens with the link: the box alone is its whole target, and the link keeps one too", async () => {
    await speak("ko");
    await render(<Held />);
    expect(screen.getByTestId("check-agreement").props.accessibilityLabel).toBe(
      "약관에 동의합니다",
    );
    expect(styleOf(screen.getByTestId("check-agreement")).minWidth).toBeGreaterThanOrEqual(44);
    const link = styleOf(screen.getByTestId("terms-link"));
    expect(link.minWidth).toBeGreaterThanOrEqual(44);
    expect(link.alignItems).toBe("flex-end");
  });

  it("a word too wide for the line is never cut in two (the largest German text)", async () => {
    await speak("de");
    await render(<Held />);
    await fireEvent(screen.getByText("Allgemeinen Geschäftsbedingungen"), "textLayout", {
      nativeEvent: { lines: [{ text: "Allgemeinen Geschäftsbedin" }, { text: "gungen" }] },
    });
    const words = within(screen.getByTestId("terms-link"));
    expect(words.getByText("Allgemeinen")).toBeTruthy();
    const long = words.getByText("Geschäftsbedingungen");
    expect(long.props.numberOfLines).toBe(1);
    expect(long.props.adjustsFontSizeToFit).toBe(true);
    expect(styleOf(long).textDecorationLine).toBe("underline");
    // It starts where the sentence does, not in the middle of the line.
    expect(styleOf(words.getByTestId("whole-words")).justifyContent).toBe("flex-start");
  });
});
