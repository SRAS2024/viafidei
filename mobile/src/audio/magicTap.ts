import type { ViewProps } from "react-native";

type MagicTapProps = Pick<ViewProps, "accessibilityActions" | "onAccessibilityAction">;

const NONE: MagicTapProps = {};

/**
 * Magic Tap (the two-finger double tap) pauses and resumes Pray along (DESIGN-1.1 §4.7; S3).
 * S1 spreads it on the root view in app/_layout.tsx. M0: no action until S3 builds it.
 */
export function useMagicTapPrayAlong(): MagicTapProps {
  return NONE;
}
