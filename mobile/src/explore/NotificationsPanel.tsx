import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { useReduceMotion, type ViewRef } from "@/a11y";
import { Focusable } from "@/components/Focusable";
import { Icon } from "@/components/Icon";
import { Text } from "@/components/Text";
import { formatTime } from "@/components/TimeStepper";
import { useWholeWords } from "@/components/wholeWords";
import { useT, type Translate } from "@/i18n";
import { comma } from "@/i18n/typography";
import { inboxHref } from "@/inbox/open";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { formatDate } from "@/screens/time";
import { useTheme } from "@/theme";
import { motion, space } from "@/theme/tokens";

/** The panel's opening: the page "turns down" from under the header (E6). */
export const PANEL_MS = motion.normal + 60;

function localDay(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Pure and tested: when an entry fired, as the panel says it: "Today, 7:00 AM", "Yesterday,
 * 9:30 PM", else the date and time ("Tue, Dec 1, 7:00 AM").
 */
export function whenLabel(firedAt: string, now: Date, t: Translate): string {
  const at = new Date(firedAt);
  if (Number.isNaN(at.getTime())) return "";
  const time = formatTime(at.getHours(), at.getMinutes(), t.locale);
  const day = localDay(at);
  if (day === localDay(now)) return t("inbox.today", { time });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day === localDay(yesterday)) return t("inbox.yesterday", { time });
  const date = formatDate(day, t.locale, { weekday: "short", month: "short", day: "numeric" });
  return `${date}${comma(t.locale)}${time}`;
}

/**
 * Pure and tested: what the screen reader says for an entry, in the order drawn (title, what
 * it says, when), then whether it is unread.
 */
export function entryLabel(entry: InboxEntry, when: string, t: Translate): string {
  const parts = [entry.title, entry.body, when, entry.readAt ? null : t("inbox.unread")]
    .map((part) => part?.trim() ?? "")
    .filter(Boolean);
  // Each part is its own sentence (a part that already ends one keeps its own stop).
  return parts
    .map((part, i) => (i < parts.length - 1 && !/[.!?。！？…]$/u.test(part) ? `${part}.` : part))
    .join(" ");
}

/**
 * The notifications the bell shows (E6): under the header, the page "turns down" (the panel
 * unrolls from the header's edge, the page behind dims), listing every notification, newest
 * first, the unread ones marked. A tap opens what it was for. It closes with the bell, Close,
 * a tap on the dimmed page, the screen reader's escape (two-finger Z) or Android's Back; with
 * Reduce Motion it appears and goes without moving. While open, it is the only thing the
 * screen reader reaches (the Screen hides the rest), and its heading takes the focus.
 */
export function NotificationsPanel({
  open,
  top,
  onClose,
  onOpenEntry,
}: {
  open: boolean;
  /** Where the header ends (the panel starts under it). */
  top: number;
  onClose: () => void;
  onOpenEntry: (entry: InboxEntry) => void;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const reduceMotion = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  const entries = useInbox((s) => s.entries);
  const heading = t("bell.label");
  const words = useWholeWords(heading);
  const headingRef = useRef<ViewRef>(null);
  const [shown, setShown] = useState(open);
  const [height, setHeight] = useState(0);
  const [progress] = useState(() => new Animated.Value(open ? 1 : 0));

  if (open && !shown) setShown(true);
  // With Reduce Motion the panel simply goes (nothing to wait for).
  if (!open && shown && reduceMotion) setShown(false);

  useEffect(() => {
    if (!shown) return undefined;
    const to = open ? 1 : 0;
    if (reduceMotion) {
      progress.setValue(to);
      return undefined;
    }
    const run = Animated.timing(progress, {
      toValue: to,
      duration: PANEL_MS,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
    return () => run.stop();
  }, [open, shown, reduceMotion, progress]);

  // The heading takes the screen reader's focus as the panel opens.
  useEffect(() => {
    if (!open) return undefined;
    const id = setTimeout(() => {
      const node = headingRef.current;
      if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
    }, 120);
    return () => clearTimeout(id);
  }, [open]);

  // Android's Back closes the panel first.
  useEffect(() => {
    if (!open || Platform.OS !== "android") return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  if (!shown) return null;
  const now = new Date();
  return (
    <View
      testID="notifications-panel"
      style={[StyleSheet.absoluteFill, { top }]}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
    >
      {/* The page under the panel dims; a tap on it closes the panel (Close says so aloud). */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.scrim, opacity: Animated.multiply(progress, 0.55) },
        ]}
      >
        <Pressable
          testID="notifications-backdrop"
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
      </Animated.View>
      {/* The panel unrolls from the header's edge: it is clipped there as it moves down. */}
      <View style={{ overflow: "hidden" }}>
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={{
            backgroundColor: colors.paper,
            borderBottomWidth: 1,
            borderBottomColor: colors.ruleStrong,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-(height || 600), 0],
                }),
              },
            ],
          }}
        >
          <View
            style={{
              // Where the largest text would break the heading beside Close ("Mitteilun /
              // gen"), it takes the whole width and Close stands under it (as in a Sheet).
              flexDirection: words.whole ? "column" : "row",
              alignItems: words.whole ? "flex-end" : "center",
              paddingLeft: space.gutter,
              paddingRight: space.tight,
              minHeight: minTarget,
              borderBottomWidth: 1,
              borderBottomColor: colors.rule,
            }}
          >
            <View
              ref={headingRef}
              accessible
              accessibilityRole="header"
              accessibilityLabel={heading}
              style={words.whole ? { alignSelf: "stretch" } : { flex: 1 }}
            >
              <Text variant="subsection" onTextLayout={words.onTextLayout}>
                {heading}
              </Text>
            </View>
            <Focusable
              testID="notifications-close"
              accessibilityRole="button"
              accessibilityLabel={t("nav.close")}
              onPress={onClose}
              style={{
                minHeight: minTarget,
                minWidth: minTarget,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: space.tight,
              }}
            >
              <Text variant="action" tone="link" weight="medium" maxFontSizeMultiplier={1.5}>
                {t("nav.close")}
              </Text>
            </Focusable>
          </View>
          <FlatList
            // The panel never covers the whole page: some of it stays dimmed below, to tap.
            style={{
              flexGrow: 0,
              maxHeight: Math.max(160, (windowHeight - top) * 0.8 - minTarget),
            }}
            contentContainerStyle={{ paddingBottom: space.tight }}
            testID="notifications-list"
            data={entries}
            keyExtractor={(entry) => entry.id}
            // As a Screen's list: a week of many prayers is long, and only the rows near the
            // screen are kept drawn (none of them hidden from the screen reader).
            initialNumToRender={30}
            maxToRenderPerBatch={20}
            windowSize={21}
            ListEmptyComponent={
              <View
                testID="notifications-empty"
                style={{ padding: space.gutter, gap: space.hair }}
                accessible
              >
                <Text variant="rowTitle">{t("inbox.empty")}</Text>
                <Text variant="note" tone="soft">
                  {t("inbox.emptyBody")}
                </Text>
              </View>
            }
            renderItem={({ item: entry, index: i }) => {
              const when = whenLabel(entry.firedAt, now, t);
              const unread = !entry.readAt;
              // An entry with no page of its own is no link (no chevron); a tap closes.
              const opens = inboxHref(entry) !== null;
              return (
                <Focusable
                  testID={`inbox-${entry.id}`}
                  accessibilityRole={opens ? "link" : undefined}
                  accessibilityLabel={entryLabel(entry, when, t)}
                  onPress={() => onOpenEntry(entry)}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: space.close,
                    minHeight: 56,
                    paddingVertical: space.close,
                    paddingLeft: space.gutter,
                    paddingRight: space.close,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.rule,
                    backgroundColor: pressed ? colors.surfacePressed : "transparent",
                  })}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: unread ? colors.accent : "transparent",
                    }}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="rowTitle">{entry.title}</Text>
                    {entry.body ? (
                      <Text variant="meta" tone="soft">
                        {entry.body}
                      </Text>
                    ) : null}
                    {when ? (
                      <Text variant="label" tone="faint">
                        {when}
                      </Text>
                    ) : null}
                  </View>
                  {opens ? <Icon name="chevronRight" size={18} color={colors.inkFaint} /> : null}
                </Focusable>
              );
            }}
          />
        </Animated.View>
      </View>
    </View>
  );
}
