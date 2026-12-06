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
  | "sliders"
  // 1.2: the Explore header, the bookshelf menu, the bell and My Content.
  | "bell"
  | "menu"
  | "arrowLeft"
  | "star"
  | "starFilled"
  | "download"
  | "book"
  | "bookmark"
  | "trash"
  | "edit"
  | "clock"
  | "checkCircle"
  // The website's share mark (ShareButton) and map pin (MapsAddressLink, Use my location).
  | "share"
  | "pin"
  // 1.3: the journal's More (three dots) in the header.
  | "more";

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
      {name === "bell" && (
        <>
          <Path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" {...p} />
          <Path d="M10 20.5a2.2 2.2 0 0 0 4 0" {...p} />
        </>
      )}
      {name === "menu" && (
        <>
          <Line x1="4" y1="7" x2="20" y2="7" {...p} />
          <Line x1="4" y1="12" x2="20" y2="12" {...p} />
          <Line x1="4" y1="17" x2="20" y2="17" {...p} />
        </>
      )}
      {name === "arrowLeft" && (
        <>
          <Line x1="19.5" y1="12" x2="5" y2="12" {...p} />
          <Path d="M11 5.5L4.5 12l6.5 6.5" {...p} />
        </>
      )}
      {(name === "star" || name === "starFilled") && (
        <Path
          d="M12 3.8l2.5 5.2 5.6.8-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"
          {...p}
          fill={name === "starFilled" ? stroke : "none"}
        />
      )}
      {name === "download" && (
        <>
          <Line x1="12" y1="4" x2="12" y2="15" {...p} />
          <Path d="M7.5 10.5L12 15l4.5-4.5" {...p} />
          <Path d="M5 19.5h14" {...p} />
        </>
      )}
      {name === "book" && (
        <>
          <Path
            d="M12 6.5C10 5 7.2 4.5 4 4.8v13.5c3.2-.3 6 .2 8 1.7 2-1.5 4.8-2 8-1.7V4.8c-3.2-.3-6 .2-8 1.7z"
            {...p}
          />
          <Line x1="12" y1="6.5" x2="12" y2="20" {...p} />
        </>
      )}
      {name === "bookmark" && <Path d="M6.5 3.5h11v17L12 16.5l-5.5 4z" {...p} />}
      {name === "trash" && (
        <>
          <Path d="M4.5 6.5h15" {...p} />
          <Path d="M9.5 6.5V4.5h5v2" {...p} />
          <Path d="M6.5 6.5l1 13.5h9l1-13.5" {...p} />
        </>
      )}
      {name === "edit" && (
        <>
          <Path d="M4.5 19.5l1-4 10.5-10.5 3 3L8.5 18.5z" {...p} />
          <Line x1="14" y1="7" x2="17" y2="10" {...p} />
        </>
      )}
      {name === "clock" && (
        <>
          <Circle cx="12" cy="12" r="8.5" {...p} />
          <Path d="M12 7v5l3.5 2" {...p} />
        </>
      )}
      {name === "checkCircle" && (
        <>
          <Circle cx="12" cy="12" r="8.5" {...p} />
          <Path d="M8 12.3l2.8 2.8L16.2 9.5" {...p} />
        </>
      )}
      {name === "share" && (
        // The website's own: a tray with the arrow rising out of it, its 1.6 line.
        <>
          <Path
            d="M8 10 H6.5 Q5 10 5 11.5 V18.5 Q5 20 6.5 20 H17.5 Q19 20 19 18.5 V11.5 Q19 10 17.5 10 H16"
            {...p}
            strokeWidth={1.6}
          />
          <Path d="M12 14.5 L12 4" {...p} strokeWidth={1.6} />
          <Path d="M8.4 7 L12 3.6 L15.6 7" {...p} strokeWidth={1.6} />
        </>
      )}
      {name === "pin" && (
        // The website's map pin, its 2 line.
        <>
          <Path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0Z" {...p} strokeWidth={2} />
          <Circle cx="12" cy="10" r="3" {...p} strokeWidth={2} />
        </>
      )}
      {name === "more" && (
        // Three dots on one line: filled, so each stays a dot at small sizes.
        <>
          <Circle cx="5.5" cy="12" r="1.6" fill={stroke} stroke={stroke} strokeWidth={1} />
          <Circle cx="12" cy="12" r="1.6" fill={stroke} stroke={stroke} strokeWidth={1} />
          <Circle cx="18.5" cy="12" r="1.6" fill={stroke} stroke={stroke} strokeWidth={1} />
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
