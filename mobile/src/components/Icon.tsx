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
  | "chevronLeft"
  | "check"
  | "megaphone"
  | "pause"
  | "play"
  | "stop"
  | "minus"
  | "plus"
  | "close"
  | "external"
  | "sliders";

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
      {name === "chevronLeft" && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === "check" && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} strokeWidth={2} />}
      {name === "megaphone" && (
        <>
          <Path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1z" {...p} />
          <Path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" {...p} />
          <Path d="M18 7a7 7 0 0 1 0 10" {...p} />
        </>
      )}
      {name === "play" && <Path d="M8 5.5v13l10.5-6.5z" {...p} />}
      {name === "pause" && (
        <>
          <Line x1="9" y1="6" x2="9" y2="18" {...p} strokeWidth={2} />
          <Line x1="15" y1="6" x2="15" y2="18" {...p} strokeWidth={2} />
        </>
      )}
      {name === "stop" && <Rect x="6.5" y="6.5" width="11" height="11" rx="1" {...p} />}
      {name === "minus" && <Line x1="6" y1="12" x2="18" y2="12" {...p} strokeWidth={2} />}
      {name === "plus" && (
        <>
          <Line x1="6" y1="12" x2="18" y2="12" {...p} strokeWidth={2} />
          <Line x1="12" y1="6" x2="12" y2="18" {...p} strokeWidth={2} />
        </>
      )}
      {name === "external" && (
        <>
          <Path d="M13.5 5.5H18.5V10.5" {...p} />
          <Line x1="18.5" y1="5.5" x2="11" y2="13" {...p} />
          <Path
            d="M16.5 13.5v4a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5V9.5A1.5 1.5 0 0 1 7 8h4"
            {...p}
          />
        </>
      )}
      {name === "sliders" && (
        <>
          <Line x1="4" y1="8" x2="6.8" y2="8" {...p} />
          <Line x1="11.2" y1="8" x2="20" y2="8" {...p} />
          <Circle cx="9" cy="8" r="2.2" {...p} />
          <Line x1="4" y1="16" x2="12.8" y2="16" {...p} />
          <Line x1="17.2" y1="16" x2="20" y2="16" {...p} />
          <Circle cx="15" cy="16" r="2.2" {...p} />
        </>
      )}
      {name === "close" && (
        <>
          <Line x1="6" y1="6" x2="18" y2="18" {...p} />
          <Line x1="18" y1="6" x2="6" y2="18" {...p} />
        </>
      )}
    </Svg>
  );
}
