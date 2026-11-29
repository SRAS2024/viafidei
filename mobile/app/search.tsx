import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { usePagedList } from "@/api/paged";
import type { ItemSummary, SearchPage } from "@/api/types";
import {
  Button,
  ListRow,
  Notice,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
  TextField,
} from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { space } from "@/theme/tokens";

const TYPES = /^[a-z-]+(,[a-z-]+)*$/;

function ResultRow({ item }: { item: ItemSummary & { place?: string | null } }) {
  const router = useRouter();
  const detail = [item.typeLabel, item.subtitle || item.place].filter(Boolean).join(" · ");
  return (
    <ListRow
      title={item.title}
      detail={detail || undefined}
      onPress={() => {
        const p = pathForItem(item);
        if (p) router.push(p);
      }}
    />
  );
}

/** One search across everything, parishes ranked like the rest (exact titles first). */
export default function SearchScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ q?: string; types?: string }>();
  const [text, setText] = useState(params.q ?? "");
  const [q, setQ] = useState(params.q ?? "");
  const types = params.types && TYPES.test(params.types) ? params.types : undefined;

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 350);
    return () => clearTimeout(id);
  }, [text]);

  const results = usePagedList<ItemSummary, SearchPage>(q ? "/search" : null, {
    q,
    types,
    pageSize: 30,
  });
  const count = results.page?.total ?? 0;
  const data = results.first;
  // Exact title matches first (tier 0), as the API ranks them; the rest keep the API's order.
  const exact = results.items.filter((i) => i.tier === 0);
  const rest = results.items.filter((i) => i.tier !== 0);

  useEffect(() => {
    if (q && results.status === "ready" && data) {
      announce(
        count ? t("site:search.resultsCount", { count, query: q }) : t("site:search.noResults"),
      );
    }
  }, [q, results.status, data, count, t]);

  return (
    <Screen header="stack" title={t("site:search.title")} testID="screen-search">
      <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
        <TextField
          testID="search-field"
          label={t("search.label")}
          placeholder={t("site:search.placeholder")}
          value={text}
          onChangeText={setText}
          autoFocus
          returnKeyType="search"
          onSubmitEditing={() => setQ(text.trim().slice(0, 100))}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>
      {!q ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {t("site:search.prompt")}
          </Text>
        </View>
      ) : null}
      {q && results.status === "loading" ? (
        <Skeleton what={t("site:search.title")} rows={6} />
      ) : null}
      {q && results.status === "error" && results.error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={results.error.code === "offline" ? "offline" : "error"}
            text={
              results.error.code === "offline"
                ? t("offline.nothingSaved")
                : t("site:search.unavailable")
            }
            action={
              <Button variant="secondary" label={t("error.retry")} onPress={results.reload} />
            }
          />
        </View>
      ) : null}
      {q && data && !count ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {t("site:search.noResults")}
          </Text>
        </View>
      ) : null}
      {exact.length && rest.length ? <SectionHeader title={t("search.exact")} /> : null}
      {exact.map((item) => (
        <ResultRow key={`${item.type}:${item.id}`} item={item} />
      ))}
      {exact.length && rest.length ? <SectionHeader title={t("search.more")} /> : null}
      {rest.map((item) => (
        <ResultRow key={`${item.type}:${item.id}`} item={item} />
      ))}
      {results.hasMore ? (
        <View style={{ padding: space.gutter, flexDirection: "row" }}>
          <Button
            variant="secondary"
            label={t("list.showMore")}
            busy={results.loadingMore}
            onPress={results.loadMore}
            testID="show-more"
          />
        </View>
      ) : null}
    </Screen>
  );
}
