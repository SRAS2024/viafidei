/**
 * The shared pieces the Goals pages are made of (1.4, design D5): the date field of a form (also
 * for a date that may be left out), the calendar with no day chosen yet, a section's heading with
 * its count, a checkbox that can only be read, the notice of a page that could not be read, the
 * words for one that has gone, the controls the screen reader can be put on, a double press, and
 * the Agreement shown each time a press is held back by it.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { createRef, useState } from "react";
import { AccessibilityInfo, Keyboard, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";
import {
  onAgreementPrompt,
  promptAgreement,
  resetAgreementPrompt,
} from "@/account/agreementPrompt";
import { ApiError } from "@/api/errors";
import {
  Button,
  Card,
  Checkbox,
  DateField,
  LoadProblem,
  MonthGrid,
  NotHere,
  Screen,
  SectionHeader,
  SegmentedControl,
  useLoading,
  useOnePress,
} from "@/components";
import type { Problem } from "@/api/errors";
import { translate } from "@/i18n";
import { todayHere } from "@/reminders/useToday";
import { addDays } from "@/screens/time";
import { useAccount } from "@/store/account";
import { heldForAgreement } from "@/sync/account";

import { pressOf } from "./support/app";

import { stands } from "./support/reader";

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => [],
    useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const show = (el: React.ReactElement) =>
  render(<SafeAreaProvider initialMetrics={METRICS}>{el}</SafeAreaProvider>);

let heard: string[] = [];
beforeEach(() => {
  jest.useFakeTimers();
  heard = [];
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus") heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const settle = (ms = 1000) => act(async () => jest.advanceTimersByTimeAsync(ms));

describe("a date in a form", () => {
  function Due({ first = null, disabled = false }: { first?: string | null; disabled?: boolean }) {
    const [value, setValue] = useState<string | null>(first);
    return (
      <DateField
        testID="due"
        label="Due date"
        value={value}
        text={value ?? "No due date"}
        onChange={setValue}
        remove={{
          label: "Remove due date",
          said: "Due date removed.",
          onPress: () => setValue(null),
        }}
        disabled={disabled}
      />
    );
  }
  const field = () => screen.getByTestId("due").props;

  it("is one stop: its name, its date in words, and what a press does", async () => {
    await show(<Due />);
    expect(field()).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Due date",
      accessibilityValue: { text: "No due date" },
      accessibilityHint: "Opens a calendar to choose the date.",
    });
    // Nothing to remove yet.
    expect(screen.queryByTestId("due-remove")).toBeNull();
  });

  it("with none chosen the calendar opens on this month, with no day selected, and the keyboard away", async () => {
    const open: boolean[] = [];
    jest
      .spyOn(Keyboard, "dismiss")
      .mockImplementation(() => void open.push(screen.queryByTestId("date-picker") !== null));
    await show(<Due />);
    await fireEvent.press(screen.getByTestId("due"));
    // Before the sheet opens: after it, iOS gives the keyboard back to a field as it closes.
    expect(open[0]).toBe(false);
    const today = screen.getByTestId(`day-${todayHere()}`);
    expect(today.props.accessibilityState?.selected ?? today.props["aria-selected"]).not.toBe(true);
    await fireEvent.press(today);
    await settle();
    expect(field().accessibilityValue.text).toBe(todayHere());
    expect(heard).toEqual(["focus:due"]);
  });

  it("closed without choosing, the date stays and the reader is back on the field", async () => {
    await show(<Due first="2027-03-19" />);
    await fireEvent.press(screen.getByTestId("due"));
    expect(screen.getByTestId("day-2027-03-19")).toBeTruthy();
    await act(async () => screen.getByTestId("date-picker").props.onAccessibilityEscape());
    await settle();
    expect(field().accessibilityValue.text).toBe("2027-03-19");
    expect(heard).toEqual(["focus:due"]);
  });

  it("Remove takes the date away, and the reader to the field; only then is it said", async () => {
    await show(<Due first="2027-03-19" />);
    await fireEvent.press(screen.getByTestId("due-remove"));
    await settle(500);
    expect(field().accessibilityValue.text).toBe("No due date");
    expect(screen.queryByTestId("due-remove")).toBeNull();
    expect(heard).toEqual(["focus:due"]);
    await settle(500);
    expect(heard).toEqual(["focus:due", "said:Due date removed."]);
  });

  it("a double press on Remove is said once", async () => {
    await show(<Due first="2027-03-19" />);
    const remove = pressOf(screen.getByTestId("due-remove"));
    await act(async () => {
      remove();
      remove();
    });
    await settle();
    expect(heard).toEqual(["focus:due", "said:Due date removed."]);
  });

  it("while the form is being saved neither can be pressed", async () => {
    await show(<Due first="2027-03-19" disabled />);
    expect(field().accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByTestId("due"));
    expect(screen.queryByTestId("date-picker")).toBeNull();
    await fireEvent.press(screen.getByTestId("due-remove"));
    expect(field().accessibilityValue.text).toBe("2027-03-19");
  });

  it("the tablet's grid with no day chosen has no value, and a swipe starts from today", async () => {
    const onSelect = jest.fn();
    const now = new Date();
    await show(
      <MonthGrid
        testID="grid"
        adjustable
        month={{ y: now.getFullYear(), m: now.getMonth() }}
        value={null}
        onSelect={onSelect}
      />,
    );
    const grid = screen.getByTestId("grid");
    expect(grid.props.accessibilityValue).toBeUndefined();
    await act(async () =>
      grid.props.onAccessibilityAction({ nativeEvent: { actionName: "increment" } }),
    );
    expect(onSelect).toHaveBeenCalledWith(addDays(todayHere(), 1));
  });
});

describe("a section's heading with its count", () => {
  it("is one stop that says both; the count is drawn beside it and may go under it", async () => {
    await show(<SectionHeader title="Checklist" note="1 of 2 steps done" testID="section" />);
    expect(screen.getByRole("header", { name: "Checklist, 1 of 2 steps done" })).toBeTruthy();
    const note = screen.getByText("1 of 2 steps done", { includeHiddenElements: true });
    expect(note.props["aria-hidden"]).toBe(true);
    expect(StyleSheet.flatten(screen.getByTestId("section").props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
    });
  });

  it("without one it is the heading it always was", async () => {
    await show(<SectionHeader title="Checklist" testID="section" />);
    expect(screen.getByRole("header", { name: "Checklist" })).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId("section").props.style).flexDirection,
    ).toBeUndefined();
  });
});

describe("a checkbox that can only be read", () => {
  it("says so, and a press does nothing; its words keep their full ink", async () => {
    const onChange = jest.fn();
    await show(
      <>
        <Checkbox testID="read" label="Fish" checked disabled onChange={onChange} />
        <Checkbox testID="open" label="Water" checked onChange={onChange} />
      </>,
    );
    expect(stands(screen.getByTestId("read"))).toMatchObject({
      checked: true,
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId("read"));
    expect(onChange).not.toHaveBeenCalled();
    const ink = (word: string) => StyleSheet.flatten(screen.getByText(word).props.style).color;
    expect(ink("Fish")).toBe(ink("Water"));
    expect(screen.getByTestId("open").props.accessibilityState.disabled).toBeUndefined();
    await fireEvent.press(screen.getByTestId("open"));
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

describe("a page that could not be read", () => {
  type Answer = { ok: true } | { ok: false; failure: string };
  let answers: Answer[];
  const ask = async (): Promise<Answer> => answers.shift() ?? { ok: true };
  function Page({ saved, here }: { saved: boolean; here: boolean }) {
    const { problem, gone, load } = useLoading(ask, here);
    return (
      <Screen title="Goals" header="stack" testID="page">
        {problem ? <LoadProblem problem={problem} saved={saved} load={load} /> : null}
        <View testID={gone ? "gone" : "not-gone"} />
      </Screen>
    );
  }
  const offline: Answer = { ok: false, failure: "offline" };

  it("says it is the phone's copy, or that there is none; again when trying again fails", async () => {
    answers = [offline, offline];
    await show(<Page saved here />);
    await settle();
    // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
    const notice = /Via Fidei isn't answering right now\. Showing what was saved/;
    expect(screen.getByTestId("load-problem")).toHaveTextContent(notice);
    heard = [];
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle();
    expect(heard).toEqual([
      expect.stringMatching(/^said:Via Fidei isn't answering right now\. Showing/),
    ]);
  });

  it("a double press on Try again tries once, though the answer is there at once", async () => {
    answers = [offline, offline, offline];
    await show(<Page saved here />);
    await settle();
    heard = [];
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle(200);
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle();
    expect(heard).toHaveLength(1);
    expect(answers).toHaveLength(1);
  });

  it("after too many requests it says to wait a moment", async () => {
    answers = [{ ok: false, failure: "rate_limited" }];
    await show(<Page saved here />);
    await settle();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /^Too many requests\. Please wait a moment and try again\./,
    );
  });

  it("once it is read the notice goes, and the reader is put on the heading", async () => {
    answers = [{ ok: false, failure: "server" }];
    await show(<Page saved={false} here={false} />);
    await settle();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /^This page could not be loaded because of a problem on our side\. Nothing has been lost\./,
    );
    heard = [];
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle();
    expect(screen.queryByTestId("load-problem")).toBeNull();
    expect(heard).toEqual(["focus:screen-title"]);
  });

  it("a server in trouble, with a copy on the phone: it says whose copy is shown", async () => {
    answers = [{ ok: false, failure: "server" }];
    await show(<Page saved here />);
    await settle();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /^This page could not be updated because of a problem on our side\. Showing what was saved on this device\./,
    );
  });

  it("is known to be gone only once the server has said so, or when it was here until now", async () => {
    answers = [offline];
    const { rerender } = await show(<Page saved={false} here={false} />);
    expect(screen.getByTestId("not-gone")).toBeTruthy();
    await settle();
    // Offline, nobody knows.
    expect(screen.getByTestId("not-gone")).toBeTruthy();
    answers = [{ ok: false, failure: "missing" }];
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle();
    expect(screen.getByTestId("gone")).toBeTruthy();
    const page = (here: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Page key="other" saved here={here} />
      </SafeAreaProvider>
    );
    answers = [offline];
    await rerender(page(true));
    await settle();
    expect(screen.getByTestId("not-gone")).toBeTruthy();
    await rerender(page(false));
    expect(screen.getByTestId("gone")).toBeTruthy();
  });

  function Gone({ gone, problem }: { gone: string | null; problem: Problem | null }) {
    return (
      <Screen title="Goals" titlePending={!gone} header="stack" testID="page">
        <NotHere testID="none" gone={gone} problem={problem} load={async () => null} />
      </Screen>
    );
  }
  const at = (el: React.ReactElement) => (
    <SafeAreaProvider initialMetrics={METRICS}>{el}</SafeAreaProvider>
  );

  it("gone while it is being named: the name is said once, then the words", async () => {
    const { rerender } = await show(<Gone gone={null} problem={null} />);
    expect(screen.getByText(translate("en", "site:common.loading"))).toBeTruthy();
    await settle();
    // The answer is there at once: the reader has only just been put on this same name.
    await rerender(at(<Gone gone="No longer here." problem={null} />));
    await settle();
    expect(screen.getByTestId("none")).toHaveTextContent("No longer here.");
    expect(heard).toEqual(["focus:screen-title", "said:No longer here."]);
  });

  it("on its way for a while, then gone: the page is named again, then the words", async () => {
    const { rerender } = await show(<Gone gone={null} problem={null} />);
    await settle(5000);
    heard = [];
    await rerender(at(<Gone gone="No longer here." problem={null} />));
    await settle();
    expect(heard).toEqual(["focus:screen-title", "said:No longer here."]);
  });

  it("gone while it was open: what the reader stood on has gone, so it is put on the heading", async () => {
    await show(<Gone gone="No longer here." problem={null} />);
    await settle();
    expect(heard).toContain("said:No longer here.");
    expect(heard).toContain("focus:screen-title");
  });
});

describe("the controls the screen reader can be put on", () => {
  it("a button, a card and the chosen half of a toggle", async () => {
    const button = createRef<ViewRef>();
    const card = createRef<ViewRef>();
    const half = createRef<ViewRef>();
    const toggle = (value: "a" | "b") => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Button ref={button} testID="button" label="Archive" onPress={() => undefined} />
        <Card ref={card} testID="card" title="Fast" onPress={() => undefined} />
        <SegmentedControl
          testID="toggle"
          label="Goals to show"
          options={[
            { key: "a", label: "In progress" },
            { key: "b", label: "Completed" },
          ]}
          value={value}
          onChange={() => undefined}
          selectedRef={half}
        />
      </SafeAreaProvider>
    );
    const { rerender } = await render(toggle("a"));
    const id = (ref: React.RefObject<ViewRef | null>) =>
      (ref.current as unknown as { props: { testID: string } }).props.testID;
    expect([id(button), id(card), id(half)]).toEqual(["button", "card", "toggle-a"]);
    await rerender(toggle("b"));
    expect(id(half)).toBe("toggle-b");
  });
});

it("a press soon after another is the same press twice; a later one, or after the clock was set back, is new", async () => {
  const { result } = await renderHook(() => useOnePress());
  const at = (ms: number) => {
    jest.setSystemTime(ms);
    return result.current();
  };
  expect([at(10_000), at(10_200), at(10_599), at(10_600), at(10_900)]).toEqual([
    true,
    false,
    false,
    true,
    false,
  ]);
  expect(at(5_000)).toBe(true);
});

describe("the Agreement, shown when a press is held back by it", () => {
  let shown: string[];
  beforeEach(() => {
    resetAgreementPrompt();
    shown = [];
    onAgreementPrompt((why) => shown.push(why));
  });
  afterEach(() => onAgreementPrompt(null));

  it("is shown for each press, once for the press and the app's own asking of the same moment", () => {
    expect(promptAgreement("launch", 1_000)).toBe(true);
    expect(promptAgreement("asked", 1_200)).toBe(false);
    // Closed, and pressed again: answered again, sooner than the app would ask by itself.
    expect(promptAgreement("asked", 2_500)).toBe(true);
    expect(promptAgreement("launch", 4_000)).toBe(false);
    expect(promptAgreement("asked", 4_000)).toBe(true);
    expect(shown).toEqual(["launch", "asked", "asked"]);
  });

  it("also when it is already known to wait: a press is never answered by nothing", async () => {
    const held = new ApiError("forbidden", 403, { reason: "agreement_required" });
    await act(async () => useAccount.setState({ agreementRequired: true }));
    expect(heldForAgreement(held)).toBe(true);
    expect(shown).toEqual(["asked"]);
    expect(heldForAgreement(new ApiError("forbidden", 403))).toBe(false);
    expect(heldForAgreement(new ApiError("offline", 0))).toBe(false);
    await act(async () => useAccount.setState({ agreementRequired: false }));
  });
});
