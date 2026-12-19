import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { Focusable } from "@/components/Focusable";
import { Icon } from "@/components/Icon";
import { MAX_SCALE, Text } from "@/components/Text";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { MY_CONTENT_PATH } from "@/reminders/model";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { SESSION_ID, useDone } from "./completions";
import { noteSessionInFront } from "./prayedAlong";
import { completeSession, undoSession } from "./session";
import { useStillPrayed } from "./visible";

/**
 * Between the box and the bar's end (the bar keeps space.hair of its own): the box stands
 * space.gutter from the screen's edge, as the page's words do.
 */
export const EDGE_MARGIN = space.close;

/** The bar's own words grow this far (Text.tsx). */
const BAR_MAX = MAX_SCALE.compactTitle ?? 1.5;

/**
 * The "Complete" button at the top right of a prayer opened from a reminder or from My Content
 * (?session=<id>, 1.2 contract C2; stream A's Screen header draws it, Back at the top left).
 * Pressing it marks the prayer prayed today (src/inbox/completions.ts), with the success haptic,
 * goes back to My Content and says "Marked as prayed" there. Once prayed it reads "Prayed"
 * (selected); pressing it then takes the mark off again and stays.
 *
 * Drawn as the website's box (the Save / Latin / Greek buttons): an outlined button in spaced
 * capitals; prayed, it takes the soft blue of a chosen box and the check. 1.4: its words grow as
 * the bar's other words do (and on iPhone a long press shows them large): without that limit the
 * longest ("ĐÃ CẦU NGUYỆN") ran past the edge of the bar at the largest text sizes.
 *
 * 1.5: Pray along prayed to its end on this page marks it prayed too (./prayedAlong.ts): while
 * the page is in front, a prayer begun on it is this session's. The button then reads "Prayed".
 *
 * 1.5 round 4: a reminder removed from Saved has no session any more. Its page opened anyway (an
 * old notification still in Notification Center) is the prayer itself, with Back and no Complete,
 * and a prayer begun there is nobody's session.
 *
 * 1.5 round 4: one press is heard once. Pressed to mark it prayed, the button stays as it was,
 * for the eye and the screen reader, while the page goes back (`leaving`): TalkBack said
 * "COMPLETE", "Prayed today" and "selected, Prayed today, Button…" over each other as the page
 * left. Only "Marked as prayed." is said, where the member lands; come back to the page and the
 * button stands as it is. On Android its name alone says that it is prayed ("Prayed today"),
 * with no selected state (Android sends "selected" from the button's words as well as from the
 * button, and React Native says "unselected" when it goes).
 *
 * 1.5 round 5 (lane bell): taking the mark off is said once on both systems, "Marked as not
 * prayed.": TalkBack says nothing by itself of a focused button whose name changed (Pixel r2,
 * F-undo), so Android is told as iPhone is. The box keeps its drawing, and its touch target and
 * its place for the screen reader are a whole control high (tablet F7: it was 40 dp), with the
 * bar's usual margin at the screen's edge (it stood 4 dp from it).
 */
export function SessionCompleteButton({ reminderId }: { reminderId: string }) {
  const t = useT();
  const nav = useNav();
  const today = useToday();
  const { colors, minTarget } = useTheme();
  const iconSize = Math.round(18 * Math.min(useWindowDimensions().fontScale, BAR_MAX));
  const prayed = useDone(reminderId, today);
  /** Pressed to mark it prayed: the page is going back, and the button stays as it was. */
  const [leaving, setLeaving] = useState(false);
  const stillPrayed = useStillPrayed(reminderId);
  useFocusEffect(
    useCallback(
      () => (stillPrayed ? noteSessionInFront(reminderId) : undefined),
      [reminderId, stillPrayed],
    ),
  );
  // In front again (the page was not taken away): the button stands as it is.
  useFocusEffect(useCallback(() => setLeaving(false), []));
  if (!SESSION_ID.test(reminderId) || !stillPrayed) return null;
  const done = prayed && !leaving;
  const android = Platform.OS === "android";
  const onPress = () => {
    if (!completeSession(reminderId)) {
      undoSession(reminderId);
      haptics.selection();
      announce(t("myContent.session.undone"));
      return;
    }
    setLeaving(true);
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
      accessibilityState={android ? undefined : { selected: done }}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
      // The whole control: a full target high, the drawn box inside it, clear of the edge.
      style={{
        minHeight: minTarget,
        minWidth: minTarget,
        justifyContent: "center",
        paddingRight: EDGE_MARGIN,
      }}
    >
      {({ pressed }) => (
        <View
          testID="session-complete-box"
          style={{
            minHeight: Math.max(minTarget - 8, 36),
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: space.hair + 2,
            paddingHorizontal: space.close,
            borderRadius: siteRadius.control,
            borderWidth: 1,
            borderColor: done ? colors.link : colors.ruleControl,
            backgroundColor: pressed
              ? colors.surfacePressed
              : done
                ? colors.accentSoft
                : "transparent",
          }}
        >
          {done ? <Icon name="check" size={iconSize} color={colors.link} /> : null}
          <Text
            variant="button"
            weight="medium"
            uppercase
            numberOfLines={1}
            maxFontSizeMultiplier={BAR_MAX}
            style={{ color: done ? colors.link : colors.ink }}
          >
            {label}
          </Text>
        </View>
      )}
    </Focusable>
  );
}
