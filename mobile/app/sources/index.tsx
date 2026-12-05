import { useState } from "react";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { SourcesPage } from "@/api/types";
import { Button, Notice, PageNumbers, Screen, Skeleton, SourceEntry, Text } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

/**
 * Profile › Sources: every book, Church document collection, website and dataset Via Fidei
 * draws on, in one alphabetical list (GET /api/v1/sources), 50 to a page, with the page
 * numbers at the bottom: no letter index and no labels (the owner's wish, as on the
 * website). A new page scrolls to the top and puts the screen reader on the heading.
 */
export default function SourcesScreen() {
  const t = useT();
  const [page, setPage] = useState(1);
  const list = useApiResource<SourcesPage>("/sources", { query: { page } });
  const d = list.data;
  const items = Array.isArray(d?.items) ? d.items : [];
  return (
    <Screen
      header="stack"
      title={t("site:sources.title")}
      lede={t("site:sources.lede")}
      titlePending={list.status === "loading"}
      scrollTopKey={page}
      testID="screen-sources"
    >
      {list.status === "loading" ? (
        <Skeleton what={t("site:sources.title")} layout="list" rows={8} />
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
      {d ? (
        <View testID="sources-list">
          {list.offline ? (
            <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
              <Notice tone="offline" text={t("offline.showingSaved")} />
            </View>
          ) : null}
          {items.length === 0 ? (
            <View style={{ paddingHorizontal: space.gutter }}>
              <Text variant="note">{t("sources.none")}</Text>
            </View>
          ) : null}
          {items.map((s) => (
            <SourceEntry key={s.key} source={s} />
          ))}
          <PageNumbers
            page={d.page || page}
            pages={d.pages || 1}
            onPage={(p) => setPage(Math.max(1, Math.min(p, d.pages || 1)))}
          />
        </View>
      ) : null}
    </Screen>
  );
}
