import { useWindowDimensions } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { Focusable } from "@/components/Focusable";
import { Icon } from "@/components/Icon";
import { Text } from "@/components/Text";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { MY_CONTENT_PATH } from "@/reminders/model";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { SESSION_ID, useDone } from "./completions";
import { completeSession, undoSession } from "./session";

/**
 * The "Complete" button at the top right of a prayer opened from a reminder or from My Content
 * (?session=<id>, 1.2 contract C2; stream A's Screen header draws it, Back at the top left).
 * Pressing it marks the prayer prayed today (src/inbox/completions.ts), with the success haptic,
 * goes back to My Content and says "Marked as prayed" there. Once prayed it reads "Prayed"
 * (selected); pressing it then takes the mark off again and stays.
 *
 * Drawn as the website's box (the Favorite / Latin / Greek buttons): an outlined button in spaced
 * capitals; prayed, it takes the soft blue of a chosen box and the check.
 */
export function SessionCompleteButton({ reminderId }: { reminderId: string }) {
  const t = useT();
  const nav = useNav();
  const today = useToday();
  const { colors, minTarget } = useTheme();
  const iconSize = Math.round(18 * Math.min(useWindowDimensions().fontScale, 2));
  const done = useDone(reminderId, today);
  if (!SESSION_ID.test(reminderId)) return null;
  const onPress = () => {
    if (!completeSession(reminderId)) {
      undoSession(reminderId);
      haptics.selection();
      announce(t("myContent.session.undone"));
      return;
    }
    haptics.success();
    if (nav.canGoBack()) nav.back();
    else nav.navigate(MY_CONTENT_PATH);
    announceAfterClosing(t("myContent.session.done"));
  };
  const label = done ? t("myContent.prayed") : t("myContent.complete");
  return (
    <Focusable
      testID="session-complete"
      accessibilityRole="button"
      accessibilityLabel={done ? t("myContent.state.done") : label}
      accessibilityHint={done ? t("myContent.session.undoHint") : t("myContent.session.hint")}
      accessibilityState={{ selected: done }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        minHeight: Math.max(minTarget - 8, 36),
        minWidth: minTarget,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.hair + 2,
        paddingHorizontal: space.close,
        borderRadius: siteRadius.control,
        borderWidth: 1,
        borderColor: done ? colors.link : colors.ruleControl,
        backgroundColor: pressed ? colors.surfacePressed : done ? colors.accentSoft : "transparent",
      })}
    >
      {done ? <Icon name="check" size={iconSize} color={colors.link} /> : null}
      <Text
        variant="button"
        weight="medium"
        uppercase
        numberOfLines={1}
        style={{ color: done ? colors.link : colors.ink }}
      >
        {label}
      </Text>
    </Focusable>
  );
}
