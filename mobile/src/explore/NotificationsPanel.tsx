import { useEffect, useRef, useState } from "react";
import {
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

import { moveCursor, useReduceMotion, type ViewRef } from "@/a11y";
import { Focusable } from "@/components/Focusable";
import { Icon } from "@/components/Icon";
import { Text } from "@/components/Text";
import { formatTime } from "@/components/TimeStepper";
import { useWholeWords } from "@/components/wholeWords";
import { useT, type Translate } from "@/i18n";
import { comma } from "@/i18n/typography";
import { inboxHref } from "@/inbox/open";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { entryInCurrentWords } from "@/inbox/bodyNow";
import { useBellEntries } from "@/inbox/visible";
import { civil, clockAt } from "@/reminders/model";
import { useToday, useZone } from "@/reminders/useToday";
import { addDays, deviceTimeZone, formatDate } from "@/screens/time";
import { useTheme } from "@/theme";
import { layout, motion, space } from "@/theme/tokens";

/** The panel's opening: the page "turns down" from under the header (E6). */
export const PANEL_MS = motion.normal + 60;

/**
 * Pure and tested: when an entry fired, as the panel says it on the day `today`, by the clock in
 * the zone `tz` (the phone's): "Today, 7:00 AM", "Yesterday, 9:30 PM", else the date and time
 * ("Tue, Dec 1, 7:00 AM").
 */
export function whenLabel(
  firedAt: string,
  today: string,
  t: Translate,
  tz = deviceTimeZone(),
): string {
  const at = new Date(firedAt);
  if (Number.isNaN(at.getTime())) return "";
  const { hour, minute } = clockAt(at, tz);
  const time = formatTime(hour, minute, t.locale);
  const day = civil(at, tz);
  if (day === today) return t("inbox.today", { time });
  if (day === addDays(today, -1)) return t("inbox.yesterday", { time });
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
 * unrolls from the header's edge, the page behind dims), listing every notification whose prayer
 * is still to pray (1.5: one marked prayed leaves the list, src/inbox/visible.ts), newest first,
 * the unread ones marked (what it showed is read once it closes: `onShown`, 1.5 review INBOX-2).
 * A tap opens what it was for. It closes with the bell, Close,
 * a tap on the dimmed page, the screen reader's escape (two-finger Z) or Android's Back; with
 * Reduce Motion it appears and goes without moving. While open, it is the only thing the
 * screen reader reaches (the Screen hides the rest), and its heading takes the focus.
 *
 * 1.5 round 5 (iPad F1, tablet F5): the panel stands in the page's column (`column`, as the
 * Screen places its content): beside the iPad sidebar and the Android rail, never under them,
 * and never wider than a column to read, so a row's words and its chevron stay together. On a
 * phone held upright that is the whole width, as before. Narrower than the screen, it has a
 * hairline at each side (`edged`); the dimmed page around it still closes it.
 */
export function NotificationsPanel({
  open,
  top,
  column = null,
  edged = false,
  onClose,
  onOpenEntry,
  onShown,
}: {
  open: boolean;
  /** Where the header ends (the panel starts under it). */
  top: number;
  /** Where the page's column stands (Screen `columnFrame`); null until the screen is measured. */
  column?: { width: number; marginLeft: number } | null;
  /** The column is narrower than the screen: a hairline at each side. */
  edged?: boolean;
  onClose: () => void;
  onOpenEntry: (entry: InboxEntry) => void;
  /** The entries it shows while open (each time they change): the ones read once it closes. */
  onShown?: (ids: readonly string[]) => void;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const reduceMotion = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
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
    return moveCursor(() => headingRef.current, 120);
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
      <View
        testID="notifications-column"
        style={[
          { overflow: "hidden" },
          column ?? { width: "100%", maxWidth: layout.column, alignSelf: "center" },
        ]}
      >
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={{
            backgroundColor: colors.paper,
            borderBottomWidth: 1,
            borderBottomColor: colors.ruleStrong,
            ...(edged
              ? {
                  borderLeftWidth: 1,
                  borderRightWidth: 1,
                  borderLeftColor: colors.ruleStrong,
                  borderRightColor: colors.ruleStrong,
                }
              : null),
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
          {/* The panel never covers the whole page: some of it stays dimmed below, to tap. */}
          <Entries
            open={open}
            maxHeight={Math.max(160, (windowHeight - top) * 0.8 - minTarget)}
            onOpenEntry={onOpenEntry}
            onShown={onShown}
          />
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * The panel with nothing to show: none has come yet, or (1.5) every one that came has been prayed
 * (kept all the same, for "Mark as not prayed" to bring back). One stop for the screen reader:
 * both sentences, in the order drawn.
 */
function Empty({ prayed }: { prayed: boolean }) {
  const t = useT();
  const title = t(prayed ? "inbox.nothingNow" : "inbox.empty");
  const body = t(prayed ? "inbox.prayedLeave" : "inbox.emptyBody");
  return (
    <View
      testID="notifications-empty"
      style={{ padding: space.gutter, gap: space.hair }}
      accessible
      accessibilityLabel={`${title} ${body}`}
    >
      <Text variant="rowTitle">{title}</Text>
      <Text variant="note" tone="soft">
        {body}
      </Text>
    </View>
  );
}

/** The notifications themselves, each with when it came as it is said now and here. */
function Entries({
  open,
  maxHeight,
  onOpenEntry,
  onShown,
}: {
  open: boolean;
  maxHeight: number;
  onOpenEntry: (entry: InboxEntry) => void;
  onShown?: (ids: readonly string[]) => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  const entries = useBellEntries();
  // What the panel shows is what is read as it closes; never what it does not show.
  useEffect(() => {
    if (open) onShown?.(entries.map((e) => e.id));
  }, [open, entries, onShown]);
  const anyCame = useInbox((s) => s.entries.length > 0);
  const today = useToday();
  const zone = useZone();
  return (
    <FlatList
      style={{ flexGrow: 0, maxHeight }}
      contentContainerStyle={{ paddingBottom: space.tight }}
      testID="notifications-list"
      data={entries}
      keyExtractor={(entry) => entry.id}
      // As a Screen's list: a week of many prayers is long, and only the rows near the
      // screen are kept drawn (none of them hidden from the screen reader).
      initialNumToRender={30}
      maxToRenderPerBatch={20}
      windowSize={21}
      ListEmptyComponent={<Empty prayed={anyCame} />}
      renderItem={({ item: stored, index: i }) => {
        // The reminder's words in the language the app is in now, not the one it was set in.
        const entry = entryInCurrentWords(stored, t);
        const when = whenLabel(entry.firedAt, today, t, zone);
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
  );
}
