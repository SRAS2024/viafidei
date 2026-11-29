import { useRouter } from "expo-router";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import {
  Button,
  Card,
  LiturgicalColorBar,
  Notice,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
} from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { space } from "@/theme/tokens";

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

/** Today: the day in the Church (feast, colour), its saints and prayer. Part B fills the rest. */
export default function TodayScreen() {
  const t = useT();
  const router = useRouter();
  const today = useApiResource<Today>("/today", { query: { tz: deviceTimeZone() } });
  const date = new Intl.DateTimeFormat(t.locale === "la" ? "en" : t.locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <Screen title={t("tabs.today")} lede={t("tabs.today.lede")} testID="screen-today">
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <Text variant="meta" tone="faint" weight="medium" uppercase>
          {date}
        </Text>
      </View>
      {today.status === "loading" ? (
        <Skeleton what={t("tabs.today")} layout="detail" rows={3} />
      ) : null}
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
      {today.data?.day ? (
        <View
          style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.close }}
        >
          <Text variant="section" accessibilityRole="header" lang={today.data.day.lang}>
            {today.data.day.celebration}
          </Text>
          {today.data.day.seasonLabel ? (
            <Text variant="meta" tone="faint" lang={today.data.day.lang}>
              {[today.data.day.seasonLabel, today.data.day.rankLabel].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
          <LiturgicalColorBar color={today.data.day.color} testID="today-colour" />
        </View>
      ) : today.data?.calendar && !today.data.calendar.available && today.data.calendar.message ? (
        <View style={{ padding: space.gutter }}>
          <Notice text={today.data.calendar.message} />
        </View>
      ) : null}
      {today.data?.prayerOfTheDay ? (
        <>
          <SectionHeader title={t("site:nav.prayers")} />
          <View style={{ padding: space.gutter }}>
            <Card
              title={today.data.prayerOfTheDay.title}
              subtitle={today.data.prayerOfTheDay.subtitle}
              onPress={() => {
                const p = pathForItem(today.data!.prayerOfTheDay!);
                if (p) router.push(p);
              }}
            />
          </View>
        </>
      ) : null}
    </Screen>
  );
}
