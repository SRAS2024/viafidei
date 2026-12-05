import { Platform, useWindowDimensions } from "react-native";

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

export function useWindowClass(): {
  windowClass: WindowClass;
  fontScale: number;
  multiColumn: boolean;
} {
  const { width, fontScale } = useWindowDimensions();
  return {
    windowClass: windowClassFor(width),
    fontScale,
    multiColumn: multiColumnFor(width, fontScale),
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
