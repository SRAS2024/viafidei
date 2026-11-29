import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { spoken } from "@/a11y";
import { useApiResource, type ResourceState } from "@/api/hooks";
import type { Readings, ReadingsResponse, Today } from "@/api/types";
import {
  Button,
  Card,
  LiturgicalColorBar,
  ListRow,
  Notice,
  ReadingsView,
  SectionHeader,
  Text,
} from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useTheme } from "@/theme";
import { radius, space, type } from "@/theme/tokens";

/** Which Mass a readings choice is (the website's ?mass=vigil|day). */
export function massOf(url: string): "vigil" | "day" | null {
  const m = url.match(/[?&]mass=(vigil|day)\b/);
  return m ? (m[1] as "vigil" | "day") : null;
}

/**
 * A day as Today and Calendar show it: the day is drawn only when the answer is for the
 * date and Church chosen (Roman days never show under another Church, nor one day's
 * feast under another date). Loading shows the day's shape; offline with nothing saved
 * for this date and Church says so, with Try again.
 */
export function DayState({
  day,
  date,
  church,
  what,
}: {
  day: ResourceState<Today>;
  date: string;
  church: string;
  what: string;
}) {
  const t = useT();
  const data = day.data;
  const shown = data && data.calendar.church === church && data.date === date ? data : null;
  const failed: "offline" | "error" | null =
    day.status === "error" && day.error
      ? day.error.code === "offline"
        ? "offline"
        : "error"
      : day.status === "ready" && !shown
        ? day.offline
          ? "offline"
          : "error"
        : null;
  return (
    <>
      {day.status === "loading" ? <DaySkeleton what={what} /> : null}
      {failed ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={failed}
            text={failed === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={day.reload} />}
          />
        </View>
      ) : null}
      {shown && day.offline ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} testID="day-offline" />
        </View>
      ) : null}
      {shown ? <DayView key={`${date}|${church}`} data={shown} church={church} /> : null}
    </>
  );
}

/** The shape of the day that is coming: heading, colour, the readings' blocks, saints' rows. */
export function DaySkeleton({ what }: { what: string }) {
  const { colors } = useTheme();
  const t = useT();
  const block = (w: `${number}%`, h: number, mt = 0) => (
    <View
      style={{
        width: w,
        height: h,
        marginTop: mt,
        backgroundColor: colors.skeleton,
        borderRadius: radius.small,
      }}
    />
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("loading.what", { what })}
      aria-busy
      style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}
      testID="day-skeleton"
    >
      {block("85%", type.section.size)}
      {block("50%", type.meta.size, space.close)}
      {block("100%", 3, space.close)}
      {block("35%", type.meta.size, space.tight)}
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ marginTop: space.wide }}>
          {block("40%", type.subsection.size)}
          {block("30%", type.meta.size, space.tight)}
          {block("100%", type.body.size, space.close)}
          {block("100%", type.body.size, space.tight)}
          {block("70%", type.body.size, space.tight)}
        </View>
      ))}
    </View>
  );
}

/**
 * One day in the Church, as the website's home and readings pages show it: the celebration,
 * season, rank and colour (in words), the readings in full, the saints and the prayer of the day.
 */
export function DayView({ data, church }: { data: Today; church: string }) {
  const t = useT();
  const router = useRouter();
  const [mass, setMass] = useState<"vigil" | "day" | null>(null);
  const chosen = useApiResource<ReadingsResponse>(mass ? "/readings" : null, {
    query: { date: data.date, mass: mass ?? undefined, church },
  });
  const readings: Readings | null | undefined =
    mass && chosen.data?.readings ? chosen.data.readings : data.readings;
  const day = data.day;
  const cal = data.calendar;
  const facts = day
    ? [
        day.sundayCycle ? `${t("site:home.today.sundayCycle")}: ${day.sundayCycle}` : null,
        day.weekdayCycle ? `${t("site:home.today.weekdayCycle")}: ${day.weekdayCycle}` : null,
      ].filter(Boolean)
    : [];
  return (
    <View>
      {!cal.available ? (
        <View style={{ padding: space.gutter }}>
          <Notice text={cal.message ?? t("calendar.notAvailable")} testID="church-unavailable" />
        </View>
      ) : null}
      {day ? (
        <View
          style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.close }}
        >
          {cal.name ? (
            <Text variant="label" weight="strong" uppercase tone="faint">
              {cal.name}
            </Text>
          ) : null}
          <Text variant="section" accessibilityRole="header" lang={day.lang} testID="celebration">
            {day.celebration}
          </Text>
          {day.seasonLabel || day.rankLabel ? (
            <Text
              variant="meta"
              tone="faint"
              lang={day.lang}
              accessibilityLabel={spoken(
                [day.seasonLabel, day.rankLabel].filter(Boolean).join(" · "),
              )}
            >
              {[day.seasonLabel, day.rankLabel].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
          <LiturgicalColorBar color={day.color} testID="day-colour" />
          {day.holyDayOfObligation && day.obligationLabel ? (
            <Text variant="note" weight="medium">
              {day.obligationLabel}
            </Text>
          ) : null}
          {facts.length ? (
            <Text variant="meta" tone="faint" accessibilityLabel={facts.join(". ")}>
              {facts.join(" · ")}
            </Text>
          ) : null}
          {cal.note ? <Notice text={cal.note} /> : null}
        </View>
      ) : null}
      {readings ? (
        <View style={{ paddingTop: space.wide }}>
          <SectionHeader title={t("site:readings.readings")} />
          <ReadingsView
            readings={readings}
            onChooseMass={(variant) => {
              const m = readings.masses?.find((x) => (x.variant ?? "day") === (variant ?? "day"));
              setMass(m ? massOf(m.url) : null);
            }}
          />
        </View>
      ) : null}
      {data.saints?.length ? (
        <View style={{ paddingTop: space.wide }}>
          <SectionHeader title={t("site:saints.today.title")} />
          {data.saints.map((s) => (
            <ListRow
              key={s.id}
              title={s.title}
              detail={s.subtitle || undefined}
              onPress={() => {
                const p = pathForItem(s);
                if (p) router.push(p);
              }}
            />
          ))}
        </View>
      ) : null}
      {data.prayerOfTheDay ? (
        <View style={{ paddingTop: space.wide }}>
          <SectionHeader title={t("today.prayerOfTheDay")} />
          <View style={{ padding: space.gutter }}>
            <Card
              title={data.prayerOfTheDay.title}
              subtitle={data.prayerOfTheDay.subtitle || undefined}
              onPress={() => {
                const p = pathForItem(data.prayerOfTheDay!);
                if (p) router.push(p);
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
