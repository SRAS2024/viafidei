import { View } from "react-native";

import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

export type ChipOption<K extends string> = { key: K; label: string; count?: number };

/**
 * The website's filter chips: one choice at a time, spoken as a radio group
 * ("Marian, 2 of 6, selected").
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
        const text = o.count != null ? `${o.label} ${o.count}` : o.label;
        return (
          <Focusable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={o.count != null ? `${o.label}, ${o.count}` : o.label}
            aria-checked={selected}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => ({
              minHeight: minTarget,
              justifyContent: "center",
              paddingHorizontal: space.close + 2,
              borderRadius: radius.control,
              borderWidth: 1,
              borderColor: selected ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
              backgroundColor: selected
                ? colors.accent
                : pressed
                  ? colors.surfacePressed
                  : "transparent",
            })}
          >
            <Text variant="chip" weight="medium" tone={selected ? "onAccent" : "ink"}>
              {text}
            </Text>
          </Focusable>
        );
      })}
    </View>
  );
}
