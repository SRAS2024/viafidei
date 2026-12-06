import type { ComponentType, ReactElement } from "react";
import { Animated, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { useTheme } from "@/theme";
import {
  CATHEDRAL,
  CATHEDRAL_ASPECT,
  CATHEDRAL_FILLS,
  CATHEDRAL_VIEWBOX,
  cathedralColor,
  cathedralColors,
  cathedralOpacity,
  cathedralPoint,
  DOORWAY,
  fillOpacity,
  isDoorSeam,
  type CathedralElement,
  type Scheme,
} from "./cathedralArt";

/** The drawing's proportions (viewBox 0 -4 260 144, DESIGN-1.1 §3.4). */
export { CATHEDRAL_ASPECT };

const SHAPES = { line: Line, rect: Rect, path: Path, circle: Circle, ellipse: Ellipse } as const;

type LineColors = Parameters<typeof cathedralColor>[2];

function draw(
  e: CathedralElement,
  key: number,
  scheme: Scheme,
  colors: LineColors,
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

/** Decorative everywhere: hidden from VoiceOver and TalkBack, and never touchable. */
const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants" as const,
  pointerEvents: "none" as const,
};

/**
 * The Augustine Journal's cathedral in Via Fidei's colours (S1): ink lines on the paper
 * (ivory in dark), the finials' and the door's crosses in the accent blue. Decorative: hidden
 * from VoiceOver and TalkBack. In 1.2 it is drawn only on the signed-out landing.
 */
export function Cathedral({
  width,
  hero = false,
}: {
  width: number;
  /** The landing's large drawing: its ink a little stronger (light theme). */
  hero?: boolean;
}): ReactElement {
  const { colors, scheme } = useTheme();
  const height = Math.round(width * CATHEDRAL_ASPECT);
  return (
    <View testID="cathedral" {...HIDDEN} style={{ width, height, alignSelf: "center" }}>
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

/** One door leaf's own box, in the drawing's units, as an Svg viewBox. */
function leafBox(leaf: typeof DOORWAY.left | typeof DOORWAY.right): string {
  return `${leaf.x} ${leaf.y} ${leaf.width} ${leaf.height}`;
}

/**
 * The cathedral as the landing's stage (1.2, the entering animation), the same drawing in
 * layers: the colour (it paints itself in from the ground up as `colour` goes 0 → 1), the
 * doorway's lit ivory interior, the two door leaves (each turns on its hinge as `doors` goes
 * 0 → 1, opening inward), and the line art over everything. At rest (both 0) it is exactly
 * the line drawing above. The view never takes touches and is hidden from screen readers.
 */
export function CathedralStage({
  width,
  colour,
  doors,
}: {
  width: number;
  colour: Animated.Value;
  doors: Animated.Value;
}): ReactElement {
  const { colors, scheme } = useTheme();
  const paint = cathedralColors(scheme);
  const height = Math.round(width * CATHEDRAL_ASPECT);
  const svg = {
    width,
    height,
    viewBox: CATHEDRAL_VIEWBOX,
    preserveAspectRatio: "xMidYMid meet",
    accessible: false,
  } as const;
  // The colour rises from the ground: a window moving up over the painted drawing, which is
  // held still by the opposite move (both on the native driver).
  const wipeWindow = colour.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  const wipeHold = colour.interpolate({ inputRange: [0, 1], outputRange: [-height, 0] });
  // The doors take their colour as the paint passes them (they stand on the ground).
  const doorPaint = colour.interpolate({
    inputRange: [0, 0.36],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  // The interior shows once the doors begin to move (they are painted, so opaque, by then).
  const lit = doors.interpolate({
    inputRange: [0, 0.01, 1],
    outputRange: [0, 1, 1],
    extrapolate: "clamp",
  });
  const leaves = (["left", "right"] as const).map((side) => {
    const leaf = DOORWAY[side];
    const at = cathedralPoint(width, leaf.x, leaf.y);
    const w = (leaf.width * width) / 260;
    const h = (leaf.height * width) / 260;
    // Each turns about its outer edge (the hinge), away from the viewer: an inward swing.
    const sign = side === "left" ? 1 : -1;
    const turn = doors.interpolate({
      inputRange: [0, 1],
      outputRange: ["0deg", `${sign * 84}deg`],
    });
    const seam = CATHEDRAL.find(isDoorSeam)!;
    const free = side === "left" ? leaf.x + leaf.width : leaf.x;
    return (
      <Animated.View
        key={side}
        testID={`cathedral-door-${side}`}
        style={{
          position: "absolute",
          left: at.x,
          top: at.y,
          width: w,
          height: h,
          transform: [
            { perspective: 260 },
            { translateX: (-sign * w) / 2 },
            { rotateY: turn },
            { translateX: (sign * w) / 2 },
          ],
        }}
      >
        <Animated.View style={{ position: "absolute", left: 0, top: 0, opacity: doorPaint }}>
          <Svg width={w} height={h} viewBox={leafBox(leaf)} accessible={false}>
            <Path d={leaf.d} fill={paint.door} />
            {[108, 120].map((y) => (
              <Line
                key={y}
                x1={leaf.x + 1}
                y1={y}
                x2={leaf.x + leaf.width - 1}
                y2={y}
                stroke={paint.doorRail}
                strokeWidth={0.35}
                opacity={0.6}
              />
            ))}
            <Circle
              cx={side === "left" ? 128.4 : 131.6}
              cy={112}
              r={0.75}
              stroke={paint.gold}
              strokeWidth={0.35}
              fill="none"
            />
          </Svg>
        </Animated.View>
        <Svg width={w} height={h} viewBox={leafBox(leaf)} accessible={false}>
          {/* The seam of the source drawing, on each leaf's free edge. */}
          <Line
            x1={free}
            y1={130}
            x2={free}
            y2={84}
            stroke={cathedralColor("line", scheme, colors)}
            strokeWidth={0.25}
            opacity={cathedralOpacity(seam, scheme, false, true)}
          />
        </Svg>
      </Animated.View>
    );
  });
  return (
    <View testID="cathedral" {...HIDDEN} style={{ width, height, alignSelf: "center" }}>
      <Animated.View
        testID="cathedral-colour"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height,
          overflow: "hidden",
          transform: [{ translateY: wipeWindow }],
        }}
      >
        <Animated.View style={{ transform: [{ translateY: wipeHold }] }}>
          <Svg {...svg}>
            {CATHEDRAL_FILLS.map((f, i) => {
              const Shape = SHAPES[f.el] as ComponentType<Record<string, unknown>>;
              return <Shape key={i} {...f.a} fill={paint[f.role]} opacity={fillOpacity(f.role)} />;
            })}
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View
        testID="cathedral-interior"
        style={{ position: "absolute", left: 0, top: 0, opacity: lit }}
      >
        <Svg {...svg}>
          <Defs>
            <RadialGradient id="lit" cx="130" cy="112" r="24" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={paint.lit} />
              <Stop offset="1" stopColor={paint.litEdge} />
            </RadialGradient>
          </Defs>
          <Path d={DOORWAY.opening} fill="url(#lit)" />
        </Svg>
      </Animated.View>
      {leaves}
      <View style={{ position: "absolute", left: 0, top: 0 }}>
        <Svg {...svg}>
          {CATHEDRAL.map((e, i) =>
            isDoorSeam(e) ? null : draw(e, i, scheme, colors, false, true),
          )}
        </Svg>
      </View>
    </View>
  );
}
