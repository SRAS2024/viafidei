import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { useTheme } from "@/theme";

export type IconName =
  | "today"
  | "prayers"
  | "calendar"
  | "parish"
  | "profile"
  | "search"
  | "back"
  | "chevronRight"
  | "chevronDown"
  | "close";

/**
 * Line icons in the website's style (1.5 stroke, round joins). Always decorative: the control
 * that holds an icon carries the words, so icons are hidden from screen readers.
 */
export function Icon({
  name,
  size = 24,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  const stroke = color ?? colors.ink;
  const p = {
    stroke,
    strokeWidth: 1.5,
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
      {name === "today" && (
        <>
          <Circle cx="12" cy="12" r="4" {...p} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
            const r = (a * Math.PI) / 180;
            return (
              <Line
                key={a}
                x1={12 + 6.5 * Math.cos(r)}
                y1={12 + 6.5 * Math.sin(r)}
                x2={12 + 9 * Math.cos(r)}
                y2={12 + 9 * Math.sin(r)}
                {...p}
              />
            );
          })}
        </>
      )}
      {name === "prayers" && (
        <>
          <Path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z" {...p} />
          <Path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18" {...p} />
          <Line x1="11.5" y1="6.5" x2="11.5" y2="12" {...p} />
          <Line x1="9.5" y1="8.3" x2="13.5" y2="8.3" {...p} />
        </>
      )}
      {name === "calendar" && (
        <>
          <Rect x="3.5" y="5" width="17" height="15" rx="1.5" {...p} />
          <Line x1="3.5" y1="9.5" x2="20.5" y2="9.5" {...p} />
          <Line x1="8" y1="3" x2="8" y2="6.5" {...p} />
          <Line x1="16" y1="3" x2="16" y2="6.5" {...p} />
          <Line x1="12" y1="12" x2="12" y2="17.5" {...p} />
          <Line x1="9.5" y1="14" x2="14.5" y2="14" {...p} />
        </>
      )}
      {name === "parish" && (
        <>
          <Line x1="12" y1="2.5" x2="12" y2="7" {...p} />
          <Line x1="10.3" y1="4" x2="13.7" y2="4" {...p} />
          <Path d="M7 20.5V11l5-4 5 4v9.5" {...p} />
          <Path d="M3.5 20.5h17" {...p} />
          <Path d="M10.2 20.5v-4a1.8 1.8 0 0 1 3.6 0v4" {...p} />
        </>
      )}
      {name === "profile" && (
        <>
          <Circle cx="12" cy="8.5" r="3.5" {...p} />
          <Path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" {...p} />
        </>
      )}
      {name === "search" && (
        <>
          <Circle cx="10.5" cy="10.5" r="6" {...p} />
          <Line x1="15" y1="15" x2="20" y2="20" {...p} />
        </>
      )}
      {name === "back" && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === "chevronRight" && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === "chevronDown" && <Path d="M5 9l7 7 7-7" {...p} />}
      {name === "close" && (
        <>
          <Line x1="6" y1="6" x2="18" y2="18" {...p} />
          <Line x1="18" y1="6" x2="6" y2="18" {...p} />
        </>
      )}
    </Svg>
  );
}
