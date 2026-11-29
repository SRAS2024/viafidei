import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { ItemDetail } from "@/api/types";
import { Button, Notice, Screen, Skeleton, Text } from "@/components";
import { useT } from "@/i18n";
import { SEGMENT_TYPES } from "@/routes/links";
import { space } from "@/theme/tokens";

/**
 * Any item page (/prayers/<slug>, /saints/<slug>, …). Part A draws the envelope every type
 * shares (title, subtitle, translation flag, licence credit, Share); part B draws each type's
 * body. Sections that hold two types (/our-lady, /liturgy-history) try each in turn.
 */
export function ItemScreen({ segment }: { segment: keyof typeof SEGMENT_TYPES }) {
  const t = useT();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const types = SEGMENT_TYPES[segment];
  const [typeIndex, setTypeIndex] = useState(0);
  const type = types[Math.min(typeIndex, types.length - 1)];
  const item = useApiResource<ItemDetail>(
    slug ? `/items/${type}/${encodeURIComponent(slug)}` : null,
    { keep: true },
  );

  if (item.status === "error" && item.error?.code === "not_found" && typeIndex + 1 < types.length) {
    setTypeIndex(typeIndex + 1);
  }

  const d = item.data;
  const title = d?.title ?? "";
  return (
    <Screen header="stack" title={title || " "} testID={`screen-item-${segment}`}>
      {item.status === "loading" ? (
        <Skeleton what={t("site:common.loading")} layout="detail" rows={8} />
      ) : null}
      {item.status === "error" && item.error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={item.error.code === "offline" ? "offline" : "error"}
            text={
              item.error.code === "offline"
                ? t("offline.nothingSaved")
                : item.error.code === "not_found"
                  ? t("notFound.body")
                  : item.error.code === "withdrawn"
                    ? t("error.withdrawn")
                    : t("error.generic")
            }
            action={
              item.error.code === "not_found" || item.error.code === "withdrawn" ? undefined : (
                <Button variant="secondary" label={t("error.retry")} onPress={item.reload} />
              )
            }
          />
        </View>
      ) : null}
      {d ? (
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          {item.offline ? <Notice tone="offline" text={t("offline.showingSaved")} /> : null}
          {d.subtitle ? (
            <Text variant="lede" tone="soft">
              {d.subtitle}
            </Text>
          ) : null}
          {d.language?.machineTranslated ? <Notice text={t("item.machineTranslated")} /> : null}
          <View style={{ flexDirection: "row", paddingTop: space.close }}>
            <Button
              variant="secondary"
              label={t("common.share")}
              onPress={() =>
                void Share.share({
                  message: d.share?.url ?? d.url,
                  url: d.share?.url ?? d.url,
                  title: d.share?.title ?? d.title,
                })
              }
            />
          </View>
          {d.credit ? (
            <Text variant="meta" tone="faint" style={{ paddingTop: space.related }}>
              {d.credit.text}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
