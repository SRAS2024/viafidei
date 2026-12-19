import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { PanResponder, Platform, ScrollView, useWindowDimensions, View } from "react-native";

import { useReduceMotion } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import { useT, type Translate } from "@/i18n";
import { useToday } from "@/reminders/useToday";
import { dayOfMonth, formatDate, inRange, weekDates } from "@/screens/time";
import { useTheme } from "@/theme";
import { liturgical, type LiturgicalColor, siteRadius, space } from "@/theme/tokens";
import { IconButton } from "./Button";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** A horizontal swipe this far on the strip moves a week (sighted; the buttons do it too). */
const SWIPE = 48;

/** Pure and tested: a day's name in the strip ("Saturday, December 5, Violet, Today"). */
export function weekDayLabel(
  t: Translate,
  date: string,
  color: LiturgicalColor | null | undefined,
  isToday: boolean,
): string {
  return [
    formatDate(date, t.locale, { weekday: "long", month: "long", day: "numeric" }),
    color ? t(`liturgical.${color}` as const) : null,
    isToday ? t("tabs.today") : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Pure and tested: the strip's name ("Week of November 29"). */
export function weekLabel(t: Translate, start: string): string {
  return t("calendar.weekOf", {
    date: formatDate(start, t.locale, { month: "long", day: "numeric" }),
  });
}

/** Pure and tested: the range drawn between the arrows ("Nov 29 – Dec 5, 2026"). */
export function weekRange(locale: string, start: string): string {
  const end = weekDates(start)[6]!;
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const first = formatDate(start, locale, {
    month: "short",
    day: "numeric",
    ...(sameYear ? null : { year: "numeric" }),
  });
  const last = formatDate(end, locale, { month: "short", day: "numeric", year: "numeric" });
  return `${first} – ${last}`;
}

/** With large text each day is this wide and the strip scrolls. */
export const BIG_CELL = 56;

/**
 * Pure and tested: where the scrolling strip (large text) stands so the chosen day is whole
 * and centred where it can be: the day's index, the strip's visible width, the cell's width
 * and the gap between cells.
 */
export function stripOffsetFor(index: number, viewWidth: number, cell: number, gap: number) {
  if (index < 0 || viewWidth <= 0) return 0;
  const content = 7 * cell + 6 * gap;
  const centred = index * (cell + gap) + cell / 2 - viewWidth / 2;
  return Math.max(0, Math.min(Math.round(centred), Math.max(0, content - viewWidth)));
}

/**
 * A week of days (DESIGN-1.1 §4.3): seven equal cells, each the weekday's letter, the day's
 * number and a dot in the day's liturgical colour (a ring for white); today ringed in blue,
 * the chosen day a blue square. ‹ and › move a week, as a horizontal swipe on the strip does.
 *
 * For the screen reader the strip is a radio group, "Week of November 29", and each day one of
 * its choices, "Saturday, December 5, Violet, Today, selected"; the swipe is not offered to it (it
 * has the buttons). With large text the cells grow to 56 pt and the strip scrolls; the
 * letters are then only in the names, and the strip keeps the chosen day in view (centred
 * where it can be), so a reader who sees the strip sees which day is chosen.
 */
export function WeekStrip({
  start,
  value,
  colors: dayColors,
  onSelect,
  onWeek,
  testID = "week-strip",
}: {
  /** The week's first day. */
  start: string;
  /** The chosen day. */
  value: string;
  /** Each day's liturgical colour, when known (no dot otherwise). */
  colors: Readonly<Record<string, LiturgicalColor | undefined>>;
  onSelect: (date: string) => void;
  /** -1: the week before; 1: the week after. */
  onWeek: (dir: -1 | 1) => void;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget, scheme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const big = fontScale > 1.3;
  const reduceMotion = useReduceMotion();
  const today = useToday();
  const days = weekDates(start);
  // Large text: the scrolling strip brings the chosen day into view after it is drawn and
  // whenever the day or the week changes.
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [viewWidth, setViewWidth] = useState(0);
  const chosenIndex = days.indexOf(value);
  const firstScroll = useRef(true);
  useEffect(() => {
    if (!big || viewWidth <= 0) return;
    const x = stripOffsetFor(chosenIndex, viewWidth, BIG_CELL, space.hair);
    scroller.current?.scrollTo({ x, animated: !reduceMotion && !firstScroll.current });
    firstScroll.current = false;
  }, [big, viewWidth, chosenIndex, start, reduceMotion]);
  // A clear horizontal swipe is taken from the day under the finger (captured), so it moves
  // the week instead of choosing a day; taps and vertical scrolls are left alone.
  const swipe = useMemo(() => {
    const horizontal = (g: { dx: number; dy: number }) =>
      Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => horizontal(g),
      onMoveShouldSetPanResponder: (_e, g) => horizontal(g),
      onPanResponderRelease: (_e, g) => {
        if (g.dx <= -SWIPE) onWeek(1);
        else if (g.dx >= SWIPE) onWeek(-1);
      },
    });
  }, [onWeek]);
  const cellWidth = big ? BIG_CELL : undefined;
  const cells = days.map((d) => {
    const selected = d === value;
    const isToday = d === today;
    const color = dayColors[d];
    const disabled = !inRange(d);
    const letter = formatDate(d, t.locale, { weekday: "narrow" });
    const ink = selected ? colors.onAccent : colors.ink;
    return (
      <Focusable
        key={d}
        testID={`week-day-${d}`}
        accessibilityRole="radio"
        accessibilityLabel={weekDayLabel(t, d, color, isToday)}
        // One state (r4 sac): checked; iOS makes it selected (stateInWords).
        aria-checked={selected}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={() => {
          if (!selected) haptics.selection();
          onSelect(d);
        }}
        style={({ pressed }) => ({
          flex: big ? undefined : 1,
          width: cellWidth,
          minHeight: Math.max(minTarget, 64),
          paddingVertical: space.tight,
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          borderRadius: siteRadius.control,
          borderWidth: selected ? 1 : isToday ? 1.5 : 0,
          borderColor: colors.accentEdge ?? colors.accent,
          backgroundColor: selected
            ? colors.accent
            : pressed
              ? colors.surfacePressed
              : "transparent",
        })}
      >
        {!big ? (
          <Text
            variant="label"
            tone={selected ? "onAccent" : "faint"}
            maxFontSizeMultiplier={1.3}
            aria-hidden
          >
            {letter}
          </Text>
        ) : null}
        <Text
          variant="input"
          weight="medium"
          style={{ color: ink, fontSize: 17, fontVariant: ["lining-nums", "tabular-nums"] }}
          maxFontSizeMultiplier={1.6}
          aria-hidden
        >
          {dayOfMonth(d)}
        </Text>
        {/* The day's colour (its name is in the day's spoken name). */}
        <View
          aria-hidden
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: color ? liturgical[color] : "transparent",
            // A ring for white, on the blue of the chosen day, and for every colour on charcoal.
            borderWidth: color && (color === "white" || selected || scheme === "dark") ? 1 : 0,
            borderColor: selected ? colors.onAccent : colors.ruleControl,
          }}
        />
      </Focusable>
    );
  });
  return (
    <View style={{ gap: space.tight }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.close }}>
        <IconButton
          icon="chevronLeft"
          label={t("calendar.previousWeek")}
          testID="previous-week"
          onPress={() => onWeek(-1)}
        />
        {/* The strip's own name says the week, but on Android only: VoiceOver reads it here. */}
        <Text
          variant="meta"
          weight="medium"
          style={{ flex: 1, textAlign: "center" }}
          testID="week-range"
          accessibilityLabel={weekLabel(t, start)}
          aria-hidden={Platform.OS === "android"}
        >
          {weekRange(t.locale, start)}
        </Text>
        <IconButton
          icon="chevronRight"
          label={t("calendar.nextWeek")}
          testID="next-week"
          onPress={() => onWeek(1)}
        />
      </View>
      <View
        testID={testID}
        accessibilityRole="radiogroup"
        accessibilityLabel={weekLabel(t, start)}
        // With large text the strip scrolls itself; the swipe would fight the scroll.
        {...(big ? null : swipe.panHandlers)}
      >
        {big ? (
          <ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}
            testID={`${testID}-scroller`}
          >
            <View style={{ flexDirection: "row", gap: space.hair }}>{cells}</View>
          </ScrollView>
        ) : (
          <View style={{ flexDirection: "row", gap: space.hair }}>{cells}</View>
        )}
      </View>
    </View>
  );
}
