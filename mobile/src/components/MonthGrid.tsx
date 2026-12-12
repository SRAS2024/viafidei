import type { Ref } from "react";
import { useWindowDimensions, View, type AccessibilityActionEvent } from "react-native";

import type { ViewRef } from "@/a11y";
import { useT, type Translate } from "@/i18n";
import { useToday } from "@/reminders/useToday";
import { addDays, dayOfMonth, formatDate, inRange, monthCells } from "@/screens/time";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** Pure and tested: the weekday letters over the grid, from the week's first day. */
export function weekdayLetters(locale: string, weekStart: 0 | 1): string[] {
  // November 1, 2026 is a Sunday.
  return Array.from({ length: 7 }, (_, i) =>
    formatDate(addDays("2026-11-01", weekStart + i), locale, { weekday: "narrow" }),
  );
}

/**
 * Pure and tested: the grid's spoken value as one adjustable element ("Saturday, December 5,
 * 2026, Violet").
 */
export function monthGridValue(t: Translate, date: string, colorName?: string | null): string {
  return [formatDate(date, t.locale), colorName].filter(Boolean).join(", ");
}

/**
 * A month of days (DESIGN-1.1 §4.3), extracted from 1.0's date picker.
 *
 * `adjustable` (the tablet's inline grid): for the screen reader the whole grid is ONE
 * adjustable element, "Date, Saturday, December 5, 2026, Violet", that a swipe up or down
 * moves by a day (also across months), so the 35–42 day cells never stand between the reader
 * and the day's readings; the cells are hidden from it, and sighted taps still choose a day.
 *
 * Otherwise (the Choose a date sheet) each day is a button that says its full date and which
 * is chosen, as in 1.0.
 */
export function MonthGrid({
  month,
  value,
  onSelect,
  weekStart = 0,
  adjustable = false,
  colorName,
  todayRef,
  testID,
}: {
  /** The month shown (m 0–11). */
  month: { y: number; m: number };
  /** The chosen day; null with none chosen yet. */
  value: string | null;
  onSelect: (date: string) => void;
  weekStart?: 0 | 1;
  adjustable?: boolean;
  /** The chosen day's liturgical colour in words, when known (said with the value). */
  colorName?: string | null;
  /** Today's cell, while the month shown has it (for "Go to today"). */
  todayRef?: Ref<ViewRef>;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const today = useToday();
  const cells = monthCells(month.y, month.m, weekStart);
  const letters = weekdayLetters(t.locale, weekStart);
  const cell = Math.max(minTarget, Math.round(40 * Math.min(fontScale, 1.6)));
  const step = (n: number) => {
    const next = addDays(value ?? today, n);
    if (inRange(next)) onSelect(next);
  };
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "increment") step(1);
    else if (e.nativeEvent.actionName === "decrement") step(-1);
  };
  const grid = (
    <View
      // The cells: buttons in the sheet; drawn only (touch still works) when the grid is one
      // adjustable element.
      {...(adjustable
        ? {
            importantForAccessibility: "no-hide-descendants" as const,
            accessibilityElementsHidden: true,
          }
        : null)}
      style={{ gap: space.hair }}
    >
      <View
        style={{ flexDirection: "row" }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {letters.map((w, i) => (
          <Text
            key={i}
            variant="label"
            tone="faint"
            style={{ flex: 1, textAlign: "center" }}
            maxFontSizeMultiplier={1.5}
          >
            {w}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((c, i) => {
          if (!c) return <View key={i} style={{ width: `${100 / 7}%`, minHeight: cell }} />;
          const selected = c === value;
          const isToday = c === today;
          const label = [formatDate(c, t.locale), isToday ? t("tabs.today") : null]
            .filter(Boolean)
            .join(", ");
          return (
            <Focusable
              key={c}
              ref={isToday ? todayRef : undefined}
              testID={`day-${c}`}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled: !inRange(c) }}
              disabled={!inRange(c)}
              onPress={() => onSelect(c)}
              style={{
                width: `${100 / 7}%`,
                minHeight: cell,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {({ pressed }) => (
                // A square mark centred in the day's column: the chosen day filled blue (with
                // the light edge in dark), today ringed in blue.
                <View
                  style={{
                    minWidth: cell - 4,
                    minHeight: cell - 4,
                    paddingHorizontal: 2,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: siteRadius.control,
                    borderWidth: selected ? 1 : isToday ? 1.5 : 0,
                    borderColor: colors.accentEdge ?? colors.accent,
                    backgroundColor: selected
                      ? colors.accent
                      : pressed
                        ? colors.surfacePressed
                        : "transparent",
                  }}
                >
                  <Text
                    variant="meta"
                    weight={selected || isToday ? "strong" : "regular"}
                    tone={selected ? "onAccent" : "ink"}
                    maxFontSizeMultiplier={1.6}
                    style={{ fontVariant: ["lining-nums", "tabular-nums"] }}
                  >
                    {dayOfMonth(c)}
                  </Text>
                </View>
              )}
            </Focusable>
          );
        })}
      </View>
    </View>
  );
  if (!adjustable) return <View testID={testID}>{grid}</View>;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("calendar.date")}
      accessibilityValue={value ? { text: monthGridValue(t, value, colorName) } : undefined}
      accessibilityHint={t("calendar.dayAdjustHint")}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={onAction}
    >
      {grid}
    </View>
  );
}
