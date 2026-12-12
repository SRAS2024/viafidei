/**
 * The sign-up's birth field (1.4, design D7): one field that opens the system's wheel in a sheet,
 * and one value for the form, a month and a year, or none yet. The whole form is in
 * sign-up.test.tsx; the wheel and its native sides in month-year-wheel.test.tsx.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { createRef, useState, type Component } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  type ModalProps,
  type PanResponderCallbacks,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";
import { BirthDateField, birthText, monthNames, type BirthDate } from "@/components";
import { forgetFormats } from "@/i18n/format";
import { useSettings } from "@/store/settings";

const idOf = (node: unknown) => (node as { props: { testID?: string } } | null)?.props.testID;

/** A form that keeps what the field tells it, as sign-up does, and can let go of it. */
function Form({
  onChange,
  fieldRef,
  error,
  first = null,
}: {
  onChange: (v: BirthDate) => void;
  fieldRef?: React.Ref<ViewRef>;
  error?: string | null;
  first?: BirthDate | null;
}) {
  const [value, setValue] = useState<BirthDate | null>(first);
  return (
    <>
      <BirthDateField
        ref={fieldRef}
        value={value}
        error={error}
        onChange={(v) => {
          onChange(v);
          setValue(v);
        }}
      />
      <Pressable testID="form-clear" onPress={() => setValue(null)} />
    </>
  );
}
const inApp = (el: React.ReactElement) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}
  >
    {el}
  </SafeAreaProvider>
);

const field = () => screen.getByTestId("sign-up-birth");
const sheet = () => screen.queryByTestId("sign-up-birth-sheet");
const wheel = () => screen.getByTestId("sign-up-birth-wheel");
/** Where the wheel was put when it opened. */
const stands = () => ({ month: wheel().props.month, year: wheel().props.year });
const open = () => act(async () => fireEvent.press(field()));
const spin = (month: number, year: number) =>
  act(async () => fireEvent(wheel(), "pick", { nativeEvent: { month, year } }));
const done = () => act(async () => fireEvent.press(screen.getByRole("button", { name: "Done" })));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 12, 12, 0) });
  await act(async () => useSettings.setState({ locale: null, appearance: "light" }));
});
afterEach(async () => {
  await act(async () => useSettings.setState({ locale: null }));
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("the field", () => {
  it("is one button that says its name and its value", async () => {
    await render(inApp(<Form onChange={jest.fn()} />));
    expect(screen.getAllByRole("button")).toEqual([field()]);
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, Not chosen");
    expect(within(field()).getByText("Not chosen")).toBeTruthy();
    expect(field().props.accessibilityHint).toBe(
      "Used only to confirm your age. It is not saved. Opens the month and year picker.",
    );
    expect(screen.getByTestId("birth-date-hint")).toHaveTextContent(
      "Used only to confirm your age. It is not saved.",
    );
  });

  it("shows what the form holds, and nothing once the form lets go of it", async () => {
    await render(inApp(<Form onChange={jest.fn()} first={{ month: 1, year: 2001 }} />));
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, January 2001");
    expect(within(field()).getByText("January 2001")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("form-clear"));
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, Not chosen");
  });

  it("keeps the words of the date whole at the largest text", async () => {
    await render(inApp(<Form onChange={jest.fn()} first={{ month: 9, year: 1990 }} />));
    expect(screen.queryByTestId("whole-words")).toBeNull();
    await fireEvent(screen.getByText("September 1990"), "textLayout", {
      nativeEvent: { lines: [{ text: "Septembe" }, { text: "r 1990" }] },
    });
    expect(screen.getByTestId("whole-words")).toBeTruthy();
    expect(screen.getByText("September").props).toMatchObject({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
    });
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, September 1990");
  });

  it("its ref is the field itself, so the form can put the screen reader there", async () => {
    const ref = createRef<ViewRef>();
    await render(inApp(<Form onChange={jest.fn()} fieldRef={ref} />));
    expect(idOf(ref.current)).toBe("sign-up-birth");
  });

  it("an error is drawn in the hint's place and spoken with the name, once", async () => {
    const error = "Please choose the month and the year you were born.";
    const { rerender } = await render(inApp(<Form onChange={jest.fn()} />));
    expect(screen.queryByTestId("sign-up-birth-error")).toBeNull();
    await rerender(inApp(<Form onChange={jest.fn()} error={error} />));
    expect(screen.getByTestId("sign-up-birth-error")).toHaveTextContent(error);
    expect(screen.queryByTestId("birth-date-hint")).toBeNull();
    expect(field().props.accessibilityLabel).toBe(`Month and year of birth, Not chosen, ${error}`);
    // The help text is still there for the reader, and the drawn line is no stop of its own.
    expect(field().props.accessibilityHint).toContain("It is not saved.");
    expect(screen.queryByText(error)).toBeNull();
  });
});

describe("the wheel in its sheet", () => {
  it("opens on this month and this year under the field's own name, the keyboard away", async () => {
    let sheetAtFirst: boolean | null = null;
    jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {
      sheetAtFirst ??= sheet() !== null;
    });
    await render(inApp(<Form onChange={jest.fn()} />));
    expect(sheet()).toBeNull();
    await open();
    // Before the sheet: iOS would hand the keyboard back over the form when the sheet closes.
    expect(sheetAtFirst).toBe(false);
    const inside = within(sheet()!);
    expect(inside.getByRole("header", { name: "Month and year of birth" })).toBeTruthy();
    expect(inside.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual(["Done"]);
    expect(stands()).toEqual({ month: 12, year: 2026 });
  });

  it("has the twelve months, and every year from 1900 to this one in order", async () => {
    await render(inApp(<Form onChange={jest.fn()} />));
    await open();
    const { months, years, firstYear, yearFirst } = wheel().props;
    expect(months).toEqual(monthNames("en"));
    expect(firstYear).toBe(1900);
    expect(years).toEqual(Array.from({ length: 127 }, (_, i) => String(1900 + i)));
    expect(yearFirst).toBe(false);
    expect(wheel().props).toMatchObject({
      monthLabel: "Month",
      yearLabel: "Year",
      earlierLabel: "10 years earlier",
      laterLabel: "10 years later",
      monthId: "sign-up-birth-wheel-month",
      yearId: "sign-up-birth-wheel-year",
    });
  });

  it("the form hears the choice once, when Done is pressed, not while the wheel turns", async () => {
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await spin(12, 2000);
    await spin(12, 1990);
    await spin(5, 1990);
    expect(onChange).not.toHaveBeenCalled();
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, Not chosen");
    await done();
    expect(onChange.mock.calls).toEqual([[{ month: 5, year: 1990 }]]);
    expect(sheet()).toBeNull();
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, May 1990");
  });

  it("a wheel nobody turned changes nothing: not chosen stays not chosen", async () => {
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await done();
    expect(onChange).not.toHaveBeenCalled();
    expect(field().props.accessibilityLabel).toBe("Month and year of birth, Not chosen");
  });

  it("turned and turned back to this month is a choice too", async () => {
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await spin(11, 2026);
    await spin(12, 2026);
    await done();
    expect(onChange.mock.calls).toEqual([[{ month: 12, year: 2026 }]]);
  });

  it("opens again on the choice, and tells the form only when it became another", async () => {
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} first={{ month: 5, year: 1990 }} />));
    await open();
    expect(stands()).toEqual({ month: 5, year: 1990 });
    await spin(5, 1991);
    await spin(5, 1990);
    await done();
    expect(onChange).not.toHaveBeenCalled();
    await open();
    await spin(6, 1990);
    await done();
    expect(onChange.mock.calls).toEqual([[{ month: 6, year: 1990 }]]);
    await open();
    expect(stands()).toEqual({ month: 6, year: 1990 });
  });

  it("once the form has let go of the choice it opens on this month again", async () => {
    await render(inApp(<Form onChange={jest.fn()} first={{ month: 5, year: 1990 }} />));
    await fireEvent.press(screen.getByTestId("form-clear"));
    await open();
    expect(stands()).toEqual({ month: 12, year: 2026 });
  });
});

describe("the other ways out give the choice too", () => {
  const escape = () => sheet()!.props.onAccessibilityEscape() as void;
  const back = () => {
    let modal = sheet()!.parent;
    while (modal && !modal.props.onRequestClose) modal = modal.parent;
    (modal!.props.onRequestClose as () => void)();
  };

  it.each([
    ["the escape gesture", escape],
    ["Android's Back", back],
  ])("%s", async (_name, leave) => {
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await spin(5, 1990);
    await act(async () => leave());
    expect(onChange.mock.calls).toEqual([[{ month: 5, year: 1990 }]]);
    expect(sheet()).toBeNull();
  });

  it("a pull down on the grabber", async () => {
    // The gesture's own callbacks, as the sheet gave them to React Native.
    const pulls: PanResponderCallbacks[] = [];
    const create = PanResponder.create;
    jest.spyOn(PanResponder, "create").mockImplementation((config) => {
      pulls.push(config);
      return create(config);
    });
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await spin(5, 1990);
    const pulled = { dy: 120, vy: 0.2 } as Parameters<
      NonNullable<PanResponderCallbacks["onPanResponderRelease"]>
    >[1];
    const event = {} as Parameters<NonNullable<PanResponderCallbacks["onPanResponderRelease"]>>[0];
    await act(async () => void pulls.at(-1)!.onPanResponderRelease!(event, pulled));
    expect(onChange.mock.calls).toEqual([[{ month: 5, year: 1990 }]]);
    expect(sheet()).toBeNull();
  });

  it("closed twice in one moment, it is one choice", async () => {
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await spin(5, 1990);
    await act(async () => {
      escape();
      escape();
    });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("Done pressed again as the sheet fades away, the wheel still rolling: the first is the choice", async () => {
    // On iOS the Modal keeps the sheet's content on the page until it has faded away.
    jest.spyOn(Modal.prototype, "render").mockImplementation(function (
      this: Component<ModalProps>,
    ) {
      return <>{this.props.children}</>;
    });
    const onChange = jest.fn();
    await render(inApp(<Form onChange={onChange} />));
    await open();
    await spin(5, 1990);
    await done();
    await spin(5, 1988);
    await done();
    expect(onChange.mock.calls).toEqual([[{ month: 5, year: 1990 }]]);
    // Opened again, it counts afresh.
    await open();
    expect(stands()).toEqual({ month: 5, year: 1990 });
    await spin(6, 1991);
    await done();
    expect(onChange).toHaveBeenLastCalledWith({ month: 6, year: 1991 });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["ios", "once the sheet has gone: the system puts it somewhere itself at first", true],
    [
      "android",
      "by itself: TalkBack does that, and asked as well it would cut itself short",
      false,
    ],
  ] as const)("the screen reader goes back to the field (%s, %s)", async (os, _why, asked) => {
    jest.replaceProperty(Platform, "OS", os);
    const heard: (string | undefined)[] = [];
    jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
      if (type === "focus") heard.push(idOf(node));
    });
    await render(inApp(<Form onChange={jest.fn()} />));
    await open();
    await done();
    expect(heard).toEqual([]);
    await act(async () => void jest.advanceTimersByTime(700));
    expect(heard).toEqual(asked ? ["sign-up-birth"] : []);
  });
});

describe("the reader's own words", () => {
  it("the date is written as the reader's language writes it", () => {
    const may = { month: 5, year: 1990 };
    expect(
      Object.fromEntries(
        ["en", "es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"].map((l) => [
          l,
          birthText(may, l),
        ]),
      ),
    ).toEqual({
      en: "May 1990",
      es: "Mayo de 1990",
      fr: "Mai 1990",
      it: "Maggio 1990",
      de: "Mai 1990",
      pt: "Maio de 1990",
      pl: "Maj 1990",
      la: "Maius 1990",
      tl: "Mayo 1990",
      vi: "Tháng 5 năm 1990",
      ko: "1990년 5월",
      zh: "1990年5月",
    });
  });

  it.each(["en", "es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"])(
    "%s has twelve months of its own",
    (locale) => {
      const names = monthNames(locale);
      expect(new Set(names).size).toBe(12);
      if (locale !== "en") expect(names).not.toEqual(monthNames("en"));
    },
  );

  it('Tagalog is asked for as Filipino: for "tl" an iPhone answers in the phone\'s own language', () => {
    forgetFormats();
    const asked = jest.spyOn(Intl, "DateTimeFormat");
    expect(monthNames("tl")[4]).toBe("Mayo");
    expect(birthText({ month: 5, year: 1990 }, "tl")).toBe("Mayo 1990");
    expect([...new Set(asked.mock.calls.map(([tag]) => tag))]).toEqual(["fil"]);
  });

  it("Latin months come from the app's list, Chinese ones in figures", () => {
    expect(monthNames("la")[4]).toBe("Maius");
    expect(monthNames("zh")).toEqual(Array.from({ length: 12 }, (_, i) => `${i + 1}月`));
  });

  it.each([
    ["ko", "1990년", "1990년 5월", "완료"],
    ["zh", "1990年", "1990年5月", "完成"],
  ] as const)("%s: the year stands first, with its unit", async (locale, year, date, ready) => {
    await act(async () => useSettings.setState({ locale }));
    await render(inApp(<Form onChange={jest.fn()} />));
    await open();
    expect(wheel().props.yearFirst).toBe(true);
    expect(wheel().props.years[90]).toBe(year);
    await spin(5, 1990);
    await act(async () => fireEvent.press(screen.getByRole("button", { name: ready })));
    expect(within(field()).getByText(date)).toBeTruthy();
  });

  it("the wheel is drawn in the app's ink, light or dark", async () => {
    await render(inApp(<Form onChange={jest.fn()} />));
    await open();
    expect(wheel().props).toMatchObject({ ink: "#111111", dark: false });
  });
});
