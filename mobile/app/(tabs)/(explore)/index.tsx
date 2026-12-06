import { useEffect, useRef, useState } from "react";
import { RefreshControl } from "react-native";

import type { ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import { Screen } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import {
  DayAside,
  DayBodySkeleton,
  DayChips,
  DayHeader,
  DayNotices,
  DayReadings,
  dayResult,
} from "@/screens/DayView";
import { civilDate, deviceTimeZone } from "@/screens/time";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";

/**
 * Today (DESIGN-1.1 §4.1): a curated page for the day, grouped by purpose. The centred
 * header (the date and "Today", the celebration as the large title, the colour, the cycles,
 * the calendar), chips that jump to each part, then the readings in full, the saints, the
 * prayer of the day (Pray along without leaving Today) and, once served, the Hours. On an
 * expanded window the readings are the left column and the rest the right one, in the same
 * reading order as on a phone.
 */
export default function TodayScreen() {
  const t = useT();
  const { colors } = useTheme();
  const church = useSettings((s) => s.church);
  const headingRef = useRef<ViewRef>(null);
  const [date, setDate] = useState(() => civilDate(new Date()));
  // A device left open past midnight moves on to the new day when it comes back.
  useEffect(() => {
    const id = setInterval(() => {
      const now = civilDate(new Date());
      setDate((d) => (d === now ? d : now));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  const today = useApiResource<Today>("/today", {
    query: { date, tz: deviceTimeZone(), church },
  });
  const { shown, failed } = dayResult(today, date, church);
  const loading = today.status === "loading";
  const [refreshing, setRefreshing] = useState(false);
  const before = useRef<Today | null>(null);
  // The spinner stays until a fresh answer (or an error) arrives, at most ten seconds.
  useEffect(() => {
    if (!refreshing) return;
    if (today.data !== before.current || today.error) setRefreshing(false);
    const id = setTimeout(() => setRefreshing(false), 10_000);
    return () => clearTimeout(id);
  }, [refreshing, today.data, today.error]);

  return (
    <Screen
      title={t("tabs.today")}
      titleHidden
      headingRef={headingRef}
      testID="screen-today"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.accent]}
          accessibilityLabel={t("today.refresh")}
          onRefresh={() => {
            haptics.light();
            before.current = today.data;
            setRefreshing(true);
            setDate(civilDate(new Date()));
            today.reload();
          }}
        />
      }
      columns={
        shown
          ? {
              left: <DayReadings key={`${date}|${church}`} data={shown} church={church} />,
              right: <DayAside data={shown} variant="today" />,
              leftFlex: 1.6,
              rightFlex: 1,
              leftMaxWidth: 640,
              rightMinWidth: 320,
              rightMaxWidth: 380,
              minClass: "expanded",
            }
          : undefined
      }
    >
      <DayHeader
        variant="today"
        date={date}
        data={shown}
        loading={loading}
        headingRef={headingRef}
      />
      <DayNotices day={today} failed={failed} shown={shown} />
      {loading && !shown ? <DayBodySkeleton what={t("tabs.today")} /> : null}
      {shown ? <DayChips data={shown} /> : null}
    </Screen>
  );
}
