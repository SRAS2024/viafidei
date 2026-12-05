import { use } from "react";
import { Platform, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext, type EdgeInsets } from "react-native-safe-area-context";

import { layout } from "./tokens";

/**
 * Window classes (DESIGN-1.1 §2.1; S3). iOS points and Android dp share the thresholds:
 * compact < 600 (every phone, iPad Split View 1/3), medium 600–839, expanded >= 840.
 */
export type WindowClass = "compact" | "medium" | "expanded";

export const BREAKPOINTS = layout.breakpoints;
/** Above this text scale, columns are too narrow: every layout uses one column. */
export const MULTI_COLUMN_MAX_FONT_SCALE = 1.6;

export function windowClassFor(width: number): WindowClass {
  if (width >= BREAKPOINTS.expanded) return "expanded";
  if (width >= BREAKPOINTS.medium) return "medium";
  return "compact";
}

/** Pure and tested: whether a window this wide, at this text size, may use two columns. */
export function multiColumnFor(width: number, fontScale: number): boolean {
  return windowClassFor(width) !== "compact" && fontScale <= MULTI_COLUMN_MAX_FONT_SCALE;
}

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** The window's safe-area insets (none outside a SafeAreaProvider: a test, a bare render). */
export function useSafeInsets(): EdgeInsets {
  return use(SafeAreaInsetsContext) ?? NO_INSETS;
}

/** Pure and tested: the width left for content once the covered sides are taken away. */
export function availableWidth(width: number, insets: { left: number; right: number }): number {
  return Math.max(0, width - insets.left - insets.right);
}

/**
 * The window class of the width content actually has: on an iPad in landscape the sidebar
 * covers the leading edge (its width is the left inset), so 1180 pt with a 280 pt sidebar is
 * 900 pt wide for the page (still expanded).
 */
export function useWindowClass(): {
  windowClass: WindowClass;
  fontScale: number;
  multiColumn: boolean;
} {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeInsets();
  const content = availableWidth(width, insets);
  return {
    windowClass: windowClassFor(content),
    fontScale,
    multiColumn: multiColumnFor(content, fontScale),
  };
}

/**
 * Pure and tested: an iPad window that is not compact (full screen, Split View 1/2 or 2/3,
 * Stage Manager). There the system tab bar floats at the top centre (or becomes the
 * sidebar), so the app bar puts the lockup at the leading edge (DESIGN-1.1 §2.4).
 */
export function isPadRegular(
  os: string,
  isPad: boolean | undefined,
  windowClass: WindowClass,
): boolean {
  return os === "ios" && Boolean(isPad) && windowClass !== "compact";
}

export function useIsPadRegular(): boolean {
  const { windowClass } = useWindowClass();
  return isPadRegular(
    Platform.OS,
    Platform.OS === "ios" ? (Platform as { isPad?: boolean }).isPad : false,
    windowClass,
  );
}

/**
 * How many cards fit side by side in a grid (the Prayers hub's groups, a list of novenas):
 * one on a phone, two on a medium window, three on an expanded one; one whenever the text
 * is too large for columns.
 */
export function gridColumnsFor(windowClass: WindowClass, multiColumn: boolean): 1 | 2 | 3 {
  if (!multiColumn) return 1;
  return windowClass === "expanded" ? 3 : windowClass === "medium" ? 2 : 1;
}

/** Pure and tested: items in rows of `n` (a grid read row by row, left to right). */
export function inRows<T>(items: readonly T[], n: number): T[][] {
  const rows: T[][] = [];
  const size = Math.max(1, Math.floor(n));
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

/**
 * A word longer than this cannot sit whole in half a phone's width ("Barmherzigkeitsrosenkranz",
 * "przypomnienie" in capitals): two-up rows of such words stack instead of breaking them.
 */
export const LONG_WORD = 16;

/** Pure and tested: the length of a text's longest word (in characters). */
export function longestWord(text: string): number {
  return Math.max(0, ...text.split(/[\s\u00a0/-]+/u).map((w) => [...w].length));
}

/**
 * Two-up rows (buttons, segments) stack from this text size: at Android's 1.3 a half-width
 * button already breaks a long word in the middle.
 */
export const STACK_FONT_SCALE = 1.3;
/** A label longer than this (in characters) does not fit half a phone's width whole. */
export const LONG_LABEL = 14;

/**
 * Android reports its 1.3 text size as a float (1.2999999523…): the comparison allows for it.
 */
function atLeastStackScale(fontScale: number): boolean {
  return fontScale >= STACK_FONT_SCALE - 0.005;
}

/** Pure and tested: buttons or segments with these labels stand one under another. */
export function stackLabels(fontScale: number, labels: readonly string[]): boolean {
  return atLeastStackScale(fontScale) || labels.some((l) => [...l].length > LONG_LABEL);
}

/** Pure and tested: a row's value goes under its name (large text, or a long value). */
export function valueUnderTitle(fontScale: number, value: string | undefined): boolean {
  return atLeastStackScale(fontScale) || [...(value ?? "")].length > 18;
}
