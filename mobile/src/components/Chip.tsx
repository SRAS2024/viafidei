import { View } from "react-native";

import { haptics } from "@/feedback/haptics";
import { useLocale } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

export type ChipOption<K extends string> = { key: K; label: string; count?: number };

/**
 * The website's filter chips (.vf-chip): one choice at a time ("Marian, 103, selected"): a radio
 * group on Android; on iPhone and iPad each is a button that is selected or not (Focusable).
 * 1.2, as the website again: Inter 500 14 in sentence case,
 * the control edge, the website's 3 pt corners; the chosen one filled with the action blue,
 * its words white (a fill, not a hue alone, so it reads in grey too).
 */
export function ChipGroup<K extends string>({
  label,
  options,
  value,
  onChange,
  align = "start",
}: {
  label: string;
  options: ChipOption<K>[];
  value: K | null;
  onChange: (key: K) => void;
  /** "center" under a list's centred title (the website's list controls). */
  align?: "start" | "center";
}) {
  const { colors, minTarget } = useTheme();
  const locale = useLocale();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: space.tight,
        justifyContent: align === "center" ? "center" : "flex-start",
      }}
    >
      {options.map((o) => {
        const selected = o.key === value;
        // Counts in the reader's own figures ("1,279"), as the hub shows them.
        const n = o.count != null ? formatNumber(o.count, locale) : null;
        const text = n != null ? `${o.label} ${n}` : o.label;
        return (
          <Focusable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={n != null ? `${o.label}${comma(locale)}${n}` : o.label}
            aria-checked={selected}
            onPress={() => {
              if (!selected) haptics.selection();
              onChange(o.key);
            }}
            style={({ pressed }) => ({
              minHeight: minTarget,
              minWidth: minTarget,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: siteRadius.control,
              borderWidth: 1,
              borderColor: selected
                ? (colors.accentEdge ?? (pressed ? colors.accentPressed : colors.accent))
                : pressed
                  ? colors.ink
                  : colors.ruleControl,
              backgroundColor: selected
                ? pressed
                  ? colors.accentPressed
                  : colors.accent
                : pressed
                  ? colors.surfacePressed
                  : "transparent",
            })}
          >
            <Text
              variant="chip"
              weight="medium"
              tone={selected ? "onAccent" : "soft"}
              style={{ textAlign: "center", flexShrink: 1 }}
            >
              {text}
            </Text>
          </Focusable>
        );
      })}
    </View>
  );
}
