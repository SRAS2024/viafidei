import type { ReactNode } from "react";
import { View } from "react-native";

import { useAnnounced } from "@/a11y";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
import { Text } from "./Text";

/**
 * A notice with the website's 3 px left bar. A `live` notice says itself once, whole, as it comes to
 * stand on the page that is in front: after the page's name when it comes with the page. One that
 * answers what was asked for on the page is said wherever the member is by then ("anywhere").
 * `spokenText` is for when the drawn words differ from what should be heard. It is no live region:
 * Android would say it a second time. One that stays with the same words after a press is not said
 * again: take it away as the press begins. `sayKey` (round 4): what makes it new, where its words
 * also change with the network alone ("You're offline" or "Via Fidei isn't answering"), which is
 * drawn and not said; `onSay` is told as it is said (useAnnounced). Round 5, lane offline: `quiet`,
 * drawn and taken as said without being said (the app's offline line says it on that page);
 * `hidden`, the same and not drawn at all (the line says the same words): when it is drawn again,
 * with the same `sayKey`, it is not said then either. Round 8, lane quiet: `holdForPrayer`, for a
 * notice that comes by itself (an answer that came late): not said while a prayer is said aloud,
 * and said once when it pauses or ends if it still stands on the page in front (useAnnounced).
 */
export function Notice({
  text,
  tone = "info",
  live = false,
  spokenText,
  action,
  testID,
  sayKey,
  onSay,
  quiet = false,
  hidden = false,
  holdForPrayer = false,
}: {
  text: string;
  tone?: "info" | "error" | "offline";
  live?: boolean | "anywhere";
  spokenText?: string;
  action?: ReactNode;
  testID?: string;
  sayKey?: string;
  onSay?: (text: string) => void;
  quiet?: boolean;
  hidden?: boolean;
  holdForPrayer?: boolean;
}) {
  const { colors } = useTheme();
  useAnnounced(live ? (spokenText ?? text) : null, live === "anywhere", {
    key: sayKey,
    onSay,
    quiet: quiet || hidden,
    holdForPrayer,
  });
  if (hidden) return null;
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
