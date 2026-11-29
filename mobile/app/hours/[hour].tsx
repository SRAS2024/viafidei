import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import { Blocks, Focusable, Notice, Screen, Skeleton, Text } from "@/components";
import type { Block } from "@/api/types";
import { useT, type MessageKey } from "@/i18n";
import { openExternal } from "@/routes/links";
import { deviceTimeZone, civilDate } from "@/screens/time";
import { isHourKey } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { space } from "@/theme/tokens";

/** The answer the calendars lane will serve (GET /api/v1/hours/{hour}); additive fields ignored. */
type HourAnswer = {
  title?: string;
  date?: string;
  parts?: { heading: string; body: Block[] }[];
  fullText?: { title: string; url?: string | null; reference?: string | null } | null;
};

/**
 * One Hour of the Liturgy of the Hours, opened by its reminder: the free parts in Via
 * Fidei, then, at the bottom, the reference to the full approved text (owner decision).
 * Until the calendars lane serves the texts, the screen says they are coming.
 */
export default function HourScreen() {
  const t = useT();
  const { hour } = useLocalSearchParams<{ hour: string }>();
  const key = isHourKey(hour) ? hour : "morning";
  const church = useSettings((s) => s.church);
  const name = t(`hours.${key}` as MessageKey);
  const res = useApiResource<HourAnswer>(`/hours/${key}`, {
    keep: true,
    query: { date: civilDate(new Date()), tz: deviceTimeZone(), church },
  });
  const d = res.data;
  return (
    <Screen header="stack" title={name} testID="screen-hour">
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {res.status === "loading" && !d ? <Skeleton what={name} layout="detail" /> : null}
        {!d && res.status === "error" ? (
          <Notice
            text={res.error?.code === "offline" ? t("offline.nothingSaved") : t("hours.coming")}
            testID="hour-coming"
          />
        ) : null}
        {d?.parts?.map((p) => (
          <View key={p.heading} style={{ gap: space.tight }}>
            <Text variant="subsection" accessibilityRole="header">
              {p.heading}
            </Text>
            <Blocks blocks={p.body} />
          </View>
        ))}
        {d?.fullText ? (
          <View style={{ paddingTop: space.related, gap: space.tight }} testID="hour-full-text">
            <Text variant="label" weight="strong" uppercase tone="faint" accessibilityRole="header">
              {t("hours.fullText")}
            </Text>
            <Text variant="note">
              {[d.fullText.title, d.fullText.reference].filter(Boolean).join(", ")}
            </Text>
            {d.fullText.url ? (
              <Focusable
                accessibilityRole="link"
                accessibilityLabel={d.fullText.title}
                accessibilityHint={t("common.opensBrowser")}
                onPress={() => openExternal(d.fullText?.url)}
                style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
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
