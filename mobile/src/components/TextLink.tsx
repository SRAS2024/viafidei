import type { Ref } from "react";
import type { StyleProp, ViewStyle } from "react-native";

import type { ViewRef } from "@/a11y";
import { useTheme } from "@/theme";
import type { TypeRole } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";
import { useWholeWords, WholeWords } from "./wholeWords";

/**
 * A link made of words, to another of the app's own pages ("Terms & Conditions" in the
 * agreement control, "Privacy Policy" at the top of the terms): underlined, in the link colour,
 * a stop of its own with a full target around it. Its words wrap only between words, as every
 * labelled control's do (wholeWords.tsx).
 */
export function TextLink({
  ref,
  label,
  onPress,
  disabled = false,
  variant = "note",
  maxFontSizeMultiplier,
  style,
  testID,
}: {
  ref?: Ref<ViewRef>;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: TypeRole;
  maxFontSizeMultiplier?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { minTarget } = useTheme();
  const fit = useWholeWords(label);
  const look = {
    variant,
    tone: "link",
    // Left out when not given: the role's own largest size holds (Text.tsx MAX_SCALE).
    ...(maxFontSizeMultiplier === undefined ? null : { maxFontSizeMultiplier }),
    style: { textDecorationLine: "underline" },
  } as const;
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: minTarget,
          minWidth: minTarget,
          flexShrink: 1,
          justifyContent: "center",
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      {fit.whole ? (
        <WholeWords text={label} align="start" {...look} />
      ) : (
        <Text {...look} onTextLayout={fit.onTextLayout}>
          {label}
        </Text>
      )}
    </Focusable>
  );
}
