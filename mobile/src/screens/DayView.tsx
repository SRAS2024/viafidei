import { useRouter } from "expo-router";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";

import { spoken } from "@/a11y";
import { useApiResource, type ResourceState } from "@/api/hooks";
import type { Readings, ReadingsResponse, Today } from "@/api/types";
import {
  Button,
  Card,
  Eyebrow,
  lineHeightFor,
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
import { radius, space, type TypeRole } from "@/theme/tokens";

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
  dateLabel,
}: {
  day: ResourceState<Today>;
  date: string;
  church: string;
  what: string;
  /** The date in words, drawn under the celebration as the website's readings page does. */
  dateLabel?: string;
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
      {day.status === "loading" ? <DaySkeleton what={what} dateLabel={dateLabel} /> : null}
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
      {shown ? (
        <DayView key={`${date}|${church}`} data={shown} church={church} dateLabel={dateLabel} />
      ) : null}
    </>
  );
}

/**
 * The shape of the day that is coming, line for line as DayView draws it (eyebrow,
 * celebration, the date in words, season, colour, cycles, then the readings), so nothing
 * moves when it arrives. The date is known already, so it is drawn for real.
 */
export function DaySkeleton({ what, dateLabel }: { what: string; dateLabel?: string }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const t = useT();
  const line = (w: `${number}%`, role: TypeRole, key?: number | string) => {
    const h = lineHeightFor(role, fontScale);
    return (
      <View key={key} style={{ height: h, justifyContent: "center" }}>
        <View
          style={{
            width: w,
            height: Math.max(6, Math.round(h * 0.42)),
            backgroundColor: colors.skeleton,
            borderRadius: radius.small,
          }}
        />
      </View>
    );
  };
  return (
    <View testID="day-skeleton">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t("loading.what", { what })}
        aria-busy
        style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.tight }}
      >
        {line("46%", "label")}
        {line("88%", "section")}
        {dateLabel ? (
          <Text variant="lede" italic tone="soft" aria-hidden>
            {dateLabel}
          </Text>
        ) : null}
        {line("40%", "meta")}
        <View style={{ paddingTop: space.hair, gap: space.tight }}>
          <View style={{ height: 3, backgroundColor: colors.skeleton, borderRadius: 1 }} />
          {line("44%", "meta")}
        </View>
        {line("52%", "meta")}
      </View>
      <View style={{ paddingTop: space.wide }} aria-hidden>
        <View
          style={{
            paddingHorizontal: space.gutter,
            paddingTop: space.related,
            paddingBottom: space.tight,
            borderBottomWidth: 1,
            borderBottomColor: colors.ruleStrong,
          }}
        >
          {line("24%", "label")}
        </View>
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.gutter }}>
          {line("42%", "subsection")}
          {line("30%", "meta")}
          <View style={{ paddingTop: space.tight }}>
            {Array.from({ length: 6 }, (_, i) => line(i % 3 === 2 ? "68%" : "100%", "body", i))}
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * One day in the Church, as the website's home and readings pages show it: the celebration,
 * season, rank and colour (in words), the readings in full, the saints and the prayer of the day.
 */
export function DayView({
  data,
  church,
  dateLabel,
}: {
  data: Today;
  church: string;
  dateLabel?: string;
}) {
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
        // The website's readings header: the calendar as an eyebrow, the celebration, the
        // date in italic, then season and rank, the colour and the cycles.
        <View
          style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.tight }}
        >
          {cal.name ? <Eyebrow>{cal.name}</Eyebrow> : null}
          <Text variant="section" accessibilityRole="header" lang={day.lang} testID="celebration">
            {day.celebration}
          </Text>
          {dateLabel ? (
            <Text variant="lede" italic tone="soft" testID="today-date">
              {dateLabel}
            </Text>
          ) : null}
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
          <View style={{ paddingTop: space.hair }}>
            <LiturgicalColorBar color={day.color} testID="day-colour" />
          </View>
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
