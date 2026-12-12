/**
 * The Calendar's week strip and the week's first day (DESIGN-1.1 §4.3, §9.3). Fails on
 * 854fe4ed (no strip, no week start).
 */
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { Dimensions } from "react-native";

import { WeekStrip, weekDayLabel, weekLabel, weekRange } from "@/components";
import { stripOffsetFor } from "@/components/WeekStrip";
import { translate, weekStartFor, type MessageKey } from "@/i18n";
import { todayHere } from "@/reminders/useToday";
import { startOfWeek, weekDates } from "@/screens/time";

const t = Object.assign(
  (k: MessageKey, v?: Record<string, string | number>) => translate("en", k, v),
  {
    locale: "en" as const,
    speechLanguage: "en-US",
  },
);

function textSize(fontScale: number) {
  const window = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
}
beforeEach(() => {
  textSize(1);
  jest.clearAllMocks();
});

describe("the week's first day", () => {
  it("Sunday for en-US, es-US, pt-BR, ko, zh-TW and tl; Monday elsewhere (the table)", () => {
    expect(weekStartFor("en", ["en-US"], false)).toBe(0);
    expect(weekStartFor("en", ["en-GB"], false)).toBe(1);
    expect(weekStartFor("es", ["es-US"], false)).toBe(0);
    expect(weekStartFor("es", ["es-ES"], false)).toBe(1);
    expect(weekStartFor("pt", ["pt-BR"], false)).toBe(0);
    expect(weekStartFor("pt", ["pt-PT"], false)).toBe(1);
    expect(weekStartFor("ko", [], false)).toBe(0);
    expect(weekStartFor("zh", ["zh-Hant-TW"], false)).toBe(0);
    expect(weekStartFor("zh", ["zh-CN"], false)).toBe(1);
    expect(weekStartFor("tl", ["fil-PH"], false)).toBe(0);
    expect(weekStartFor("de", ["de-DE"], false)).toBe(1);
    expect(weekStartFor("la", [], false)).toBe(1);
    // No device language for the chosen one: its usual region (English: the US).
    expect(weekStartFor("en", ["fr-FR"], false)).toBe(0);
    expect(weekStartFor("fr", ["en-US"], false)).toBe(1);
  });

  it("the engine's own week data, where it has it, agrees", () => {
    expect(weekStartFor("en", ["en-US"])).toBe(0);
    expect(weekStartFor("en", ["en-GB"])).toBe(1);
    expect(weekStartFor("ko", ["ko-KR"])).toBe(0);
  });

  it("a week starts on its first day, Sunday or Monday", () => {
    // Saturday, December 5, 2026.
    expect(startOfWeek("2026-12-05", 0)).toBe("2026-11-29");
    expect(startOfWeek("2026-12-05", 1)).toBe("2026-11-30");
    expect(startOfWeek("2026-11-29", 0)).toBe("2026-11-29");
    expect(startOfWeek("2026-11-29", 1)).toBe("2026-11-23");
  });
});

describe("what the strip says", () => {
  it("a day: its date, its colour, Today", () => {
    expect(weekDayLabel(t, "2026-12-05", "violet", true)).toBe(
      "Saturday, December 5, Violet, Today",
    );
    expect(weekDayLabel(t, "2026-12-06", null, false)).toBe("Sunday, December 6");
  });

  it("the strip: its week; the drawn range between the arrows", () => {
    expect(weekLabel(t, "2026-11-29")).toBe("Week of November 29");
    expect(weekRange("en", "2026-11-29")).toBe("Nov 29 – Dec 5, 2026");
    expect(weekRange("en", "2026-12-27")).toBe("Dec 27, 2026 – Jan 2, 2027");
  });
});

describe("the strip", () => {
  // A week that is past: on its own days one of these would also be called Today.
  const start = "2021-02-07";
  const colors = { "2021-02-07": "green" as const, "2021-02-13": "violet" as const };

  it("is a radio group of seven days, the chosen one selected; a press chooses (with a tick)", async () => {
    const onSelect = jest.fn();
    await render(
      <WeekStrip
        start={start}
        value="2021-02-13"
        colors={colors}
        onSelect={onSelect}
        onWeek={jest.fn()}
      />,
    );
    const strip = screen.getByTestId("week-strip");
    expect(strip.props.accessibilityRole).toBe("radiogroup");
    expect(strip.props.accessibilityLabel).toBe("Week of February 7");
    const days = within(strip).getAllByRole("button");
    expect(days.map((d) => d.props.testID)).toEqual(weekDates(start).map((d) => `week-day-${d}`));
    expect(screen.getByRole("button", { name: "Saturday, February 13, Violet" })).toBeSelected();
    expect(screen.getByRole("button", { name: "Monday, February 8" })).not.toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "Monday, February 8" }));
    expect(onSelect).toHaveBeenCalledWith("2021-02-08");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("today says so", async () => {
    const today = todayHere();
    await render(
      <WeekStrip
        start={startOfWeek(today, 0)}
        value={today}
        colors={{}}
        onSelect={jest.fn()}
        onWeek={jest.fn()}
      />,
    );
    expect(screen.getByTestId(`week-day-${today}`).props.accessibilityLabel).toMatch(/, Today$/);
  });

  it("‹ and › move a week", async () => {
    const onWeek = jest.fn();
    await render(
      <WeekStrip
        start={start}
        value="2021-02-13"
        colors={colors}
        onSelect={jest.fn()}
        onWeek={onWeek}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Previous week" }));
    await fireEvent.press(screen.getByRole("button", { name: "Next week" }));
    expect(onWeek.mock.calls).toEqual([[-1], [1]]);
  });

  it("with large text the strip scrolls and the letters are only in the names", async () => {
    textSize(1.5);
    await render(
      <WeekStrip
        start={start}
        value="2021-02-13"
        colors={colors}
        onSelect={jest.fn()}
        onWeek={jest.fn()}
      />,
    );
    const scroller = screen.container.queryAll((n) => n.type === "RCTScrollView");
    expect(scroller).toHaveLength(1);
    expect(scroller[0]!.props.horizontal).toBe(true);
    expect(screen.queryByText("S", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole("button", { name: "Sunday, February 7, Green" })).toBeTruthy();
  });
});

describe("the chosen day in the scrolling strip (large text)", () => {
  it("is brought into view, centred where it can be, never past either end", () => {
    // Seven 56 pt days with 4 pt between them: 416 pt of strip.
    expect(stripOffsetFor(6, 300, 56, 4)).toBe(116); // Saturday: the strip's far end
    expect(stripOffsetFor(3, 300, 56, 4)).toBe(58); // Wednesday: centred
    expect(stripOffsetFor(0, 300, 56, 4)).toBe(0);
    expect(stripOffsetFor(6, 500, 56, 4)).toBe(0); // the whole week fits
    expect(stripOffsetFor(-1, 300, 56, 4)).toBe(0);
    // The chosen day is whole on screen.
    const x = stripOffsetFor(6, 300, 56, 4);
    expect(6 * 60 - x).toBeGreaterThanOrEqual(0);
    expect(6 * 60 + 56 - x).toBeLessThanOrEqual(300);
  });
});
