import { Platform, Switch, useWindowDimensions, View } from "react-native";

import { haptics } from "@/feedback/haptics";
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
  inGroup = false,
  testID,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** Inside a GroupedList (the card draws the hairlines between rows). */
  inGroup?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  // With large text the switch moves under its words (the row stays one stop), so a long
  // name never has to share a line with it.
  const stacked = fontScale > 1.3;
  const knob = (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={stacked ? { alignSelf: "flex-start", paddingBottom: space.close } : undefined}
    >
      <Switch
        value={value}
        onValueChange={(v) => {
          haptics.selection();
          onChange(v);
        }}
        disabled={disabled}
        // Off, the track is the control edge colour, so the switch holds 3:1 on the page.
        trackColor={{ true: colors.accent, false: colors.switchTrackOff }}
        ios_backgroundColor={colors.switchTrackOff}
        thumbColor={Platform.OS === "android" ? colors.onAccent : undefined}
      />
    </View>
  );
  return (
    <Focusable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      aria-checked={value}
      aria-disabled={Boolean(disabled)}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onChange(!value);
      }}
      style={{
        minHeight: size.linkRow,
        flexDirection: stacked ? "column" : "row",
        alignItems: stacked ? "stretch" : "center",
        gap: stacked ? 0 : space.close,
        paddingHorizontal: space.gutter,
        borderBottomWidth: inGroup ? 0 : 1,
        borderBottomColor: colors.rule,
      }}
    >
      <View style={{ flex: stacked ? undefined : 1, paddingVertical: space.close, gap: 2 }}>
        <Text variant="rowTitle">{label}</Text>
        {detail ? (
          <Text variant="meta" tone="faint">
            {detail}
          </Text>
        ) : null}
      </View>
      {knob}
    </Focusable>
  );
}
