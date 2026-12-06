import { Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";

import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, HistoryEvent, HistoryPage, ItemSummary, SectionKey } from "@/api/types";
import { Notice, Screen, SegmentedControl, Text } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import {
  FilterControl,
  filterLabel,
  HistoryRow,
  ListNotices,
  MoreFooter,
  SectionCard,
  usePullToRefresh,
  useSectionHero,
} from "@/screens/SectionParts";
import { SacramentBadge } from "@/components/SacramentBadges";
import { useCardFrame } from "@/components/Card";
import { Focusable, pressedLook } from "@/components/Focusable";
import {
  matchSacrament,
  SACRAMENT_CARDS,
  SACRAMENT_GROUPS,
  SECTION_KEYS,
  type SacramentKey,
} from "@/screens/sections";
import { useListState } from "@/store/lists";
import { gridColumnsFor, useTheme, useWindowClass } from "@/theme";
import { MULTI_COLUMN_MAX_FONT_SCALE } from "@/theme/layout";
import { site, space } from "@/theme/tokens";

/** The website's sacrament groups lie side by side from a 42rem (672 px) column. */
const SACRAMENT_ACROSS_MIN = 672;

/**
 * One sacrament's card, as the website's SacramentCard: the gold badge first on the card, then
 * the canonical name ("Holy Communion"), nothing else. Stacked (a phone) the card is one line,
 * badge then name; side by side the badge is centred over the name. A sacrament without a
 * published page is there, quieter, and opens nothing.
 */
function SacramentCard({
  sacrament,
  item,
  across,
}: {
  sacrament: SacramentKey;
  item?: ItemSummary;
  across: boolean;
}) {
  const t = useT();
  const router = useNav();
  const { colors } = useTheme();
  const frame = useCardFrame();
  const { fontScale } = useWindowDimensions();
  const card = SACRAMENT_CARDS[sacrament];
  const title = t(card.title);
  // Greatly enlarged on a phone, the name needs the whole width to itself (badge above).
  const column = across || fontScale > MULTI_COLUMN_MAX_FONT_SCALE;
  const look = {
    ...frame,
    flexGrow: 1,
    flexDirection: column ? ("column" as const) : ("row" as const),
    alignItems: across
      ? ("center" as const)
      : column
        ? ("flex-start" as const)
        : ("center" as const),
    gap: column ? 10 : space.gutter,
    paddingHorizontal: site.cardPadX,
    paddingVertical: across ? space.wide : site.cardPadY,
  };
  const body = (
    <>
      <SacramentBadge name={card.badge} testID={`sacrament-badge-${card.badge}`} />
      <Text
        variant="cardTitle"
        tone={item ? "ink" : "faint"}
        style={{ flexShrink: 1, textAlign: across ? "center" : "left" }}
      >
        {title}
      </Text>
    </>
  );
  if (!item) {
    return (
      <View accessible accessibilityLabel={title} style={look} testID={`sacrament-${sacrament}`}>
        {body}
      </View>
    );
  }
  return (
    <Focusable
      testID={`card-${item.type}-${item.slug}`}
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={() => {
        const p = pathForItem(item);
        if (p) router.push(p);
      }}
      style={({ pressed }) => [
        look,
        pressed && { borderColor: colors.ruleControl, backgroundColor: colors.surfacePressed },
        pressedLook(pressed, true),
      ]}
    >
      {body}
    </Focusable>
  );
}

/**
 * The website's three groups of the sacraments (CCC 1212, 1421, 1534), each under its heading,
 * all seven always shown (a sacrament with no page yet is quieter and opens nothing). From a
 * 672 pt column (the website's 42rem container) the groups lie side by side: Initiation three
 * across, Healing and Service two across.
 */
function SacramentGroups({ items }: { items: ItemSummary[] }) {
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const across = width >= SACRAMENT_ACROSS_MIN && fontScale <= MULTI_COLUMN_MAX_FONT_SCALE;
  const bySacrament = new Map<SacramentKey, ItemSummary>();
  for (const item of items) {
    const key = matchSacrament(item.slug, item.title);
    if (key && !bySacrament.has(key)) bySacrament.set(key, item);
  }
  const placed = new Set([...bySacrament.values()].map((i) => i.id));
  const rest = items.filter((i) => !placed.has(i.id));
  return (
    <View
      style={{ gap: site.heroBottom, paddingHorizontal: space.gutter }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width - 2 * space.gutter;
        setWidth((v) => (Math.abs(v - w) < 1 ? v : w));
      }}
    >
      {SACRAMENT_GROUPS.map((g) => (
        <View key={g.key} style={{ gap: space.wide }} testID={`sacraments-${g.key}`}>
          <Text variant="section" accessibilityRole="header" style={{ textAlign: "center" }}>
            {t(g.title)}
          </Text>
          <View
            accessibilityRole="list"
            style={{
              flexDirection: across ? "row" : "column",
              gap: site.gridGap,
            }}
          >
            {g.keys.map((key) => (
              <View
                key={key}
                style={across ? { flexBasis: 0, flexGrow: 1, minWidth: 0 } : undefined}
              >
                <SacramentCard sacrament={key} item={bySacrament.get(key)} across={across} />
              </View>
            ))}
          </View>
        </View>
      ))}
      {rest.length ? (
        <View style={{ gap: site.gridGap }}>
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
