import { View } from "react-native";

import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** One choice among a few (Light / Dark / Same as phone): a radio group, "Dark, 2 of 3, selected". */
export function SegmentedControl<K extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        borderWidth: 1,
        borderColor: colors.ruleControl,
        borderRadius: radius.control,
        overflow: "hidden",
      }}
    >
      {options.map((o, i) => {
        const selected = o.key === value;
        return (
          <Focusable
            key={o.key}
            testID={testID ? `${testID}-${o.key}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            aria-checked={selected}
            aria-selected={selected}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: 96,
              minHeight: minTarget,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: space.close,
              paddingVertical: space.tight,
              borderLeftWidth: i === 0 ? 0 : 1,
              borderLeftColor: colors.ruleControl,
              backgroundColor: selected
                ? colors.accent
                : pressed
                  ? colors.surfacePressed
                  : "transparent",
            })}
          >
            <Text
              variant="button"
              weight="medium"
              uppercase
              tone={selected ? "onAccent" : "ink"}
              style={{ textAlign: "center" }}
            >
              {o.label}
            </Text>
          </Focusable>
        );
      })}
    </View>
  );
}
