import Svg, { Circle, Line, Path } from "react-native-svg";

import { useTheme } from "@/theme";

/**
 * The line glyphs the Parish tab and Profile need beyond the shared set (src/components/
 * Icon.tsx, S3's): the web view's toolbar, the parish card's menu, the avatar's pencil, and
 * the "opens outside" arrow. Same drawing rules as Icon (24 grid, 1.5 stroke,
 * round joins). Always decorative: the control that holds one carries the words.
 */
export type GlyphName = "back" | "forward" | "reload" | "stop" | "external" | "more" | "pencil";

export function Glyph({
  name,
  size = 24,
  color,
  strokeWidth = 1.5,
}: {
  name: GlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const { colors } = useTheme();
  const p = {
    stroke: color ?? colors.ink,
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      aria-hidden
    >
      {name === "back" && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === "forward" && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === "reload" && (
        <>
          <Path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" {...p} />
          <Path d="M19.5 4.5v4.2h-4.2" {...p} />
        </>
      )}
      {name === "stop" && (
        <>
          <Line x1="6.5" y1="6.5" x2="17.5" y2="17.5" {...p} />
          <Line x1="17.5" y1="6.5" x2="6.5" y2="17.5" {...p} />
        </>
      )}
      {name === "external" && (
        <>
          <Path d="M13.5 4.5h6v6" {...p} />
          <Line x1="19.5" y1="4.5" x2="11" y2="13" {...p} />
          <Path d="M17.5 14v4.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1H10" {...p} />
        </>
      )}
      {name === "more" && (
        <>
          <Circle cx="6" cy="12" r="1.25" {...p} fill={p.stroke} />
          <Circle cx="12" cy="12" r="1.25" {...p} fill={p.stroke} />
          <Circle cx="18" cy="12" r="1.25" {...p} fill={p.stroke} />
        </>
      )}
      {name === "pencil" && (
        <>
          <Path d="M15.5 5.5l3 3L9 18l-4 1 1-4z" {...p} />
          <Line x1="13.5" y1="7.5" x2="16.5" y2="10.5" {...p} />
        </>
      )}
    </Svg>
  );
}
