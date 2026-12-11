import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";

import { useReduceMotion } from "@/a11y";
import { useTheme } from "@/theme";

/** The three drawings the header's leading button moves between (E3, E4). */
export type Glyph = "menu" | "close" | "arrow";

/** One line of a drawing on the 24-unit grid: its centre, length, angle and opacity. */
type Bar = { cx: number; cy: number; len: number; rot: number; op: number };

/**
 * Pure and tested: each drawing as three lines, the same lines as Icon.tsx's menu, close and
 * arrowLeft. A line keeps its place in the list from one drawing to the next, so the ≡'s top
 * and bottom lines cross into the X as the menu arrives, and the X's arms fold back into the
 * arrow's head while the shaft draws in.
 */
export const GLYPHS: Readonly<Record<Glyph, readonly [Bar, Bar, Bar]>> = {
  menu: [
    { cx: 12, cy: 7, len: 16, rot: 0, op: 1 },
    { cx: 12, cy: 12, len: 16, rot: 0, op: 1 },
    { cx: 12, cy: 17, len: 16, rot: 0, op: 1 },
  ],
  close: [
    { cx: 12, cy: 12, len: 17, rot: 45, op: 1 },
    { cx: 12, cy: 12, len: 1, rot: 0, op: 0 },
    { cx: 12, cy: 12, len: 17, rot: -45, op: 1 },
  ],
  arrow: [
    { cx: 7.75, cy: 15.25, len: 9.2, rot: 45, op: 1 },
    { cx: 12.25, cy: 12, len: 14.5, rot: 0, op: 1 },
    { cx: 7.75, cy: 8.75, len: 9.2, rot: -45, op: 1 },
  ],
};

/** The longest line; the others are drawn as it, scaled along their length. */
const BAR = 17;
const STROKE = 1.5;
/** As long as a push takes, so the X is drawn when the page has arrived. */
export const MORPH_MS = 320;

/**
 * The header's leading icon, drawn with three lines that move from one drawing to another
 * (the ≡ turning into the X as the menu slides in, the X into the back arrow as a chosen page
 * slides in). With Reduce Motion it is simply the second drawing. Always decorative: the
 * button around it carries the words.
 */
export function MorphIcon({
  from,
  to,
  size = 24,
  color,
}: {
  from: Glyph;
  to: Glyph;
  size?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const still = from === to;
  const [progress] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still || reduceMotion) {
      progress.setValue(1);
      return undefined;
    }
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: MORPH_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [still, reduceMotion, progress]);
  const u = size / 24;
  const ink = color ?? colors.ink;
  const between = (a: number, b: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  return (
    <View
      testID={`morph-${to}`}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      {[0, 1, 2].map((i) => {
        const a = GLYPHS[from][i]!;
        const b = GLYPHS[to][i]!;
        return (
          <Animated.View
            key={i}
            // Which drawing it set out from (tests: the X that became the arrow, M2.2).
            testID={i === 0 ? `morph-from-${from}` : undefined}
            style={{
              position: "absolute",
              left: (12 - BAR / 2) * u,
              top: (12 - STROKE / 2) * u,
              width: BAR * u,
              height: STROKE * u,
              borderRadius: (STROKE / 2) * u,
              backgroundColor: ink,
              opacity: between(a.op, b.op),
              transform: [
                { translateX: between((a.cx - 12) * u, (b.cx - 12) * u) },
                { translateY: between((a.cy - 12) * u, (b.cy - 12) * u) },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [`${a.rot}deg`, `${b.rot}deg`],
                  }),
                },
                { scaleX: between(a.len / BAR, b.len / BAR) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
