import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce, type ViewRef } from "@/a11y";
import { usePagedList } from "@/api/paged";
import type { HistoryEvent, ItemSummary, SearchPage, SectionKey } from "@/api/types";
import {
  Box,
  BoxRow,
  Button,
  EmptyState,
  ListRow,
  Notice,
  PageHero,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
  TextField,
} from "@/components";
import { pluralMessage, useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { LIST_SEARCH, searchFocus, searchPath, searchScope, TYPES } from "@/screens/search";
import { HistoryRow } from "@/screens/SectionParts";
import { sectionHero } from "@/screens/sections";
import { space } from "@/theme/tokens";

type Result = ItemSummary & { place?: string | null };

/** A result: its title, then its kind and its line ("Rosary Chapel, Parish · Paducah, KY"). */
function ResultRow({ item }: { item: Result }) {
  const router = useNav();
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

/**
 * Search (the website's /search): one search across everything, exact titles first; or, from
 * a section's page (the Explore header's search bar), a search kept to that section, with
 * "Search all of Via Fidei" to widen it. The page's title says which ("Search prayers"); the
 * keyboard is up when it was opened to type.
 */
export default function SearchScreen() {
  const t = useT();
  const params = useLocalSearchParams<{
    q?: string;
    types?: string;
    section?: string;
    focus?: string;
  }>();
  const [scope, setScope] = useState<SectionKey | null>(() => searchScope(params.section));
  const [text, setText] = useState(params.q ?? "");
  const [q, setQ] = useState(params.q ?? "");
  const [focus] = useState(() => searchFocus(params.focus, params.q));
  const heroRef = useRef<ViewRef>(null);
  const types = !scope && params.types && TYPES.test(params.types) ? params.types : undefined;

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 350);
    return () => clearTimeout(id);
  }, [text]);

  const results = usePagedList<Result, SearchPage>(q ? searchPath(scope) : null, {
    q,
    types,
    pageSize: 30,
  });
  const count = results.page?.total ?? 0;
  const data = results.first;
  const sectionTitle = scope ? t(sectionHero(scope).title) : null;
  const title = scope
    ? LIST_SEARCH[scope]
      ? t(LIST_SEARCH[scope]!)
      : t("scope.searchIn", { section: sectionTitle ?? "" })
    : t("site:search.title");

  useEffect(() => {
    if (q && results.status === "ready" && data) {
      announce(
        scope
          ? count
            ? pluralMessage(t.locale, "site:listSearch.results", count, { query: q })
            : t("site:listSearch.none", { query: q })
          : count
            ? t("site:search.resultsCount", { count, query: q })
            : t("site:search.noResults"),
      );
    }
  }, [q, results.status, data, count, t, scope]);

  // Everywhere: the exact matches under their heading, then the rest under theirs (as the
  // website's groups); in a section: its own order.
  const exact = scope ? [] : results.items.filter((i) => i.tier === 0);
  const rest = scope ? results.items : results.items.filter((i) => i.tier !== 0);
  type Entry = { kind: "heading"; title: string } | { kind: "item"; item: Result };
  const entries: Entry[] =
    exact.length && rest.length
      ? [
          { kind: "heading", title: t("search.exact") },
          ...exact.map((item) => ({ kind: "item" as const, item })),
          { kind: "heading", title: t("search.more") },
          ...rest.map((item) => ({ kind: "item" as const, item })),
        ]
      : [...exact, ...rest].map((item) => ({ kind: "item" as const, item }));
  return (
    <Screen<Entry>
      header="stack"
      title={title}
      titleHidden
      headingRef={heroRef}
      testID="screen-search"
      list={{
        data: entries,
        keyExtractor: (e) =>
          e.kind === "heading" ? `h:${e.title}` : `${e.item.type}:${e.item.id ?? e.item.slug}`,
        renderItem: (e) =>
          e.kind === "heading" ? (
            <SectionHeader title={e.title} />
          ) : scope === "history" ? (
            <HistoryRow e={e.item as unknown as HistoryEvent} />
          ) : (
            <ResultRow item={e.item} />
          ),
        footer: results.hasMore ? (
          <View style={{ padding: space.gutter, paddingTop: space.wide }}>
            <Button
              variant="secondary"
              label={t("list.showMore")}
              busy={results.loadingMore}
              onPress={results.loadMore}
              testID="show-more"
            />
          </View>
        ) : null,
      }}
    >
      {/* "Search" says what the page is: no line under it (the website's rule). */}
      <PageHero title={title} headingRef={heroRef} testID="search-hero" />
      <View
        style={{ paddingHorizontal: space.gutter, paddingBottom: space.close, gap: space.close }}
      >
        <TextField
          testID="search-field"
          label={scope ? title : t("search.label")}
          placeholder={
            scope === "parishes"
              ? t("site:listSearch.parishesPlaceholder")
              : t("site:search.placeholder")
          }
          value={text}
          onChangeText={setText}
          autoFocus={focus}
          returnKeyType="search"
          onSubmitEditing={() => setQ(text.trim().slice(0, 100))}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        {scope ? (
          <BoxRow align="center">
            <Box
              label={t("scope.everywhere")}
              hint={t("scope.everywhereHint")}
              onPress={() => {
                setScope(null);
                announce(t("scope.everywhereDone"));
              }}
              testID="search-everywhere"
            />
          </BoxRow>
        ) : null}
      </View>
      {!q ? (
        <View style={{ paddingHorizontal: space.wide, paddingTop: space.tight }}>
          <Text variant="note" tone="soft" style={{ textAlign: "center" }}>
            {t("site:search.prompt")}
          </Text>
        </View>
      ) : null}
      {q && results.status === "loading" ? <Skeleton what={title} rows={6} /> : null}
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
        <EmptyState
          text={scope ? t("site:listSearch.none", { query: q }) : t("site:search.noResults")}
        />
      ) : null}
    </Screen>
  );
}
