import type { NativeStackNavigationOptions } from "expo-router";
import { useMemo } from "react";

import { useReduceMotion } from "@/a11y";
import { useTheme } from "@/theme";

/**
 * Pure and tested: how a page arrives. 1.2 (the owner's "pages from a bookshelf"): every page
 * slides in from the right across the whole width, the menu and each choice in it too, and
 * Back slides it out again. With Reduce Motion nothing slides: the page cross-fades.
 */
export function stackAnimation(reduceMotion: boolean): NativeStackNavigationOptions["animation"] {
  return reduceMotion ? "fade" : "slide_from_right";
}

/**
 * What every stack in the app shares (the root stack and the four tab stacks): no navigator
 * header (each Screen draws its own), the paper behind every page (no grey card flash on a
 * push), a slide from the right (a cross-fade while Reduce Motion is on), and the iOS
 * left-edge swipe that goes back (the X or Back arrow does the same).
 */
export function useStackOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  return useMemo(
    () => ({
      headerShown: false,
      contentStyle: { backgroundColor: colors.paper },
      animation: stackAnimation(reduceMotion),
      gestureEnabled: true,
    }),
    [colors.paper, reduceMotion],
  );
}
