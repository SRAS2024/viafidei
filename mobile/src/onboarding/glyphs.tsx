import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

/**
 * The first-open steps' glyphs (DESIGN-1.1 §3.2): a 72 pt circle in the soft accent with a
 * 32 pt line glyph in the accent, in the app's icon style (1.5 strokes, round ends).
 * Decorative: the heading says what the step is.
 */
export type GlyphName = "location" | "bell";

export function StepGlyph({
  name,
  color,
  background,
}: {
  name: GlyphName;
  color: string;
  background: string;
}) {
  const p = {
    stroke: color,
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <View
      testID={`glyph-${name}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: background,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
      }}
    >
      <Svg width={32} height={32} viewBox="0 0 24 24" accessible={false}>
        {name === "location" ? (
          <>
            {/* "Near me": a position mark with its four ticks. */}
            <Circle cx="12" cy="12" r="7" {...p} />
            <Circle cx="12" cy="12" r="2.6" {...p} />
            <Line x1="12" y1="2" x2="12" y2="5" {...p} />
            <Line x1="12" y1="19" x2="12" y2="22" {...p} />
            <Line x1="2" y1="12" x2="5" y2="12" {...p} />
            <Line x1="19" y1="12" x2="22" y2="12" {...p} />
          </>
        ) : (
          <>
            <Path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z" {...p} />
            <Path d="M10 20.5a2 2 0 0 0 4 0" {...p} />
            <Line x1="12" y1="3.5" x2="12" y2="5.5" {...p} />
          </>
        )}
      </Svg>
    </View>
  );
}
