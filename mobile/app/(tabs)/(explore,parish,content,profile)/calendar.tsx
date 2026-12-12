import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RefreshControl, View } from "react-native";

import { announce, focusAfterSheet, useScreenReaderOn, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import {
  Button,
  columnsShown,
  DatePicker,
  ListRow,
  MonthGrid,
  MonthHeader,
  PageHero,
  Screen,
  Sheet,
  Text,
  WeekStrip,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT, useWeekStart, type MessageKey } from "@/i18n";
import { READINGS_PATH } from "@/reminders/model";
import { parseWeek } from "@/reminders/readings";
import { usePrayingDay, useToday } from "@/reminders/useToday";
import {
  CalendarControls,
  CalendarDayResult,
  CalendarField,
  CalendarPanel,
  calendarChurchParam,
  calendarMassParam,
} from "@/screens/CalendarParts";
import { DayAside, dayResult } from "@/screens/DayView";
import { refreshLabel } from "@/screens/SectionParts";
import {
  addDays,
  addMonths,
  calendarDateParam,
  deviceTimeZone,
  formatDate,
  inRange,
  monthOf,
  startOfWeek,
} from "@/screens/time";
import { CHURCHES, useSettings, type Church } from "@/store/settings";
import { usePrayedHere, WHOLE_PRAYER_SECONDS } from "@/streak/usePrayedHere";
import { normalizeLiturgicalColor, useTheme, useWindowClass } from "@/theme";
import { space, type LiturgicalColor } from "@/theme/tokens";

const churchName = (key: Church): MessageKey => `church.${key}` as MessageKey;

/**
 * Calendar (DESIGN-1.1 §4.3; 1.2: the website's /liturgical-calendar): its opening (The
 * Church's Year, Liturgical Calendar, its sentence), then the website's panel: Choose a date
 * and Church, then the day (its season and colour, the celebration, the date, Rank, Liturgical
 * colour, Sunday cycle, Weekday cycle, the calendar's lines, the readings under their title and
 * Lectionary number), for any day of the liturgical year (today, or the day a link asks for
 * with ?date=YYYY-MM-DD). The app's own extras: on phones the week strip with each day's
 * colour and Go to today inside the panel; the chips to the day's parts; under the panel the
 * saints, the prayer of the day with Pray along and, today, the Hours. Expanded windows: the
 * month on the left (one adjustable control for the screen reader) and the panel on the right.
 * The arrows over the month only turn its pages; with a screen reader, to which the month is the
 * day it stands on, they move that day by a month.
 * The country is the phone's own (the website's "Automatic"): see DECISIONS.
 */
export default function CalendarScreen() {
  const t = useT();
  const { colors } = useTheme();
  const heroRef = useRef<ViewRef>(null);
  const dateField = useRef<ViewRef>(null);
  const churchField = useRef<ViewRef>(null);
  const screenReader = useScreenReaderOn();
  const settingsChurch = useSettings((s) => s.church);
  const setChurch = useSettings((s) => s.setChurch);
  const weekStart = useWeekStart();
  const { windowClass, multiColumn } = useWindowClass();
  const twoPanes = columnsShown(windowClass, multiColumn, "expanded");
  // A link may ask for a day (/calendar?date=2026-12-25); otherwise today. It may also ask for
  // a Mass (&mass=vigil: an anticipated Mass on the main page), to open at the readings
  // (&part=readings: "Read today's Mass readings", the readings' reminder) and, since 1.3, for
  // a Church (&church=byzantine: a saved reading opens in the Church it was saved under).
  const params = useLocalSearchParams<{
    date?: string;
    mass?: string;
    part?: string;
    church?: string;
  }>();
  const asked = calendarDateParam(params.date);
  const askedMass = calendarMassParam(params.mass);
  const askedReadings = params.part === "readings";
  const askedChurch = calendarChurchParam(params.church);
  // Each link to the readings jumps to them once (a later link, with the Calendar already
  // open, again): the state follows the link as it changes (set while drawing, React's way).
  const link = `${params.date}|${params.mass}|${params.part}|${params.church}`;
  const [jumpFor, setJumpFor] = useState<string | null>(askedReadings ? link : null);
  // The Church a link asked for is shown on this page only (the member's own setting stays)
  // until they choose one here.
  const [linkChurch, setLinkChurch] = useState<Church | null>(askedChurch);
  const [seenLink, setSeenLink] = useState(link);
  if (seenLink !== link) {
    setSeenLink(link);
    setJumpFor(askedReadings ? link : null);
    setLinkChurch(askedChurch);
  }
  const church = linkChurch ?? settingsChurch;
  const jumpToReadings = jumpFor === link;
  const jumped = useCallback(() => setJumpFor(null), []);
  // Today is what is marked, and gone to. The page itself stays on the day it was opened on while
  // that day may still be read (over midnight), and is today's again in the morning, unless
  // another day was asked for or chosen.
  const today = useToday();
  const own = usePrayingDay();
  const [date, setDate] = useState(() => asked ?? own);
  const [gridMonth, setGridMonth] = useState(() => monthOf(asked ?? own));
  const [seenOwn, setSeenOwn] = useState(own);
  if (seenOwn !== own) {
    setSeenOwn(own);
    if (date === seenOwn) {
      setDate(own);
      setGridMonth(monthOf(own));
    }
  }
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

  /**
   * Moves to a day, and says it, unless the control does: the adjustable grid says its new value,
   * and "Choose a date" has the cursor back as its sheet closes.
   */
  const go = (next: string, say = true) => {
    // Past the last day there is, the one that stays says that it does.
    const to = inRange(next) ? next : date;
    setDate(to);
    setGridMonth(monthOf(to));
    if (say) announce(formatDate(to, t.locale));
  };

  const { shown } = dayResult(day, date, church);
  const isToday = date === today;
  // What is today's only (the Hours) stays with the day the page was opened on, too.
  const asToday = isToday || date === own;
  // 1.4: opened at the readings, and today's kept open long enough to pray them: they count for
  // the prayer streak. Browsing the calendar never does.
  usePrayedHere(
    askedReadings && shown?.readings && shown.readings.hasText !== false
      ? {
          paths: [READINGS_PATH],
          seconds: () => WHOLE_PRAYER_SECONDS,
          day: date,
        }
      : null,
  );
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

  const controls = (
    <CalendarControls>
      <CalendarField
        ref={dateField}
        label={t("calendar.chooseDate")}
        value={formatDate(date, t.locale)}
        icon="calendar"
        onPress={() => setPicking(true)}
        testID="choose-date"
      />
      <CalendarField
        ref={churchField}
        label={t("calendar.church")}
        value={t(churchName(church))}
        icon="chevronDown"
        hint={t("calendar.churchHint")}
        onPress={() => setChoosingChurch(true)}
        testID="church-row"
      />
    </CalendarControls>
  );
  const closeChurch = () => {
    setChoosingChurch(false);
    focusAfterSheet(churchField);
  };
  // Always mounted, so pressing it never leaves the screen reader on nothing.
  const toToday = (
    <Button
      variant="secondary"
      label={t("calendar.goToToday")}
      testID="go-to-today"
      disabled={isToday}
      disabledHint={t("calendar.alreadyToday")}
      onPress={() => go(today)}
    />
  );
  // The website's panel: the controls, then the day under a rule (.vf-calendar-result).
  const panel = (extras: ReactNode) => (
    <CalendarPanel>
      {controls}
      {extras}
      <View
        aria-hidden
        style={{ height: 1, marginTop: space.wide, backgroundColor: colors.rule }}
      />
      <View style={{ paddingTop: space.wide }}>
        <CalendarDayResult
          day={day}
          date={date}
          church={church}
          what={t("tabs.calendar")}
          hours={asToday}
          // The Mass the link asked for, on the day it asked for (today when it named none).
          mass={date === (asked ?? own) ? askedMass : null}
          jumpToReadings={jumpToReadings}
          onJumped={jumped}
        />
      </View>
    </CalendarPanel>
  );
  // Under the panel: the saints, the prayer of the day and, today, the Hours.
  const aside = shown ? <DayAside data={shown} hours={asToday} /> : null;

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
          accessibilityLabel={refreshLabel(t("today.refresh"))}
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
                  <View style={{ padding: space.gutter, gap: space.gutter }}>
                    <MonthHeader
                      shown={gridMonth}
                      testIDPrefix="grid-"
                      onShow={setGridMonth}
                      onStep={screenReader ? (n) => go(addMonths(date, n)) : undefined}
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
                    {toToday}
                  </View>
                </View>
              ),
              right: (
                <View style={{ paddingTop: space.gutter }}>
                  {panel(null)}
                  {aside}
                </View>
              ),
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
          {panel(
            // The app's own: the week with each day's colour, and Go to today.
            <View style={{ marginTop: space.gutter, gap: space.gutter }}>
              <WeekStrip
                start={weekFirst}
                value={date}
                colors={weekColors}
                onSelect={(d) => go(d)}
                onWeek={(dir) => go(addDays(date, dir * 7))}
              />
              {toToday}
            </View>,
          )}
          {aside}
        </>
      )}
      <DatePicker
        key={date}
        visible={picking}
        value={date}
        todayCloses
        onChange={(d) => go(d, false)}
        onClose={() => {
          setPicking(false);
          focusAfterSheet(dateField);
        }}
      />
      <Sheet
        visible={choosingChurch}
        title={t("calendar.church")}
        onClose={closeChurch}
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
                setLinkChurch(null);
                closeChurch();
              }}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
