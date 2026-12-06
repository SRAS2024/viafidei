import { useEffect, type ReactNode, type RefObject } from "react";
import { View } from "react-native";

import { announce, type ViewRef } from "@/a11y";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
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
  textRef,
  testID,
}: {
  text: string;
  tone?: "info" | "error" | "offline";
  live?: boolean;
  spokenText?: string;
  action?: ReactNode;
  /** The words as one element the screen can focus (a notice that opens its page). */
  textRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const { colors } = useTheme();
  useEffect(() => {
    if (live) announce(spokenText ?? text);
  }, [live, spokenText, text]);
  // The website's bar: the link colour (light blue in dark, where the blue fill is too dim),
  // red for an error, the control grey for offline.
  const bar =
    tone === "error" ? colors.errorText : tone === "offline" ? colors.ruleControl : colors.link;
  return (
    <View
      testID={testID}
      accessibilityLiveRegion={live ? "polite" : "none"}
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
      {textRef ? (
        <View
          ref={textRef}
          accessible
          accessibilityLabel={spokenText ?? text}
          testID={testID ? `${testID}-text` : undefined}
        >
          <Text variant="meta" tone={tone === "error" ? "error" : "soft"}>
            {text}
          </Text>
        </View>
      ) : (
        <Text
          variant="meta"
          tone={tone === "error" ? "error" : "soft"}
          accessibilityLabel={spokenText}
        >
          {text}
        </Text>
      )}
      {action}
    </View>
  );
}
