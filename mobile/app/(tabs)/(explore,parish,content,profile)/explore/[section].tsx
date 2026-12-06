import { Redirect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, HistoryEvent, HistoryPage, ItemSummary, SectionKey } from "@/api/types";
import { Card, Notice, Screen, SegmentedControl, Text } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import {
  FilterControl,
  filterLabel,
  HistoryRow,
  ListNotices,
  MoreFooter,
  usePullToRefresh,
  useSectionHero,
} from "@/screens/SectionParts";
import { matchSacrament, SACRAMENT_GROUPS, SECTION_KEYS } from "@/screens/sections";
import { useListState } from "@/store/lists";
import { gridColumnsFor, useWindowClass } from "@/theme";
import { site, space } from "@/theme/tokens";

/** The website's cards that end on a quiet "Open →" (rites, Church documents). */
const OPEN_ACTION = new Set<SectionKey>(["rites", "church-documents"]);

/** A card of a section's list, as the website's ContentCard. */
function SectionCard({
  item,
  section,
  fill,
}: {
  item: ItemSummary;
  section: SectionKey;
  fill?: boolean;
}) {
  const t = useT();
  const router = useNav();
  return (
    <Card
      title={item.title}
      subtitle={item.subtitle || undefined}
      meta={item.meta}
      excerpt={item.excerpt}
      action={OPEN_ACTION.has(section) ? t("site:common.open") : undefined}
      onPress={() => {
        const p = pathForItem(item);
        if (p) router.push(p);
      }}
      fill={fill}
      testID={`card-${item.type}-${item.slug}`}
    />
  );
}

/** The website's three groups of the sacraments (CCC 1212, 1421, 1534), each under its heading. */
function SacramentGroups({ items }: { items: ItemSummary[] }) {
  const t = useT();
  const { windowClass, multiColumn } = useWindowClass();
  const across = gridColumnsFor(windowClass, multiColumn) > 1;
  const placed = new Set<string>();
  const groups = SACRAMENT_GROUPS.map((g) => {
    const members = g.keys.flatMap((key) => {
      const hit = items.find((i) => !placed.has(i.id) && matchSacrament(i.slug, i.title) === key);
      if (!hit) return [];
      placed.add(hit.id);
      return [hit];
    });
    return { ...g, members };
  });
  const rest = items.filter((i) => !placed.has(i.id));
  return (
    <View style={{ gap: site.heroBottom }}>
      {groups.map((g) =>
        g.members.length ? (
          <View key={g.key} style={{ gap: space.wide }} testID={`sacraments-${g.key}`}>
            <Text
              variant="section"
              accessibilityRole="header"
              style={{ textAlign: "center", paddingHorizontal: space.gutter }}
            >
              {t(g.title)}
            </Text>
            <View
              style={{
                flexDirection: across ? "row" : "column",
                flexWrap: "wrap",
                gap: site.gridGap,
                paddingHorizontal: space.gutter,
              }}
            >
              {g.members.map((item) => (
                <View
                  key={item.id}
                  style={across ? { flexBasis: "30%", flexGrow: 1, minWidth: 0 } : undefined}
                >
                  <SectionCard item={item} section="sacraments" fill={across} />
                </View>
              ))}
            </View>
          </View>
        ) : null,
      )}
      {rest.length ? (
        <View style={{ gap: site.gridGap, paddingHorizontal: space.gutter }}>
          {rest.map((item) => (
            <SectionCard key={item.id} item={item} section="sacraments" />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A section's list as the website's list page: its opening (label, title, sentence), the
 * filter centred under it, then the collection as the website's cards (one column on a phone,
 * a grid on a tablet), "Show more" at the end. The section's search is the Explore header's
 * search bar (it opens Search for this section, keyboard up), so the page has no field of
 * its own.
 */
function ItemsList({ section }: { section: SectionKey }) {
  const t = useT();
  const { heroRef, title, hero } = useSectionHero(section);
  const catalog = useApiResource<Catalog>("/catalog");
  const meta = catalog.data?.sections.find((s) => s.key === section);
  const [state, setState] = useListState(section);
  const filter = state.filter ?? meta?.defaultFilter ?? null;
  const grouped = section === "sacraments";
  const list = usePagedList<ItemSummary>(`/sections/${section}/items`, {
    filter: filter ?? undefined,
    pageSize: grouped ? 60 : 30,
  });
  const total = list.page?.total ?? 0;
  const refreshControl = usePullToRefresh(list.items, list.error, list.reload);
  const filters = meta?.filters ?? [];
  const { windowClass, multiColumn } = useWindowClass();
  const numColumns = grouped ? 1 : gridColumnsFor(windowClass, multiColumn);
  const head = (
    <>
      {hero}
      {filters.length ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: site.heroBottom }}>
          <FilterControl
            label={t("list.filterBy", { title })}
            filters={filters.map((f) => ({
              key: f.key,
              label: filterLabel(t, section, f.key, f.label),
              count: f.count,
            }))}
            value={filter}
            allowAll={!meta?.defaultFilter}
            onChange={(k) => setState({ filter: k })}
          />
        </View>
      ) : null}
      <ListNotices
        status={list.status}
        error={list.error}
        offline={Boolean(list.offline)}
        count={list.items.length}
        title={title}
        cards
        reload={list.reload}
      />
    </>
  );
  const screenProps = {
    header: "explore" as const,
    searchSection: section,
    title,
    titleHidden: true,
    headingRef: heroRef,
    testID: `screen-section-${section}`,
    refreshControl,
  };
  if (grouped) {
    return (
      <Screen {...screenProps}>
        {head}
        {list.items.length ? <SacramentGroups items={list.items} /> : null}
      </Screen>
    );
  }
  // The cards are drawn by the screen's own list (only those near the screen stay drawn), so a
  // long list scrolls smoothly however far "Show more" has gone.
  return (
    <Screen<ItemSummary>
      {...screenProps}
      wide={numColumns > 1}
      list={{
        data: list.items,
        keyExtractor: (item) => `${item.type}:${item.id}`,
        gap: site.gridGap,
        numColumns,
        renderItem: (item) => (
          <View style={numColumns > 1 ? { flex: 1 } : { paddingHorizontal: space.gutter }}>
            <SectionCard item={item} section={section} fill={numColumns > 1} />
          </View>
        ),
        footer: (
          <MoreFooter
            hasMore={list.hasMore}
            loadingMore={list.loadingMore}
            moreFailed={Boolean(list.moreError)}
            onMore={list.loadMore}
            shown={list.items.length}
            total={total}
          />
        ),
      }}
    >
      {head}
    </Screen>
  );
}

/** Church History (the website's /history): its opening, the theme and order, the timeline. */
function HistoryList() {
  const t = useT();
  const { heroRef, title, hero } = useSectionHero("history");
  const catalog = useApiResource<Catalog>("/catalog");
  const [state, setState] = useListState("history");
  const order = state.order ?? "oldest";
  const list = usePagedList<HistoryEvent, HistoryPage>("/history/events", {
    theme: state.filter ?? undefined,
    order,
    pageSize: 60,
  });
  const filters = catalog.data?.sections.find((s) => s.key === "history")?.filters ?? [];
  const total = list.page?.total ?? 0;
  const refreshControl = usePullToRefresh(list.items, list.error, list.reload);
  return (
    <Screen<HistoryEvent>
      header="explore"
      searchSection="history"
      title={title}
      titleHidden
      headingRef={heroRef}
      testID="screen-section-history"
      refreshControl={refreshControl}
      list={{
        data: list.items,
        keyExtractor: (e) => `${e.type}:${e.slug}`,
        renderItem: (e) => <HistoryRow e={e} />,
        footer: (
          <MoreFooter
            hasMore={list.hasMore}
            loadingMore={list.loadingMore}
            moreFailed={Boolean(list.moreError)}
            onMore={list.loadMore}
            shown={list.items.length}
            total={total}
          />
        ),
      }}
    >
      {hero}
      <View
        style={{
          paddingHorizontal: space.gutter,
          gap: space.close,
          paddingBottom: site.heroBottom,
        }}
      >
        <FilterControl
          label={t("site:history.theme.menu")}
          filters={filters.map((f) => ({
            key: f.key,
            label: filterLabel(t, "history", f.key, f.label),
          }))}
          value={state.filter}
          allowAll
          allLabel={t("site:history.theme.all")}
          onChange={(k) => setState({ filter: k })}
        />
        <SegmentedControl<"oldest" | "newest">
          label={t("site:history.order.label")}
          value={order}
          onChange={(o) => setState({ order: o })}
          options={[
            { key: "oldest", label: t("site:history.order.oldest") },
            { key: "newest", label: t("site:history.order.newest") },
          ]}
        />
      </View>
      <ListNotices
        status={list.status}
        error={list.error}
        offline={false}
        count={list.items.length}
        title={title}
        cards={false}
        reload={list.reload}
      />
    </Screen>
  );
}

/** One section of the website (/litanies, /saints, /history, …): its opening, filters, cards. */
export default function SectionScreen() {
  const t = useT();
  const { section } = useLocalSearchParams<{ section: string }>();
  const key = section as SectionKey;
  // Parishes have a page of their own (/parishes), listed under Sacraments in the menu.
  if (key === "parishes") return <Redirect href="/parishes" />;
  if (!SECTION_KEYS.has(key)) {
    return (
      <Screen header="explore" title={t("notFound.title")} testID={`screen-section-${section}`}>
        <View style={{ padding: space.gutter }}>
          <Notice text={t("notFound.body")} />
        </View>
      </Screen>
    );
  }
  return key === "history" ? <HistoryList /> : <ItemsList key={key} section={key} />;
}
