import { useEffect, useMemo, type ReactNode, type RefObject } from "react";
import { useWindowDimensions, View } from "react-native";

import { useReduceMotion, type ViewRef } from "@/a11y";
import { Focusable, Icon, pressedLook, Text, useCardFrame } from "@/components";
import { probeHours, remindersInUse, useHours } from "@/hours/availability";
import { useNav } from "@/routes/nav";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { site, space } from "@/theme/tokens";
import { prayingList, type PrayingItem } from "./praying";

/**
 * The prayers the member prays (the reminders they keep, the Hours they chose once the website
 * serves them, the day's readings), in the order of the day: Prayers & Devotions' prayed cards.
 */
export function usePrayingList(): PrayingItem[] {
  const hoursServed = useHours((s) => s.available);
  const stored = useReminders((s) => s.items);
  const readings = useReminders((s) => s.readings);
  // The Hours appear once the website serves their texts.
  useEffect(() => {
    void probeHours();
  }, []);
  return useMemo(
    () => prayingList(remindersInUse(stored, hoursServed), readings),
    [stored, hoursServed, readings],
  );
}

/**
 * One of the Saved tab's five cards (1.3, T1): the page's name at the left in the card serif, a
 * quiet count and the arrow at the right; the whole card is one link stop, named by the page,
 * its count as the value ("Saints, 3") and what the page holds as the hint.
 */
export function SavedNavCard({
  title,
  count,
  hint,
  href,
  testID,
}: {
  title: string;
  /**
   * How many the page holds; left out while the phone does not know (Journals, before their
   * list has come from the server: savedJournalsCount).
   */
  count?: number;
  hint: string;
  href: string;
  testID: string;
}) {
  const nav = useNav();
  const frame = useCardFrame();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const { fontScale } = useWindowDimensions();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={title}
      accessibilityValue={count === undefined ? undefined : { text: String(count) }}
      accessibilityHint={hint}
      onPress={() => nav.push(href)}
      style={({ pressed }) => [
        frame,
        {
          paddingVertical: site.cardPadY,
          paddingHorizontal: site.cardPadX,
          flexDirection: "row",
          alignItems: "center",
          gap: space.close,
        },
        pressed && { borderColor: colors.ruleControl, backgroundColor: colors.surfacePressed },
        pressedLook(pressed, reduceMotion),
      ]}
    >
      <Text variant="cardTitle" style={{ flex: 1 }}>
        {title}
      </Text>
      {count === undefined ? null : (
        <Text variant="meta" tone="faint" testID={`${testID}-count`}>
          {String(count)}
        </Text>
      )}
      <Icon
        name="chevronRight"
        size={Math.round(18 * Math.min(fontScale, 2))}
        color={colors.inkFaint}
      />
    </Focusable>
  );
}

/**
 * A Saved page with nothing in it: its words in the middle of the page, faded, under the website's
 * short rule (EmptyState's look: the owner's "No Saints"), with what may be done under them
 * (Prayers & Devotions' Add a prayer). `focusRef` is the words' one stop: after the last card
 * of the page is removed, the screen reader lands there (removal.tsx).
 */
export function CenteredEmpty({
  text,
  action,
  focusRef,
  testID,
}: {
  text: string;
  action?: ReactNode;
  focusRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const { height } = useWindowDimensions();
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={{
        minHeight: Math.round(height * 0.45),
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: space.wide,
        paddingBottom: space.wide,
        gap: space.close,
      }}
    >
      <View
        aria-hidden
        style={{ width: 56, height: 1, backgroundColor: colors.ink, opacity: 0.4 }}
      />
      <View
        ref={focusRef}
        accessible
        accessibilityLabel={text}
        testID={testID ? `${testID}-words` : undefined}
      >
        <Text
          variant="note"
          tone="soft"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {text}
        </Text>
      </View>
      {action ? (
        <View style={{ alignSelf: "stretch", paddingTop: space.tight }}>{action}</View>
      ) : null}
    </View>
  );
}
