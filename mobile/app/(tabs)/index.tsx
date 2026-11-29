import { useEffect, useRef, useState } from "react";
import { RefreshControl, View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import { Button, Notice, Screen, Text } from "@/components";
import { useT } from "@/i18n";
import { DaySkeleton, DayView } from "@/screens/DayView";
import { civilDate, deviceTimeZone, formatDate } from "@/screens/time";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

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
      <View style={{ paddingHorizontal: space.gutter }}>
        <Text variant="meta" tone="faint" weight="medium" uppercase testID="today-date">
          {formatDate(date, t.locale)}
        </Text>
      </View>
      {today.status === "loading" ? <DaySkeleton what={t("tabs.today")} /> : null}
      {today.offline && today.data ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} />
        </View>
      ) : null}
      {today.status === "error" && today.error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            tone={today.error.code === "offline" ? "offline" : "error"}
            live
            text={today.error.code === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={today.reload} />}
          />
        </View>
      ) : null}
      {today.data ? <DayView data={today.data} church={church} /> : null}
    </Screen>
  );
}
