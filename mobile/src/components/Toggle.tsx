import { Switch, View } from "react-native";

import { useTheme } from "@/theme";
import { size, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** A labelled switch row: one stop, spoken "Label, switch, on". */
export function Toggle({
  label,
  detail,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      aria-checked={value}
      aria-disabled={Boolean(disabled)}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{
        minHeight: size.linkRow,
        flexDirection: "row",
        alignItems: "center",
        gap: space.close,
        paddingHorizontal: space.gutter,
        borderBottomWidth: 1,
        borderBottomColor: colors.rule,
      }}
    >
      <View style={{ flex: 1, paddingVertical: space.close }}>
        <Text variant="note">{label}</Text>
        {detail ? (
          <Text variant="meta" tone="faint">
            {detail}
          </Text>
        ) : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          trackColor={{ true: colors.accent, false: colors.ruleStrong }}
          ios_backgroundColor={colors.ruleStrong}
        />
      </View>
    </Focusable>
  );
}
