import { ActivityIndicator, View } from "react-native";

import { Focusable } from "@/components/Focusable";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";
import { tracking } from "@/theme/tokens";

/** The first-open screens' buttons (DESIGN-1.1 §3.2, §3.3): 52 pt tall, 10 pt corners. */
export const ONBOARDING_BUTTON = { height: 52, radius: 10, maxWidth: 400, label: 15 } as const;

/**
 * The website's button treatments at the size of a first-open screen: primary (the accent
 * fill), secondary (outlined with the control edge) and quiet (a text action in the link
 * colour, sentence case, at least 44 pt / 48 dp). Labels may wrap to two lines with large text.
 */
export function OnboardingButton({
  label,
  onPress,
  variant = "primary",
  busy = false,
  hint,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "quiet";
  busy?: boolean;
  hint?: string;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  const filled = variant === "primary";
  const quiet = variant === "quiet";
  const ink = filled ? colors.onAccent : quiet ? colors.link : colors.ink;
  return (
    <Focusable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      aria-busy={busy}
      aria-disabled={busy}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        alignSelf: "stretch",
        minHeight: quiet ? minTarget : ONBOARDING_BUTTON.height,
        borderRadius: ONBOARDING_BUTTON.radius,
        paddingHorizontal: 20,
        paddingVertical: quiet ? 8 : 12,
        flexDirection: "row",
        gap: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: filled
          ? pressed
            ? colors.accentPressed
            : colors.accent
          : pressed
            ? colors.surfacePressed
            : "transparent",
        borderWidth: quiet ? 0 : 1,
        borderColor: filled ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
      })}
    >
      {busy ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ActivityIndicator color={ink} />
        </View>
      ) : null}
      <Text
        variant={quiet ? "action" : "button"}
        weight="medium"
        uppercase={!quiet}
        style={{
          color: ink,
          textAlign: "center",
          flexShrink: 1,
          ...(quiet
            ? null
            : {
                fontSize: ONBOARDING_BUTTON.label,
                lineHeight: Math.round(ONBOARDING_BUTTON.label * 1.3),
                letterSpacing: ONBOARDING_BUTTON.label * tracking.button,
              }),
        }}
      >
        {label}
      </Text>
    </Focusable>
  );
}
