import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, View } from "react-native";

import { announce, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import {
  Button,
  ButtonRow,
  columnsShown,
  DatePicker,
  GroupedList,
  GroupedRow,
  ListRow,
  MonthGrid,
  MonthHeader,
  normalizeLiturgicalColor,
  PageHero,
  Screen,
  Sheet,
  stepMonth,
  Text,
  WeekStrip,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT, useWeekStart, type MessageKey } from "@/i18n";
import { parseWeek } from "@/reminders/readings";
import { dayResult, DayState } from "@/screens/DayView";
import {
  addDays,
  calendarDateParam,
  civilDate,
  deviceTimeZone,
  formatDate,
  inRange,
  monthOf,
  startOfWeek,
} from "@/screens/time";
import { CHURCHES, useSettings, type Church } from "@/store/settings";
import { useTheme, useWindowClass } from "@/theme";
import { space, type LiturgicalColor } from "@/theme/tokens";

const churchName = (key: Church): MessageKey => `church.${key}` as MessageKey;

/**
 * Calendar (DESIGN-1.1 §4.3; 1.2: the website's /liturgical-calendar): its opening (The
 * Church's Year, Liturgical Calendar, its sentence), then any day of the liturgical year, for
 * the Church the reader chooses (today, or the day a link asks for with ?date=YYYY-MM-DD). Phones: the Church, a week strip with each day's colour,
 * Choose a date and Go to today, then the day (its chips, readings, saints, the prayer of the
 * day and, today, the Hours). Expanded windows: the month on the left (one adjustable control
 * for the screen reader) and the day on the right.
 */
export default function CalendarScreen() {
  const t = useT();
  const { colors } = useTheme();
  const heroRef = useRef<ViewRef>(null);
  const church = useSettings((s) => s.church);
  const setChurch = useSettings((s) => s.setChurch);
  const weekStart = useWeekStart();
  const { windowClass, multiColumn } = useWindowClass();
  const twoPanes = columnsShown(windowClass, multiColumn, "expanded");
  // A link may ask for a day (/calendar?date=2026-12-25); otherwise today.
  const asked = calendarDateParam(useLocalSearchParams<{ date?: string }>().date);
  const [date, setDate] = useState(() => asked ?? civilDate(new Date()));
  const [gridMonth, setGridMonth] = useState(() => monthOf(asked ?? civilDate(new Date())));
  const lastAsked = useRef(asked);
  useEffect(() => {
    // A later link to another day, with the Calendar already open, moves to that day.
    if (asked && asked !== lastAsked.current) {
      setDate(asked);
      setGridMonth(monthOf(asked));
    }
    lastAsked.current = asked;
  }, [asked]);
  const [picking, setPicking] = useState(false);
  const [choosingChurch, setChoosingChurch] = useState(false);
  const tz = deviceTimeZone();
  const day = useApiResource<Today>("/today", { query: { date, tz, church } });
  const today = civilDate(new Date());

  // The week's colours (one cached call per week; without it the dots are simply absent).
  const weekFirst = startOfWeek(date, weekStart);
  // Only the phone's strip shows them (the tablet's grid has no colour dots).
  const week = useApiResource<unknown>(
    !twoPanes && inRange(addDays(weekFirst, 6)) ? "/readings/week" : null,
    { query: { start: weekFirst, tz, church } },
  );
  const weekColors = useMemo(() => {
    const out: Record<string, LiturgicalColor | undefined> = {};
    const parsed = week.data ? parseWeek(week.data, church) : null;
    if (parsed?.kind === "days") {
      for (const d of parsed.days) {
        const c = d.today?.day?.color;
        if (c) out[d.date] = normalizeLiturgicalColor(c);
      }
    }
    return out;
  }, [week.data, church]);

  /** Moves to a day; said once unless the control already says it (the adjustable grid). */
  const go = (next: string, say = true) => {
    if (!inRange(next)) return;
    setDate(next);
    setGridMonth(monthOf(next));
    if (say) announce(formatDate(next, t.locale));
  };

  const { shown } = dayResult(day, date, church);
  const colorName = shown?.day?.color
    ? t(`liturgical.${normalizeLiturgicalColor(shown.day.color)}` as const)
    : null;

  const [refreshing, setRefreshing] = useState(false);
  const before = useRef<Today | null>(null);
  // The spinner stays until a fresh answer (or an error) arrives, at most ten seconds.
  useEffect(() => {
    if (!refreshing) return;
    if (day.data !== before.current || day.error) setRefreshing(false);
    const id = setTimeout(() => setRefreshing(false), 10_000);
    return () => clearTimeout(id);
  }, [refreshing, day.data, day.error]);

  const churchRow = (
    <GroupedList>
      <GroupedRow
        testID="church-row"
        title={t("calendar.church")}
        value={t(churchName(church))}
        role="button"
        chevron
        hint={t("calendar.churchHint")}
        onPress={() => setChoosingChurch(true)}
      />
    </GroupedList>
  );
  // In the tablet's month pane (340 pt) the two buttons stand one under the other.
  const jumps = (
    <ButtonRow columns={twoPanes ? 1 : 2}>
      <Button
        variant="secondary"
        label={t("calendar.chooseDate")}
        testID="choose-date"
        onPress={() => setPicking(true)}
      />
      {/* Always mounted, so pressing it never leaves the screen reader on nothing. */}
      <Button
        variant="secondary"
        label={t("calendar.goToToday")}
        testID="go-to-today"
        disabled={date === today}
        disabledHint={t("calendar.alreadyToday")}
        onPress={() => go(today)}
      />
    </ButtonRow>
  );
  const dayView = <DayState day={day} date={date} church={church} what={t("tabs.calendar")} />;

  return (
    <Screen
      header="explore"
      // E8: the calendar is the website's Liturgy group; its search bar looks there.
      searchSection="liturgy"
      title={t("site:nav.liturgicalCalendar")}
      titleHidden
      headingRef={heroRef}
      testID="screen-calendar"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.accent]}
          accessibilityLabel={t("today.refresh")}
          onRefresh={() => {
            haptics.light();
            before.current = day.data;
            setRefreshing(true);
            day.reload();
            week.reload();
          }}
        />
      }
      columns={
        twoPanes
          ? {
              left: (
                <View testID="calendar-month-pane">
                  {churchRow}
                  <View style={{ padding: space.gutter, gap: space.gutter }}>
                    <MonthHeader
                      shown={gridMonth}
                      testIDPrefix="grid-"
                      onStep={(n) => {
                        const next = stepMonth(gridMonth, n);
                        if (next) setGridMonth(next);
                      }}
                    />
                    <MonthGrid
                      testID="month-grid"
                      month={gridMonth}
                      value={date}
                      weekStart={weekStart}
                      adjustable
                      colorName={colorName}
                      onSelect={(d) => {
                        haptics.selection();
                        // The adjustable control says its new value itself.
                        go(d, false);
                      }}
                    />
                    {jumps}
                  </View>
                </View>
              ),
              right: dayView,
              leftWidth: 340,
              rightMaxWidth: 640,
              minClass: "expanded",
            }
          : undefined
      }
    >
      <PageHero
        eyebrow={t("hero.calendar.eyebrow")}
        title={t("site:nav.liturgicalCalendar")}
        subtitle={t("hero.calendar.subtitle")}
        headingRef={heroRef}
        testID="calendar-hero"
      />
      {twoPanes ? null : (
        <>
          {churchRow}
          <View style={{ padding: space.gutter, gap: space.gutter }}>
            <WeekStrip
              start={weekFirst}
              value={date}
              colors={weekColors}
              onSelect={(d) => go(d)}
              onWeek={(dir) => go(addDays(date, dir * 7))}
            />
            {jumps}
          </View>
          <View
            aria-hidden
            style={{ height: 1, marginHorizontal: space.gutter, backgroundColor: colors.rule }}
          />
          {dayView}
        </>
      )}
      <DatePicker
        key={date}
        visible={picking}
        value={date}
        onChange={(d) => go(d)}
        onClose={() => setPicking(false)}
      />
      <Sheet
        visible={choosingChurch}
        title={t("calendar.church")}
        onClose={() => setChoosingChurch(false)}
        testID="church-sheet"
      >
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Text variant="meta" tone="faint">
            {t("calendar.churchNote")}
          </Text>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("calendar.church")}>
          {CHURCHES.map((c) => (
            <ListRow
              key={c}
              testID={`church-${c}`}
              title={t(churchName(c))}
              role="radio"
              selected={church === c}
              onPress={() => {
                setChurch(c);
                setChoosingChurch(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
