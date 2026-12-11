import type { ReactElement } from "react";
import { Animated, Image, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/theme";
import {
  CATHEDRAL_ASPECT,
  colourWindow,
  DOOR_LIGHT,
  DOOR_SWING_DEG,
  drawingInk,
  stageGeometry,
  type Rect as Box,
} from "./cathedralArt";
import { BLOOM, LEGIBLE } from "./landingMotion";

/** The drawing's proportions (1.3: the owner's cathedral, the building and its stairs). */
export { CATHEDRAL_ASPECT };

/** The owner's picture (tools/make-cathedral-sketch.py: the PNG he sent, as a JPEG). */
const PICTURE_FILE = require("../../assets/onboarding/cathedral.jpg");
/** The line drawing made from it (the same script): black ink at 64 opacities, tinted here. */
const DRAWING_FILE = require("../../assets/onboarding/cathedral-sketch.png");

/**
 * How far the picture's edges melt into the paper (shares of the width and height of the box
 * it shows in: the whole picture, or in the gentle entering the drawing's own box; cathedralArt.ts
 * colourWindow): wide, so the colour seems to rise out of the drawing rather than arrive as a
 * dark card on the page.
 */
export const PICTURE_FEATHER = { side: 0.15, top: 0.13, bottom: 0.13 } as const;

/** Decorative everywhere: hidden from VoiceOver and TalkBack, and never touchable. */
const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants" as const,
  pointerEvents: "none" as const,
};

/**
 * The edges of the box the picture shows in (`box`, in the picture's own points) melt into the
 * page's paper while it is smaller than the screen (the full entering's first moments, the
 * whole gentle one): never a dark rectangle sitting on the ivory.
 */
function Feather({ box, scheme }: { box: Box; scheme: "light" | "dark" }): ReactElement {
  const { colors } = useTheme();
  const side = box.width * PICTURE_FEATHER.side;
  const top = box.height * PICTURE_FEATHER.top;
  const bottom = box.height * PICTURE_FEATHER.bottom;
  const fade = (id: string, color: string, x2: number, y2: number, flip = false) => (
    <LinearGradient
      id={id}
      x1={flip ? String(x2) : "0"}
      y1={flip ? String(y2) : "0"}
      x2={flip ? "0" : String(x2)}
      y2={flip ? "0" : String(y2)}
    >
      <Stop offset="0" stopColor={color} stopOpacity={1} />
      <Stop offset="0.45" stopColor={color} stopOpacity={0.4} />
      <Stop offset="1" stopColor={color} stopOpacity={0} />
    </LinearGradient>
  );
  const dark = scheme === "dark";
  return (
    <Svg
      testID="cathedral-feather"
      width={box.width}
      height={box.height}
      style={{ position: "absolute", left: box.x, top: box.y }}
      accessible={false}
    >
      <Defs>
        {fade("vfCathedralL", colors.paper, 1, 0)}
        {fade("vfCathedralR", colors.paper, 1, 0, true)}
        {fade("vfCathedralT", dark ? colors.paper : colors.paperGradientTop, 0, 1)}
        {fade("vfCathedralB", dark ? colors.paper : colors.paperGradientBottom, 0, 1, true)}
      </Defs>
      <Rect x={0} y={0} width={side} height={box.height} fill="url(#vfCathedralL)" />
      <Rect x={box.width - side} y={0} width={side} height={box.height} fill="url(#vfCathedralR)" />
      <Rect x={0} y={0} width={box.width} height={top} fill="url(#vfCathedralT)" />
      <Rect
        x={0}
        y={box.height - bottom}
        width={box.width}
        height={bottom}
        fill="url(#vfCathedralB)"
      />
    </Svg>
  );
}

/**
 * The landing's cathedral (1.3, A1: the owner's picture). At rest it is the line drawing made
 * from his picture, in the theme's ink. The entering plays it in layers, every value on the
 * native driver:
 * - `colour` 0 → 1: the picture itself (the whole frame: night sky to cobbles, its edges melting
 *   into the paper) comes in over the drawing; the two register exactly. `clipToDrawing` (the
 *   gentle entering, where nothing zooms): only inside the drawing's own box, its edges melting
 *   there, so the colour comes in where the drawing rests and never reaches the lockup above
 *   it or the buttons' place below (cathedralArt.ts colourWindow);
 * - `doors` 0 → 1: the two leaves, cut from the same picture, turn on their outer hinges away
 *   from the viewer, onto warm light (gold at the edges, ivory at its heart);
 * - `bloom` 0 → 1: that light blooms out of the doorway until it covers the screen
 *   (`bloomTo`: its last scale, landingMotion.ts bloomReach).
 * The zoom toward the doors is the Landing's (a transform on this view). Decorative: hidden from
 * VoiceOver and TalkBack, never touchable.
 */
export function CathedralStage({
  width,
  colour,
  doors,
  bloom,
  bloomTo = 1,
  clipToDrawing = false,
}: {
  width: number;
  colour: Animated.Value;
  doors: Animated.Value;
  bloom: Animated.Value;
  bloomTo?: number;
  clipToDrawing?: boolean;
}): ReactElement {
  const { colors, scheme } = useTheme();
  const g = stageGeometry(width);
  const ink = drawingInk(scheme, colors);
  // The box the colour shows in, in the picture's own points (where its edges melt).
  const shown = colourWindow(g, clipToDrawing ? "drawing" : "picture");
  const feather = {
    x: shown.x - g.picture.x,
    y: shown.y - g.picture.y,
    width: shown.width,
    height: shown.height,
  };

  // The light behind the doors shows once they begin to move (the leaves cover it until then).
  const lit = doors.interpolate({
    inputRange: [0, 0.02],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const leaves = (["left", "right"] as const).map((side) => {
    const leaf = g.leaves[side];
    // Each turns about its outer edge (the hinge), away from the viewer: an inward swing.
    const sign = side === "left" ? 1 : -1;
    const turn = doors.interpolate({
      inputRange: [0, 1],
      outputRange: ["0deg", `${sign * DOOR_SWING_DEG}deg`],
    });
    return (
      // Each leaf turns inside a flat frame of its own, kept as a real view (never flattened
      // away). iOS sorts by depth the layers that share a parent with a 3D-turned one: a leaf
      // turning away from the viewer sank behind the picture's own plane and vanished, and the
      // light flickered against the picture. In its own frame the turn is drawn flat into the
      // frame, and the picture, the light and the leaves keep their order.
      <View
        key={side}
        testID={`cathedral-door-${side}-frame`}
        collapsable={false}
        pointerEvents="none"
        style={{
          position: "absolute",
          left: leaf.x,
          top: leaf.y,
          width: leaf.width,
          height: leaf.height,
        }}
      >
        <Animated.View
          testID={`cathedral-door-${side}`}
          style={{
            width: leaf.width,
            height: leaf.height,
            overflow: "hidden",
            transform: [
              { perspective: g.perspective },
              { translateX: (-sign * leaf.width) / 2 },
              { rotateY: turn },
              { translateX: (sign * leaf.width) / 2 },
            ],
          }}
        >
          {/* The leaf is the picture itself, seen through the leaf's own box. */}
          <Image
            source={PICTURE_FILE}
            fadeDuration={0}
            resizeMethod="scale"
            accessibilityIgnoresInvertColors
            style={{
              position: "absolute",
              left: -leaf.x,
              top: -leaf.y,
              width: g.picture.width,
              height: g.picture.height,
            }}
          />
        </Animated.View>
      </View>
    );
  });

  // The bloom: a disc of light centred on the doors, solid at its heart.
  const across = BLOOM.across * g.doors.height;
  const glow = bloom.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 1, 1],
    extrapolate: "clamp",
  });
  const grow = bloom.interpolate({ inputRange: [0, 1], outputRange: [BLOOM.from, bloomTo] });

  return (
    <View testID="cathedral" {...HIDDEN} style={{ width, height: g.height, alignSelf: "center" }}>
      <Image
        testID="cathedral-drawing"
        source={DRAWING_FILE}
        fadeDuration={0}
        resizeMode="stretch"
        accessibilityIgnoresInvertColors
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height: g.height,
          tintColor: ink.color,
          opacity: ink.opacity,
        }}
      />
      {/* The drawing's own box: in the gentle entering it clips the picture, its light and its
          leaves to where the drawing rests; else the picture reaches past it (the sky, the
          cobbles) for the zoom to spread. Always a real view, so the picture never moves to
          another parent as the entering begins. */}
      <View
        testID="cathedral-window"
        collapsable={false}
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height: g.height,
          overflow: clipToDrawing ? "hidden" : "visible",
        }}
      >
        <Animated.View
          testID="cathedral-picture"
          style={{
            position: "absolute",
            left: g.picture.x,
            top: g.picture.y,
            width: g.picture.width,
            height: g.picture.height,
            opacity: colour,
          }}
        >
          <Image
            source={PICTURE_FILE}
            fadeDuration={0}
            resizeMethod="scale"
            accessibilityIgnoresInvertColors
            style={{ width: g.picture.width, height: g.picture.height }}
          />
          <Feather box={feather} scheme={scheme} />
          <Animated.View
            testID="cathedral-light"
            style={{
              position: "absolute",
              left: g.doors.x,
              top: g.doors.y,
              width: g.doors.width,
              height: g.doors.height,
              opacity: lit,
            }}
          >
            <Svg width={g.doors.width} height={g.doors.height} accessible={false}>
              <Defs>
                <RadialGradient id="vfDoorLight" cx="50%" cy="58%" rx="72%" ry="62%">
                  <Stop offset="0" stopColor={DOOR_LIGHT.heart} />
                  <Stop offset="0.5" stopColor={DOOR_LIGHT.warm} />
                  <Stop offset="1" stopColor={DOOR_LIGHT.gold} />
                </RadialGradient>
              </Defs>
              <Rect
                x={0}
                y={0}
                width={g.doors.width}
                height={g.doors.height}
                fill="url(#vfDoorLight)"
              />
            </Svg>
          </Animated.View>
          {leaves}
        </Animated.View>
      </View>
      <Animated.View
        testID="cathedral-bloom"
        style={{
          position: "absolute",
          left: g.doorCentre.x - across / 2,
          top: g.doorCentre.y - across / 2,
          width: across,
          height: across,
          opacity: glow,
          transform: [{ scale: grow }],
        }}
      >
        <Svg width={across} height={across} accessible={false}>
          <Defs>
            <RadialGradient id="vfDoorBloom" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={DOOR_LIGHT.heart} stopOpacity={1} />
              <Stop offset={String(BLOOM.heart)} stopColor={DOOR_LIGHT.heart} stopOpacity={1} />
              <Stop offset="0.62" stopColor={DOOR_LIGHT.warm} stopOpacity={0.85} />
              <Stop offset="0.82" stopColor={DOOR_LIGHT.gold} stopOpacity={0.35} />
              <Stop offset="1" stopColor={DOOR_LIGHT.gold} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={across / 2} cy={across / 2} r={across / 2} fill="url(#vfDoorBloom)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * The night shade (the entering; landingMotion.ts LEGIBLE): a soft black over the top of the
 * screen while the night picture is behind the lockup, so the lockup stays legible over the
 * stone. `opacity` is the entering's night (0 at rest). Decorative: hidden, never touchable.
 */
export function NightShade({
  width,
  height,
  opacity,
}: {
  width: number;
  height: number;
  opacity: Animated.WithAnimatedValue<number>;
}): ReactElement {
  const most = LEGIBLE.shade.opacity;
  return (
    <Animated.View
      testID="landing-night-shade"
      {...HIDDEN}
      style={{ position: "absolute", left: 0, top: 0, width, height, zIndex: 2, opacity }}
    >
      <Svg width={width} height={height} accessible={false}>
        <Defs>
          <LinearGradient id="vfNightShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity={most} />
            <Stop offset="0.55" stopColor="#000000" stopOpacity={most * 0.55} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#vfNightShade)" />
      </Svg>
    </Animated.View>
  );
}
