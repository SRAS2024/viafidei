import type { ComponentType, ReactElement } from "react";
import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from "react-native-svg";

import { useTheme } from "@/theme";
import {
  CATHEDRAL,
  CATHEDRAL_VIEWBOX,
  cathedralColor,
  cathedralOpacity,
  type CathedralElement,
  type Scheme,
} from "./cathedralArt";

/** The drawing's proportions (viewBox 0 -4 260 144, DESIGN-1.1 §3.4). */
export const CATHEDRAL_ASPECT = 144 / 260;

const SHAPES = { line: Line, rect: Rect, path: Path, circle: Circle, ellipse: Ellipse } as const;

function draw(
  e: CathedralElement,
  key: number,
  scheme: Scheme,
  colors: Parameters<typeof cathedralColor>[2],
  inGroup: boolean,
  hero: boolean,
): ReactElement {
  const opacity = cathedralOpacity(e, scheme, inGroup, hero);
  if (e.el === "g") {
    return (
      <G key={key} opacity={opacity}>
        {(e.children ?? []).map((c, i) => draw(c, i, scheme, colors, true, hero))}
      </G>
    );
  }
  const color = cathedralColor(e.role, scheme, colors);
  const { fill, ...geometry } = e.a;
  const filled = fill === "currentColor";
  const Shape = SHAPES[e.el] as ComponentType<Record<string, unknown>>;
  return (
    <Shape
      key={key}
      {...geometry}
      // Strokes are the drawing's lines; the two filled shapes have no stroke.
      stroke={filled ? undefined : color}
      fill={filled ? color : "none"}
      opacity={opacity}
    />
  );
}

/**
 * The Augustine Journal's cathedral in Via Fidei's colours (S1; the welcome screen and the
 * signed-out Profile): ink lines on the paper (ivory in dark), the finials' and the door's
 * crosses in the accent blue. Decorative: hidden from VoiceOver and TalkBack.
 */
export function Cathedral({
  width,
  hero = false,
}: {
  width: number;
  /** The welcome's large drawing: its ink a little stronger (light theme). */
  hero?: boolean;
}): ReactElement {
  const { colors, scheme } = useTheme();
  const height = Math.round(width * CATHEDRAL_ASPECT);
  return (
    <View
      testID="cathedral"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width, height, alignSelf: "center" }}
    >
      <Svg
        width={width}
        height={height}
        viewBox={CATHEDRAL_VIEWBOX}
        preserveAspectRatio="xMidYMid meet"
        accessible={false}
      >
        {CATHEDRAL.map((e, i) => draw(e, i, scheme, colors, false, hero))}
      </Svg>
    </View>
  );
}
