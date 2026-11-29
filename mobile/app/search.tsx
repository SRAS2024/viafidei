import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { SearchPage } from "@/api/types";
import { Button, ListRow, Notice, Screen, Skeleton, Text, TextField } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { space } from "@/theme/tokens";

const TYPES = /^[a-z-]+(,[a-z-]+)*$/;

/** One search across everything, parishes ranked like the rest (exact titles first). */
export default function SearchScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; types?: string }>();
  const [text, setText] = useState(params.q ?? "");
  const [q, setQ] = useState(params.q ?? "");
  const types = params.types && TYPES.test(params.types) ? params.types : undefined;

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 350);
    return () => clearTimeout(id);
  }, [text]);

  const results = useApiResource<SearchPage>(q ? "/search" : null, {
    query: { q, types, pageSize: 30 },
  });
  const count = results.data?.page.total ?? 0;

  useEffect(() => {
    if (q && results.status === "ready" && results.data) {
      announce(
        count ? t("site:search.resultsCount", { count, query: q }) : t("site:search.noResults"),
      );
    }
  }, [q, results.status, results.data, count, t]);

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
      {q && results.data && !count ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {t("site:search.noResults")}
          </Text>
        </View>
      ) : null}
      {results.data?.items.map((item) => (
        <ListRow
          key={`${item.type}:${item.id}`}
          title={item.title}
          detail={[item.typeLabel, item.subtitle].filter(Boolean).join(" · ") || undefined}
          onPress={() => {
            const p = pathForItem(item);
            if (p) router.push(p);
          }}
        />
      ))}
    </Screen>
  );
}
