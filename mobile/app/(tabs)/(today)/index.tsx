import { useEffect, useRef, useState } from "react";
import { RefreshControl } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import { Screen } from "@/components";
import { useT } from "@/i18n";
import { DayState } from "@/screens/DayView";
import { civilDate, deviceTimeZone, formatDate } from "@/screens/time";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";

/** Today: the liturgical day, its readings in full, the saints and the prayer of the day. */
export default function TodayScreen() {
  const t = useT();
  const { colors } = useTheme();
  const church = useSettings((s) => s.church);
  const [date, setDate] = useState(() => civilDate(new Date()));
  // A phone left open past midnight moves on to the new day when it comes back.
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
      lede={t("tabs.today.lede")}
      testID="screen-today"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.accent]}
          accessibilityLabel={t("today.refresh")}
          onRefresh={() => {
            before.current = today.data;
            setRefreshing(true);
            setDate(civilDate(new Date()));
            today.reload();
          }}
        />
      }
    >
      <DayState
        day={today}
        date={date}
        church={church}
        what={t("tabs.today")}
        dateLabel={formatDate(date, t.locale)}
      />
    </Screen>
  );
}
