/**
 * The month grid (DESIGN-1.1 §4.3): on a tablet one adjustable element whose value is the
 * date and its colour; in the sheet, a button per day. Fails on 854fe4ed (no MonthGrid).
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { MonthGrid, monthGridValue, weekdayLetters } from "@/components";
import { translate, type MessageKey } from "@/i18n";
import { monthCells } from "@/screens/time";

const t = Object.assign(
  (k: MessageKey, v?: Record<string, string | number>) => translate("en", k, v),
  {
    locale: "en" as const,
    speechLanguage: "en-US",
  },
);
const hidden = { includeHiddenElements: true } as const;
const act$ = (name: string) => ({ nativeEvent: { actionName: name } }) as never;

describe("the grid's days", () => {
  it("weeks start on the reader's first day", () => {
    // December 1, 2026 is a Tuesday.
    expect(monthCells(2026, 11, 0).slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(monthCells(2026, 11, 1).slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(monthCells(2026, 11, 1).length % 7).toBe(0);
    expect(weekdayLetters("en", 0)[0]).toBe("S");
    expect(weekdayLetters("en", 1)[0]).toBe("M");
  });

  it("the spoken value: the whole date, then the colour when known", () => {
    expect(monthGridValue(t, "2026-12-05", "Violet")).toBe("Saturday, December 5, 2026, Violet");
    expect(monthGridValue(t, "2026-12-05", null)).toBe("Saturday, December 5, 2026");
  });
});

describe("one adjustable element (tablets)", () => {
  function Grid({ value, onSelect }: { value: string; onSelect: (d: string) => void }) {
    return (
      <MonthGrid
        testID="grid"
        month={{ y: 2026, m: 11 }}
        value={value}
        onSelect={onSelect}
        adjustable
        colorName="Violet"
      />
    );
  }

  it("is named 'Date', says the date and colour as its value, and how to change it", async () => {
    await render(<Grid value="2026-12-05" onSelect={jest.fn()} />);
    const grid = screen.getByTestId("grid");
    expect(grid.props.accessible).toBe(true);
    expect(grid.props.accessibilityRole).toBe("adjustable");
    expect(grid.props.accessibilityLabel).toBe("Date");
    expect(grid.props.accessibilityValue).toEqual({ text: "Saturday, December 5, 2026, Violet" });
    expect(grid.props.accessibilityHint).toBe("Swipe up or down to change the day.");
  });

  it("swipe up and down move a day, across the month's end too", async () => {
    const onSelect = jest.fn();
    await render(<Grid value="2026-12-31" onSelect={onSelect} />);
    const grid = screen.getByTestId("grid");
    await act(async () => grid.props.onAccessibilityAction(act$("increment")));
    expect(onSelect).toHaveBeenLastCalledWith("2027-01-01");
    await act(async () => grid.props.onAccessibilityAction(act$("decrement")));
    expect(onSelect).toHaveBeenLastCalledWith("2026-12-30");
  });

  it("the day cells are hidden from the screen reader; a sighted tap still chooses", async () => {
    const onSelect = jest.fn();
    await render(<Grid value="2026-12-05" onSelect={onSelect} />);
    expect(screen.queryByTestId("day-2026-12-09")).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    await fireEvent.press(screen.getByTestId("day-2026-12-09", hidden));
    expect(onSelect).toHaveBeenCalledWith("2026-12-09");
  });

  it("never past 2099", async () => {
    const onSelect = jest.fn();
    await render(
      <MonthGrid
        testID="grid"
        month={{ y: 2099, m: 11 }}
        value="2099-12-31"
        onSelect={onSelect}
        adjustable
      />,
    );
    await act(async () =>
      screen.getByTestId("grid").props.onAccessibilityAction(act$("increment")),
    );
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("a button per day (the Choose a date sheet)", () => {
  it("each day says its full date; the chosen one is selected", async () => {
    // A month that is past: on its own day the chosen one would also be called Today.
    await render(<MonthGrid month={{ y: 2021, m: 1 }} value="2021-02-13" onSelect={jest.fn()} />);
    const chosen = screen.getByRole("button", { name: "Saturday, February 13, 2021" });
    expect(chosen.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getAllByRole("button")).toHaveLength(28);
  });
});
