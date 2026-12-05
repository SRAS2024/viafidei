/**
 * Window classes and two-pane rules (DESIGN-1.1 §2.1, §9.2). Fails on 854fe4ed (no classes).
 */
import { columnsShown } from "@/components/Columns";
import {
  BREAKPOINTS,
  gridColumnsFor,
  inRows,
  isPadRegular,
  LONG_WORD,
  longestWord,
  multiColumnFor,
  stackLabels,
  valueUnderTitle,
  windowClassFor,
} from "@/theme/layout";
import { layout } from "@/theme/tokens";

describe("window classes", () => {
  it("compact below 600, medium to 839, expanded from 840 (points and dp alike)", () => {
    expect(windowClassFor(390)).toBe("compact");
    expect(windowClassFor(599)).toBe("compact");
    expect(windowClassFor(600)).toBe("medium");
    expect(windowClassFor(839)).toBe("medium");
    expect(windowClassFor(840)).toBe("expanded");
    expect(windowClassFor(1376)).toBe("expanded");
    expect(BREAKPOINTS).toEqual(layout.breakpoints);
  });

  it("two columns need a wide window and text no larger than 1.6x", () => {
    expect(multiColumnFor(599, 1)).toBe(false);
    expect(multiColumnFor(600, 1)).toBe(true);
    expect(multiColumnFor(1032, 1.6)).toBe(true);
    expect(multiColumnFor(1032, 1.7)).toBe(false);
  });

  it("a hub grid has 1, 2 or 3 columns, and one whenever the text is too large", () => {
    expect(gridColumnsFor("compact", false)).toBe(1);
    expect(gridColumnsFor("medium", true)).toBe(2);
    expect(gridColumnsFor("expanded", true)).toBe(3);
    expect(gridColumnsFor("expanded", false)).toBe(1);
  });

  it("an iPad window that is not compact puts the lockup at the leading edge", () => {
    expect(isPadRegular("ios", true, "expanded")).toBe(true);
    expect(isPadRegular("ios", true, "medium")).toBe(true);
    // Split View 1/3 and Slide Over behave as a phone.
    expect(isPadRegular("ios", true, "compact")).toBe(false);
    expect(isPadRegular("ios", false, "expanded")).toBe(false);
    expect(isPadRegular("android", undefined, "expanded")).toBe(false);
  });

  it("panes show from the class a screen asks for (Today: expanded only)", () => {
    expect(columnsShown("medium", true)).toBe(true);
    expect(columnsShown("medium", true, "expanded")).toBe(false);
    expect(columnsShown("expanded", true, "expanded")).toBe(true);
    expect(columnsShown("expanded", false, "expanded")).toBe(false);
    expect(columnsShown("compact", false)).toBe(false);
  });

  it("a grid is read row by row: items in rows of n, the last row shorter", () => {
    expect(inRows([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(inRows([1, 2], 1)).toEqual([[1], [2]]);
    expect(inRows([], 2)).toEqual([]);
  });
});

describe("long words and large text (review D3)", () => {
  it("two-up buttons and segments stack from 1.3 (Android's float too) or with a label over 14", () => {
    expect(stackLabels(1, ["Share", "Set a reminder"])).toBe(false);
    expect(stackLabels(1, ["Udostępnij", "Ustaw przypomnienie"])).toBe(true);
    expect(stackLabels(1.2999999523162842, ["Share", "Favorite"])).toBe(true);
    expect(stackLabels(1.24, ["Share", "Favorite"])).toBe(false);
  });

  it("a row's value goes under its name from 1.3 or when it is long", () => {
    expect(valueUnderTitle(1, "Deutsch")).toBe(false);
    expect(valueUnderTitle(1, "Wie jedes Gebet es wählt")).toBe(true);
    expect(valueUnderTitle(1.2999999523162842, "12")).toBe(true);
  });

  it("a title with a word too long for half a phone stacks the featured cards", () => {
    expect(longestWord("Wie man den Barmherzigkeitsrosenkranz betet")).toBe(25);
    expect(longestWord("How to pray the Divine Mercy Chaplet")).toBeLessThanOrEqual(LONG_WORD);
    expect(longestWord("")).toBe(0);
  });
});
