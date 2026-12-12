import { Redirect, useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import {
  BoxRow,
  Blocks,
  DetailHeader,
  Eyebrow,
  Focusable,
  Notice,
  PrayDailyBox,
  Screen,
  Skeleton,
  Text,
} from "@/components";
import type { Block } from "@/api/types";
import { useHours } from "@/hours/availability";
import { useT, type MessageKey } from "@/i18n";
import { usePrayingDay } from "@/reminders/useToday";
import { openExternal } from "@/routes/links";
import { deviceTimeZone, formatDate } from "@/screens/time";
import { isHourKey } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { usePrayedHere, WHOLE_PRAYER_SECONDS } from "@/streak/usePrayedHere";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * The answer the calendars lane will serve (GET /api/v1/hours/{hour}); additive fields ignored.
 * The Hours appear only when it has something to draw (hourAnswerUsable).
 */
type HourAnswer = {
  title?: string;
  date?: string;
  parts?: { heading: string; body: Block[] }[];
  fullText?: { title: string; url?: string | null; reference?: string | null } | null;
};

/**
 * One Hour of the Liturgy of the Hours, opened by its reminder or the Calendar's day, in the
 * website's detail look (1.2): "Liturgy of the Hours" over the Hour's name and the day, the
 * free parts in Via Fidei, then the app's Pray this daily box (the Hour's own daily reminder,
 * at its own time), then, at the bottom, the reference to the full approved text (owner
 * decision).
 * Only once the website serves the texts (src/hours/availability.ts); until then a link or
 * an old reminder that reaches this screen opens Today instead of an empty page.
 */
export default function HourScreen() {
  const served = useHours((s) => s.available);
  if (!served) return <Redirect href="/" />;
  return <Hour />;
}

function Hour() {
  const t = useT();
  const { minTarget } = useTheme();
  const headingRef = useRef<ViewRef>(null);
  const { hour } = useLocalSearchParams<{ hour: string }>();
  const key = isHourKey(hour) ? hour : "morning";
  const church = useSettings((s) => s.church);
  const name = t(`hours.${key}` as MessageKey);
  // Its day stays while it is prayed, also over midnight (Night Prayer begun at 11:50 PM).
  const date = usePrayingDay();
  const res = useApiResource<HourAnswer>(`/hours/${key}`, {
    keep: true,
    query: { date, tz: deviceTimeZone(), church },
  });
  const d = res.data;
  // 1.4: an Hour kept open long enough to pray it counts for the prayer streak.
  usePrayedHere(
    d?.parts?.length ? { paths: [`/hours/${key}`], seconds: () => WHOLE_PRAYER_SECONDS } : null,
  );
  return (
    <Screen
      header="explore"
      searchSection="liturgy"
      align="start"
      title={name}
      titleHidden
      headingRef={headingRef}
      testID="screen-hour"
      reading
    >
      <DetailHeader
        eyebrow={t("site:label.guide.liturgyOfTheHours")}
        title={name}
        subtitle={d?.date ? formatDate(d.date, t.locale) : null}
        headingRef={headingRef}
        testID="hour-header"
      />
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {res.status === "loading" && !d ? <Skeleton what={name} layout="detail" /> : null}
        {!d && res.status === "error" ? (
          <Notice
            tone={res.error?.code === "offline" ? "offline" : "error"}
            text={res.error?.code === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            testID="hour-error"
          />
        ) : null}
        {d?.parts?.map((p) => (
          <View key={p.heading} style={{ gap: space.tight, paddingBottom: space.close }}>
            <Text variant="subsection" accessibilityRole="header">
              {p.heading}
            </Text>
            <Blocks blocks={p.body} />
          </View>
        ))}
        {/* The app's own box at the foot, in the website's look. */}
        <View style={{ paddingTop: space.wide }}>
          <BoxRow testID="foot-actions-row">
            <PrayDailyBox target={{ kind: "hour", hourKey: key }} />
          </BoxRow>
        </View>
        {d?.fullText ? (
          <View style={{ paddingTop: space.related, gap: space.tight }} testID="hour-full-text">
            <Eyebrow accessibilityRole="header">{t("hours.fullText")}</Eyebrow>
            <Text variant="note">
              {[d.fullText.title, d.fullText.reference].filter(Boolean).join(", ")}
            </Text>
            {d.fullText.url ? (
              <Focusable
                accessibilityRole="link"
                accessibilityLabel={d.fullText.title}
                accessibilityHint={t("common.opensBrowser")}
                onPress={() => openExternal(d.fullText?.url)}
                style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" }}
              >
                <Text variant="meta" tone="link" style={{ textDecorationLine: "underline" }}>
                  {d.fullText.url.replace(/^https:\/\//, "")}
                </Text>
              </Focusable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
