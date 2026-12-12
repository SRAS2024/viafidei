import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type {
  Catalog,
  HistoryEvent,
  ItemSummary,
  ParishSummary,
  SearchPage,
  SectionKey,
} from "@/api/types";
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
import { deviceLocaleTags, pluralMessage, useT } from "@/i18n";
import { lineWords, typeWords } from "@/i18n/content";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { usesMiles } from "@/screens/distance";
import { ParishListCard } from "@/screens/ParishListCard";
import {
  LIST_SEARCH,
  searchFilter,
  searchFocus,
  searchPath,
  searchQuery,
  searchScope,
  spokenTogether,
  TYPES,
} from "@/screens/search";
import { filterLabel, HistoryRow, SectionCard } from "@/screens/SectionParts";
import { sectionHero } from "@/screens/sections";
import { gridColumnsFor, useWindowClass } from "@/theme";
import { site, space } from "@/theme/tokens";

type Result = ItemSummary & { place?: string | null };

/** A result: its title, then its kind and its line ("Rosary Chapel, Parish · Paducah, KY"). */
function ResultRow({ item }: { item: Result }) {
  const t = useT();
  const router = useNav();
  // The API names a result's kind, and its line until that is translated, in English.
  const kind = item.typeLabel ? typeWords(t, item.typeLabel, item.slug) : null;
  const line = lineWords(t, item.subtitle || item.place || "", item.slug);
  // A kind that opens the line as well is said once ("Novena · Novena · Comienza…").
  const detail = [line.split(" · ")[0] === kind ? null : kind, line].filter(Boolean).join(" · ");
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
 * a section's page (the Explore header's search bar), a search kept to that section and to
 * the filter its list was showing (the website's list search keeps the active filter), its
 * results drawn as that section's own cards (a parish's with Get directions and Set as my
 * parish). The filter is named under the field and in the results line, with Remove filter
 * and "Search all of Via Fidei" to widen it. The page's title says which ("Search prayers");
 * the keyboard is up when it was opened to type.
 */
export default function SearchScreen() {
  const t = useT();
  const params = useLocalSearchParams<{
    q?: string;
    types?: string;
    section?: string;
    filter?: string;
    focus?: string;
  }>();
  const [scope, setScope] = useState<SectionKey | null>(() => searchScope(params.section));
  const [chosen, setChosen] = useState<string | null>(() => searchFilter(params.filter));
  const [text, setText] = useState(params.q ?? "");
  const [q, setQ] = useState(params.q ?? "");
  const [focus] = useState(() => searchFocus(params.focus, params.q));
  const heroRef = useRef<ViewRef>(null);
  const types = !scope && params.types && TYPES.test(params.types) ? params.types : undefined;

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 350);
    return () => clearTimeout(id);
  }, [text]);

  // The section's filters (cached from its page): their words, and the one a section always
  // keeps when it has no "All" (Our Lady: Titles).
  const catalog = useApiResource<Catalog>(scope ? "/catalog" : null);
  const meta = scope ? catalog.data?.sections.find((s) => s.key === scope) : undefined;
  const filter = scope ? (chosen ?? meta?.defaultFilter ?? null) : null;
  const option = filter ? meta?.filters?.find((f) => f.key === filter) : undefined;
  const filterName =
    scope && filter ? filterLabel(t, scope, filter, option?.label ?? "") || null : null;
  const filtered = filterName ? t("scope.filtered", { filter: filterName }) : null;
  const canWiden = Boolean(scope && chosen && !meta?.defaultFilter);

  const results = usePagedList<Result, SearchPage>(
    q ? searchPath(scope) : null,
    searchQuery(scope, { q, types, filter, pageSize: 30 }),
  );
  const count = results.page?.total ?? 0;
  const miles = usesMiles(t.locale, deviceLocaleTags());
  // A section's results are its own cards: a grid on a wide window, as its list page.
  const cards = scope !== null && scope !== "history";
  const { windowClass, multiColumn } = useWindowClass();
  const numColumns = cards ? gridColumnsFor(windowClass, multiColumn) : 1;
  const data = results.first;
  const sectionTitle = scope ? t(sectionHero(scope).title) : null;
  const title = scope
    ? LIST_SEARCH[scope]
      ? t(LIST_SEARCH[scope]!)
      : t("scope.searchIn", { section: sectionTitle ?? "" })
    : t("site:search.title");

  // A section's results line, as the website's list search: how many, and the filter kept.
  const found =
    scope && q && data && count
      ? pluralMessage(t.locale, "site:listSearch.results", count, { query: q })
      : null;
  const resultsLine = [found, filtered].filter(Boolean).join(" · ");

  useEffect(() => {
    if (q && results.status === "ready" && data) {
      announce(
        scope
          ? spokenTogether(
              count
                ? pluralMessage(t.locale, "site:listSearch.results", count, { query: q })
                : t("site:listSearch.none", { query: q }),
              filtered,
            )
          : count
            ? // Counted in the reader's plural: the website's own sentence has one form only.
              pluralMessage(t.locale, "site:listSearch.results", count, { query: q })
            : t("site:search.noResults"),
      );
    }
  }, [q, results.status, data, count, t, scope, filtered]);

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
      wide={numColumns > 1}
      list={{
        data: entries,
        keyExtractor: (e) =>
          e.kind === "heading" ? `h:${e.title}` : `${e.item.type}:${e.item.id ?? e.item.slug}`,
        gap: cards ? site.gridGap : undefined,
        numColumns,
        renderItem: (e) =>
          e.kind === "heading" ? (
            <SectionHeader title={e.title} />
          ) : scope === "history" ? (
            <HistoryRow e={e.item as unknown as HistoryEvent} />
          ) : scope ? (
            <View style={numColumns > 1 ? { flex: 1 } : { paddingHorizontal: space.gutter }}>
              {scope === "parishes" ? (
                <ParishListCard
                  p={e.item as unknown as ParishSummary}
                  miles={miles}
                  fill={numColumns > 1}
                />
              ) : (
                <SectionCard item={e.item} section={scope} fill={numColumns > 1} />
              )}
            </View>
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
        {scope && (resultsLine || filtered) ? (
          <Text
            variant="meta"
            tone="faint"
            style={{ textAlign: "center" }}
            testID="search-results-line"
          >
            {resultsLine || filtered}
          </Text>
        ) : null}
        {scope ? (
          <BoxRow align="center">
            {canWiden ? (
              <Box
                label={t("scope.clearFilter")}
                hint={t("scope.clearFilterHint")}
                onPress={() => {
                  setChosen(null);
                  announce(t("scope.clearFilterDone"));
                }}
                testID="search-clear-filter"
              />
            ) : null}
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
