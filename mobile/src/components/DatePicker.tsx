import { useState } from "react";
import { View } from "react-native";

import { useT, useWeekStart } from "@/i18n";
import { dateOf } from "@/i18n/civil";
import { useToday } from "@/reminders/useToday";
import { addDays, formatDate, inRange, monthOf } from "@/screens/time";
import { space } from "@/theme/tokens";
import { Button, IconButton } from "./Button";
import { MonthGrid } from "./MonthGrid";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** Pure and tested: the month `n` months from `shown`, or null outside 1970–2099. */
export function stepMonth(
  shown: { y: number; m: number },
  n: number,
): { y: number; m: number } | null {
  const first = dateOf(shown.y, shown.m + 1 + n, 1);
  if (!inRange(first) && !inRange(addDays(first, 27))) return null;
  return monthOf(first);
}

/**
 * The month between its arrows ("‹ December 2026 ›"), centred; the name is a heading that
 * says the new month when it changes.
 */
export function MonthHeader({
  shown,
  onStep,
  testIDPrefix = "",
}: {
  shown: { y: number; m: number };
  onStep: (n: number) => void;
  testIDPrefix?: string;
}) {
  const t = useT();
  const label = formatDate(dateOf(shown.y, shown.m + 1, 1), t.locale, {
    month: "long",
    year: "numeric",
  });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.close }}>
      <IconButton
        icon="chevronLeft"
        label={t("calendar.previousMonth")}
        testID={`${testIDPrefix}previous-month`}
        onPress={() => onStep(-1)}
      />
      <Text
        variant="subsection"
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={{ flex: 1, textAlign: "center", fontSize: 21, lineHeight: 27 }}
      >
        {label}
      </Text>
      <IconButton
        icon="chevronRight"
        label={t("calendar.nextMonth")}
        testID={`${testIDPrefix}next-month`}
        onPress={() => onStep(1)}
      />
    </View>
  );
}

/**
 * A month of days to choose from (no native wheel): each day is a button that says its full
 * date ("Saturday, November 28, 2026, selected"); months step with Previous and Next. With no
 * day chosen yet (`value` null: a goal's due date) it opens on this month, with none selected.
 */
export function DatePicker({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: string | null;
  onChange: (date: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const weekStart = useWeekStart();
  const today = useToday();
  const [shown, setShown] = useState(() => monthOf(value ?? today));
  return (
    <Sheet
      visible={visible}
      title={t("calendar.chooseDate")}
      onClose={onClose}
      testID="date-picker"
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <MonthHeader
          shown={shown}
          onStep={(n) => {
            const next = stepMonth(shown, n);
            if (next) setShown(next);
          }}
        />
        <MonthGrid
          month={shown}
          value={value}
          weekStart={weekStart}
          onSelect={(c) => {
            onChange(c);
            onClose();
          }}
        />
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
