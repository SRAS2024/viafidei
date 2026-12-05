import { useMemo } from "react";
import type { AccessibilityActionEvent, ViewProps } from "react-native";

import { haptics } from "@/feedback/haptics";
import { getPlayer, usePlayer } from "./index";
import { isActiveState } from "./nowPraying";

type MagicTapProps = Pick<ViewProps, "accessibilityActions" | "onAccessibilityAction">;

const NONE: MagicTapProps = {};

/**
 * Pause or resume the prayer under way (Magic Tap, the Now praying element's action, the
 * in-page player's). True when there was one to pause or resume.
 */
export function togglePrayAlong(): boolean {
  const s = usePlayer.getState();
  if (!isActiveState(s.state)) return false;
  if (s.state === "paused") getPlayer().resume();
  else getPlayer().pause();
  haptics.selection();
  return true;
}

/** Pure and tested: the Magic Tap props while a prayer is under way (none otherwise). */
export function magicTapProps(active: boolean): MagicTapProps {
  if (!active) return NONE;
  return {
    accessibilityActions: [{ name: "magicTap" }],
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === "magicTap") togglePrayAlong();
    },
  };
}

/**
 * Magic Tap (the two-finger double tap) pauses and resumes Pray along (DESIGN-1.1 §4.7; S3).
 * S1 spreads it on the root view in app/_layout.tsx. While nothing is being prayed the app
 * leaves Magic Tap to the system (it plays or pauses other audio).
 */
export function useMagicTapPrayAlong(): MagicTapProps {
  const active = usePlayer((s) => isActiveState(s.state));
  return useMemo(() => magicTapProps(active), [active]);
}
