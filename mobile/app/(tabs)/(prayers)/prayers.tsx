import { useRouter } from "expo-router";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Catalog } from "@/api/types";
import { Button, ListRow, Notice, Screen, SectionHeader, Skeleton } from "@/components";
import { useT } from "@/i18n";
import { HUB_GROUPS } from "@/routes/hub";
import { space } from "@/theme/tokens";

/** The guides the website names first (owner item 16). */
const FEATURED = [
  { slug: "how-to-pray-the-rosary", title: "hub.rosary" as const },
  { slug: "how-to-pray-the-divine-mercy-chaplet", title: "hub.chaplet" as const },
];

/** Prayers tab: every section of the website, grouped as its menu, with counts. */
export default function PrayersHub() {
  const t = useT();
  const router = useRouter();
  const catalog = useApiResource<Catalog>("/catalog");
  const counts = new Map(catalog.data?.sections.map((s) => [s.key, s.count]) ?? []);
  return (
    <Screen title={t("site:nav.prayers")} lede={t("tabs.prayers.lede")} testID="screen-prayers">
      {catalog.status === "error" && catalog.error && !catalog.data ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            tone={catalog.error.code === "offline" ? "offline" : "error"}
            text={catalog.error.code === "offline" ? t("hub.offline") : t("error.generic")}
            action={
              <Button variant="secondary" label={t("error.retry")} onPress={catalog.reload} />
            }
          />
        </View>
      ) : null}
      <SectionHeader title={t("site:nav.guides")} />
      {FEATURED.map((f) => (
        <ListRow
          key={f.slug}
          title={t(f.title)}
          detail={t("hub.featuredDetail")}
          onPress={() => router.push(`/guides/${f.slug}`)}
          testID={`featured-${f.slug}`}
        />
      ))}
      {catalog.status === "loading" ? <Skeleton what={t("site:nav.prayers")} rows={6} /> : null}
      {HUB_GROUPS.map((g) => (
        <View key={g.title}>
          <SectionHeader title={t(g.title)} />
          {g.sections.map((s) => {
            const count = counts.get(s.key);
            return (
              <ListRow
                key={s.key}
                testID={`hub-${s.key}`}
                title={t(s.title)}
                value={
                  count != null
                    ? t("hub.count", { count: count.toLocaleString(t.locale) })
                    : undefined
                }
                onPress={() => router.push(`/explore/${s.key}`)}
              />
            );
          })}
        </View>
      ))}
      <SectionHeader title={t("tabs.calendar")} />
      <ListRow
        title={t("site:nav.liturgicalCalendar")}
        onPress={() => router.navigate("/calendar")}
      />
    </Screen>
  );
}
