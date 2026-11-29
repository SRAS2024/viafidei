import { useEffect, type ReactNode } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { useTheme } from "@/theme";
import { border, space } from "@/theme/tokens";
import { Text } from "./Text";

/**
 * A notice with the website's 3 px left bar. `live` notices are spoken once when they appear
 * (iOS: queued announcement; Android: polite live region), with `spokenText` when the
 * drawn words differ from what should be heard.
 */
export function Notice({
  text,
  tone = "info",
  live = false,
  spokenText,
  action,
  testID,
}: {
  text: string;
  tone?: "info" | "error" | "offline";
  live?: boolean;
  spokenText?: string;
  action?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  useEffect(() => {
    if (live) announce(spokenText ?? text);
  }, [live, spokenText, text]);
  const bar =
    tone === "error" ? colors.destructive : tone === "offline" ? colors.ruleControl : colors.accent;
  return (
    <View
      testID={testID}
      accessibilityLiveRegion={live ? "polite" : "none"}
      style={{
        borderLeftWidth: border.noticeBar,
        borderLeftColor: bar,
        backgroundColor: colors.paperWarm,
        paddingVertical: space.close,
        paddingHorizontal: space.gutter,
        gap: space.tight,
      }}
    >
      <Text
        variant="note"
        tone={tone === "error" ? "error" : "ink"}
        accessibilityLabel={spokenText}
      >
        {text}
      </Text>
      {action}
    </View>
  );
}
