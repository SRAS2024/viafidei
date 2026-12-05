import { ActivityIndicator, View } from "react-native";

import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

export type ButtonProps = {
  label: string;
  /** What the screen reader says when the drawn label alone is too short ("Remove Hail Mary from favorites"). */
  spokenLabel?: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "quiet";
  hint?: string;
  disabled?: boolean;
  /** Said instead of a silent dim: why the button can't be used now. */
  disabledHint?: string;
  busy?: boolean;
  testID?: string;
};

/** The website's button: Inter, uppercase, .06em tracking, 3 px corners, at least 44 pt / 48 dp. */
export function Button({
  label,
  spokenLabel,
  onPress,
  variant = "primary",
  hint,
  disabled,
  disabledHint,
  busy,
  testID,
}: ButtonProps) {
  const { colors, minTarget } = useTheme();
  const inactive = Boolean(disabled || busy);
  const fill = variant === "primary";
  return (
    <Focusable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel ?? label}
      accessibilityHint={inactive && disabledHint ? disabledHint : hint}
      aria-disabled={inactive}
      aria-busy={Boolean(busy)}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTarget,
        minWidth: minTarget,
        paddingHorizontal: variant === "quiet" ? space.tight : space.gutter + 4,
        paddingVertical: space.tight,
        borderRadius: radius.control,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        opacity: inactive ? 0.55 : 1,
        backgroundColor: fill
          ? pressed
            ? colors.accentPressed
            : colors.accent
          : pressed
            ? colors.surfacePressed
            : "transparent",
        borderWidth: variant === "secondary" ? 1 : fill && colors.accentEdge ? 1 : 0,
        borderColor:
          variant === "secondary" ? colors.ruleControl : (colors.accentEdge ?? "transparent"),
      })}
    >
      {busy ? (
        <View
          style={{ marginRight: space.tight }}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <ActivityIndicator color={fill ? colors.onAccent : colors.accent} />
        </View>
      ) : null}
      <Text
        variant="button"
        weight="medium"
        uppercase
        tone={fill ? "onAccent" : variant === "quiet" ? "link" : "ink"}
        style={{ textAlign: "center" }}
      >
        {label}
      </Text>
    </Focusable>
  );
}
