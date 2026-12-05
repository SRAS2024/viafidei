import type { NativeStackNavigationOptions } from "expo-router";
import { useMemo } from "react";

import { useReduceMotion } from "@/a11y";
import { useTheme } from "@/theme";

/**
 * What every stack in the app shares (the root stack and the five tab stacks): no navigator
 * header (each Screen draws its own), the paper behind every page (no grey card flash on a
 * push), and no slide while Reduce Motion is on.
 */
export function useStackOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  return useMemo(
    () => ({
      headerShown: false,
      contentStyle: { backgroundColor: colors.paper },
      animation: reduceMotion ? "none" : "default",
    }),
    [colors.paper, reduceMotion],
  );
}
