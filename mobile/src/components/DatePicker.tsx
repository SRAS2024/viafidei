import { useState } from "react";
import { View } from "react-native";

import { useT } from "@/i18n";
import { addDays, civilDate, formatDate, fromCivil, inRange } from "@/screens/time";
import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Button, IconButton } from "./Button";
import { Focusable } from "./Focusable";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

function monthDays(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1, 12);
  const lead = first.getDay();
  const count = new Date(year, month + 1, 0, 12).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(civilDate(new Date(year, month, d, 12)));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/**
 * A month of days to choose from (no native wheel): each day is a button that says its full
 * date ("Saturday, November 28, 2026, selected"); months step with Previous and Next.
 */
export function DatePicker({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: string;
  onChange: (date: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const [shown, setShown] = useState(() => {
    const d = fromCivil(value);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const today = civilDate(new Date());
  const cells = monthDays(shown.y, shown.m);
  const monthLabel = formatDate(civilDate(new Date(shown.y, shown.m, 1, 12)), t.locale, {
    month: "long",
    year: "numeric",
  });
  const step = (n: number) => {
    const d = new Date(shown.y, shown.m + n, 1, 12);
    if (!inRange(civilDate(d)) && !inRange(addDays(civilDate(d), 27))) return;
    setShown({ y: d.getFullYear(), m: d.getMonth() });
  };
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    formatDate(civilDate(new Date(2026, 10, 1 + i, 12)), t.locale, { weekday: "narrow" }),
  );
  return (
    <Sheet
      visible={visible}
      title={t("calendar.chooseDate")}
      onClose={onClose}
      testID="date-picker"
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {/* The month between its arrows, centred (as the calendar's day). */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.close }}>
          <IconButton
            icon="chevronLeft"
            label={t("calendar.previousMonth")}
            testID="previous-month"
            onPress={() => step(-1)}
          />
          <Text
            variant="subsection"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={{ flex: 1, textAlign: "center", fontSize: 21, lineHeight: 27 }}
          >
            {monthLabel}
          </Text>
          <IconButton
            icon="chevronRight"
            label={t("calendar.nextMonth")}
            testID="next-month"
            onPress={() => step(1)}
          />
        </View>
        <View
          style={{ flexDirection: "row" }}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {weekdays.map((w, i) => (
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
            if (!c) return <View key={i} style={{ width: `${100 / 7}%`, minHeight: minTarget }} />;
            const selected = c === value;
            const isToday = c === today;
            const label = [formatDate(c, t.locale), isToday ? t("tabs.today") : null]
              .filter(Boolean)
              .join(", ");
            return (
              <Focusable
                key={c}
                testID={`day-${c}`}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected, disabled: !inRange(c) }}
                disabled={!inRange(c)}
                onPress={() => {
                  onChange(c);
                  onClose();
                }}
                style={{
                  width: `${100 / 7}%`,
                  minHeight: minTarget,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {({ pressed }) => (
                  // A square mark centred in the day's column: the chosen day filled blue
                  // (with the light edge in dark), today outlined.
                  <View
                    style={{
                      minWidth: minTarget,
                      minHeight: minTarget,
                      paddingHorizontal: 2,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: radius.control,
                      borderWidth: selected || isToday ? 1 : 0,
                      borderColor: selected
                        ? (colors.accentEdge ?? colors.accent)
                        : colors.ruleControl,
                      backgroundColor: selected
                        ? colors.accent
                        : pressed
                          ? colors.surfacePressed
                          : "transparent",
                    }}
                  >
                    <Text
                      variant="meta"
                      weight={selected ? "strong" : "regular"}
                      tone={selected ? "onAccent" : "ink"}
                      maxFontSizeMultiplier={1.6}
                      style={{ fontVariant: ["lining-nums", "tabular-nums"] }}
                    >
                      {String(fromCivil(c).getDate())}
                    </Text>
                  </View>
                )}
              </Focusable>
            );
          })}
        </View>
        <View style={{ alignItems: "center" }}>
          <Button
            variant="quiet"
            label={t("calendar.goToToday")}
            onPress={() => {
              onChange(today);
              onClose();
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}
