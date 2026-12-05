import type { ComponentRef, Ref } from "react";
import { Platform, View } from "react-native";

import { useTheme } from "@/theme";
import { border, radius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/**
 * Pure and tested: how a checkbox with an error is spoken. VoiceOver hears the error after
 * the state ("…, checkbox, unchecked, Check this box to continue."), as its value; TalkBack
 * with the label, because on Android a value that later goes away would also take the
 * label's spoken text with it.
 */
export function checkboxA11y(label: string, error: string | null | undefined, os = Platform.OS) {
  if (os === "ios") {
    return { accessibilityLabel: label, accessibilityValue: error ? { text: error } : undefined };
  }
  return { accessibilityLabel: error ? `${label}. ${error}` : label };
}

/**
 * A native checkbox (role checkbox, state checked): the whole row is one stop that reads
 * the full sentence, then "checkbox, checked" / "not checked". The mark is drawn with a
 * tick as well as a fill, so the state never depends on colour alone. `error` is drawn
 * right under the sentence (and the box's edge turns red) and is spoken with the box.
 */
export function Checkbox({
  ref,
  label,
  checked,
  onChange,
  error,
  testID,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string | null;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole="checkbox"
      {...checkboxA11y(label, error)}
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
          // The error colour for text, so the edge keeps 3:1 against dark paper too.
          borderColor: checked ? colors.accent : error ? colors.errorText : colors.ruleStrong,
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
      <View style={{ flex: 1, gap: space.hair }}>
        <Text variant="note">{label}</Text>
        {error ? (
          <Text variant="meta" tone="error" testID={testID ? `${testID}-error` : undefined}>
            {error}
          </Text>
        ) : null}
      </View>
    </Focusable>
  );
}
