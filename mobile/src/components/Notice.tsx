import type { ReactNode } from "react";
import { View } from "react-native";

import { useSaid } from "@/a11y";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
import { Text } from "./Text";

/**
 * A notice with the website's 3 px left bar. `live` notices are spoken when they appear, whole and
 * once: after the page's name when they come with the page, at once later (useSaid). They are
 * announced on both systems; a live region besides would say them a second time on Android.
 * `spokenText` is for when the drawn words differ from what should be heard. One that stays with
 * the same words after a press is not said again: take it away as the press begins.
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
  useSaid(live ? (spokenText ?? text) : null);
  // The website's bar: the link colour (light blue in dark, where the blue fill is too dim),
  // red for an error, the control grey for offline.
  const bar =
    tone === "error" ? colors.errorText : tone === "offline" ? colors.ruleControl : colors.link;
  return (
    <View
      testID={testID}
      style={{
        borderLeftWidth: border.noticeBar,
        borderLeftColor: bar,
        borderRadius: siteRadius.control,
        backgroundColor: colors.paperWarm,
        paddingVertical: space.close,
        paddingHorizontal: space.gutter,
        gap: space.tight,
      }}
    >
      <Text
        variant="meta"
        tone={tone === "error" ? "error" : "soft"}
        accessibilityLabel={spokenText}
      >
        {text}
      </Text>
      {action}
    </View>
  );
}
