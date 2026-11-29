import type { ComponentRef, Ref } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme";
import { border, radius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/**
 * A native checkbox (role checkbox, state checked): the whole row is one stop that reads
 * the full sentence, then "checkbox, checked" / "not checked". The mark is drawn with a
 * tick as well as a fill, so the state never depends on colour alone.
 */
export function Checkbox({
  ref,
  label,
  checked,
  onChange,
  testID,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{
        minHeight: minTarget,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: space.close,
        paddingVertical: space.tight,
      }}
    >
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 26,
          height: 26,
          marginTop: 2,
          borderRadius: radius.control,
          borderWidth: border.focusRing,
          borderColor: checked ? colors.accent : colors.ruleStrong,
          backgroundColor: checked ? colors.accent : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? (
          <Text variant="note" weight="strong" tone="onAccent">
            ✓
          </Text>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="note">{label}</Text>
      </View>
    </Focusable>
  );
}
