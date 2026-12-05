import { useWindowDimensions } from "react-native";

/**
 * Window classes (DESIGN-1.1 §2.1; S3). iOS points and Android dp share the thresholds:
 * compact < 600 (every phone, iPad Split View 1/3), medium 600–839, expanded >= 840.
 */
export type WindowClass = "compact" | "medium" | "expanded";

export const BREAKPOINTS = { medium: 600, expanded: 840 } as const;
/** Above this text scale, columns are too narrow: every layout uses one column. */
export const MULTI_COLUMN_MAX_FONT_SCALE = 1.6;

export function windowClassFor(width: number): WindowClass {
  if (width >= BREAKPOINTS.expanded) return "expanded";
  if (width >= BREAKPOINTS.medium) return "medium";
  return "compact";
}

export function useWindowClass(): {
  windowClass: WindowClass;
  fontScale: number;
  multiColumn: boolean;
} {
  const { width, fontScale } = useWindowDimensions();
  const windowClass = windowClassFor(width);
  return {
    windowClass,
    fontScale,
    multiColumn: windowClass !== "compact" && fontScale <= MULTI_COLUMN_MAX_FONT_SCALE,
  };
}
