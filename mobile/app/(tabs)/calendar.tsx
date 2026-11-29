import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import { LiturgicalColorBar, Notice, Screen, Skeleton, Text } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

/** Calendar: today's place in the liturgical year (part B adds the month and the Churches). */
export default function CalendarScreen() {
  const t = useT();
  const today = useApiResource<Today>("/today", {
    query: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York" },
  });
  const day = today.data?.day;
  return (
    <Screen title={t("tabs.calendar")} lede={t("tabs.calendar.lede")} testID="screen-calendar">
      {today.status === "loading" ? (
        <Skeleton what={t("tabs.calendar")} layout="detail" rows={2} />
      ) : null}
      {today.status === "error" ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.nothingSaved")} />
        </View>
      ) : null}
      {day ? (
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          {today.data?.calendar.name ? (
            <Text variant="meta" tone="faint" weight="medium" uppercase>
              {today.data.calendar.name}
            </Text>
          ) : null}
          <Text variant="subsection" accessibilityRole="header" lang={day.lang}>
            {day.celebration}
          </Text>
          <LiturgicalColorBar color={day.color} />
          {today.data?.calendar.note ? <Notice text={today.data.calendar.note} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}
