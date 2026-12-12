import { useRef, useState } from "react";
import { View } from "react-native";

import { announce, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { useT, useWeekStart } from "@/i18n";
import { dateOf } from "@/i18n/civil";
import { useToday } from "@/reminders/useToday";
import { addDays, formatDate, inRange, monthOf } from "@/screens/time";
import { space } from "@/theme/tokens";
import { Button, IconButton } from "./Button";
import { MonthGrid } from "./MonthGrid";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** A month as monthOf gives it (m 0–11). */
type Month = { y: number; m: number };

/** Pure and tested: the month `n` months from `shown`, or null outside 1970–2099. */
export function stepMonth(shown: Month, n: number): Month | null {
  const first = dateOf(shown.y, shown.m + 1 + n, 1);
  if (!inRange(first) && !inRange(addDays(first, 27))) return null;
  return monthOf(first);
}

/**
 * The month between its arrows ("‹ December 2026 ›"), centred; the name is a heading. An arrow
 * shows the month it leads to and says it, as the screen reader stays on the arrow. (Said by the
 * press, on both systems: a live region does nothing on iOS.) `onStep` takes the arrows' presses
 * instead, where they do something else, and then says it.
 */
export function MonthHeader({
  shown,
  onMonth,
  onStep,
  testIDPrefix = "",
}: {
  shown: Month;
  onMonth: (month: Month) => void;
  onStep?: (n: number) => void;
  testIDPrefix?: string;
}) {
  const t = useT();
  const nameOf = ({ y, m }: Month) =>
    formatDate(dateOf(y, m + 1, 1), t.locale, { month: "long", year: "numeric" });
  const step = (n: number) => {
    if (onStep) return onStep(n);
    // Past the last month there is, the one that stays says that it does.
    const next = stepMonth(shown, n) ?? shown;
    onMonth(next);
    announce(nameOf(next));
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.close }}>
      <IconButton
        icon="chevronLeft"
        label={t("calendar.previousMonth")}
        testID={`${testIDPrefix}previous-month`}
        onPress={() => step(-1)}
      />
      <Text
        variant="subsection"
        accessibilityRole="header"
        style={{ flex: 1, textAlign: "center", fontSize: 21, lineHeight: 27 }}
      >
        {nameOf(shown)}
      </Text>
      <IconButton
        icon="chevronRight"
        label={t("calendar.nextMonth")}
        testID={`${testIDPrefix}next-month`}
        onPress={() => step(1)}
      />
    </View>
  );
}

/**
 * A month of days to choose from (no native wheel): each day is a button that says its full
 * date ("Saturday, November 28, 2026, selected"); months step with Previous and Next. With no
 * day chosen yet (`value` null: a goal's due date) it opens on this month, with none selected.
 *
 * "Go to today" goes to today in the sheet: its month, with the screen reader on the day, and the
 * choice is still the reader's. Where days are looked at and not chosen (the Calendar) it is the
 * way back to today's page: `todayCloses`.
 */
export function DatePicker({
  visible,
  value,
  onChange,
  onClose,
  todayCloses = false,
}: {
  visible: boolean;
  value: string | null;
  onChange: (date: string) => void;
  onClose: () => void;
  todayCloses?: boolean;
}) {
  const t = useT();
  const weekStart = useWeekStart();
  const today = useToday();
  const [shown, setShown] = useState(() => monthOf(value ?? today));
  // Each opening begins at the chosen day's month, or today's, wherever the last one was left.
  const [open, setOpen] = useState(visible);
  if (open !== visible) {
    setOpen(visible);
    if (visible) setShown(monthOf(value ?? today));
  }
  const todayCell = useRef<ViewRef>(null);
  return (
    <Sheet
      visible={visible}
      title={t("calendar.chooseDate")}
      onClose={onClose}
      testID="date-picker"
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <MonthHeader shown={shown} onMonth={setShown} />
        <MonthGrid
          month={shown}
          value={value}
          weekStart={weekStart}
          todayRef={todayCell}
          onSelect={(c) => {
            onChange(c);
            onClose();
          }}
        />
        <View style={{ alignItems: "center" }}>
          <Button
            variant="quiet"
            label={t("calendar.goToToday")}
            testID="date-today"
            onPress={() => {
              if (todayCloses) {
                onChange(today);
                onClose();
                return;
              }
              setShown(monthOf(today));
              focusScreenReaderOn(todayCell, 250);
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}
