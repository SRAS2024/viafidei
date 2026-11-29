import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Catalog, SectionPage } from "@/api/types";
import { Button, ChipGroup, ListRow, Notice, Screen, Skeleton } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { space } from "@/theme/tokens";

/** Prayers: the website's list and filters (part B adds paging, Latin and saved prayers). */
export default function PrayersScreen() {
  const t = useT();
  const router = useRouter();
  const [filter, setFilter] = useState<string | null>(null);
  const catalog = useApiResource<Catalog>("/catalog");
  const list = useApiResource<SectionPage>("/sections/prayers/items", {
    query: { filter, pageSize: 50 },
  });
  const filters = catalog.data?.sections.find((s) => s.key === "prayers")?.filters ?? [];

  return (
    <Screen title={t("site:nav.prayers")} lede={t("tabs.prayers.lede")} testID="screen-prayers">
      {filters.length ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <ChipGroup
            label={t("site:nav.prayers")}
            options={filters.map((f) => ({ key: f.key, label: f.label }))}
            value={filter}
            onChange={(k) => setFilter(k === filter ? null : k)}
          />
        </View>
      ) : null}
      {list.offline && list.data ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} />
        </View>
      ) : null}
      {list.status === "loading" ? (
        <Skeleton what={t("site:nav.prayers")} rows={8} testID="prayers-skeleton" />
      ) : null}
      {list.status === "error" && list.error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={list.error.code === "offline" ? "offline" : "error"}
            text={list.error.code === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={list.reload} />}
          />
        </View>
      ) : null}
      {list.data?.items.map((item) => (
        <ListRow
          key={item.id}
          title={item.title}
          detail={item.subtitle || undefined}
          onPress={() => {
            const p = pathForItem(item);
            if (p) router.push(p);
          }}
        />
      ))}
    </Screen>
  );
}
