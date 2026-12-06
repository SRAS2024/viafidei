import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, RefreshControl, useWindowDimensions, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, HistoryEvent, HistoryPage, ItemSummary, SectionKey } from "@/api/types";
import {
  Accordion,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Focusable,
  Icon,
  ListRow,
  Notice,
  PageHero,
  Screen,
  SegmentedControl,
  Sheet,
  Skeleton,
  Text,
} from "@/components";
import { type MessageKey, type Translate, useT } from "@/i18n";
import { openExternal, pathForItem, routeForIncoming } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { matchSacrament, SACRAMENT_GROUPS, sectionHero, SECTION_KEYS } from "@/screens/sections";
import { useListState } from "@/store/lists";
import { gridColumnsFor, useTheme, useWindowClass } from "@/theme";
import { site, siteRadius, space } from "@/theme/tokens";

/** Filter chips in the reader's language where the website's dictionaries have the word. */
function filterLabel(t: Translate, section: SectionKey, key: string, fallback: string): string {
  const candidates: MessageKey[] =
    section === "our-lady"
      ? [`site:ourLady.filter.${key}`]
      : section === "prayers"
        ? [`site:prayers.category.${key}`]
        : section === "history"
          ? [`site:history.theme.${key}`]
          : [];
  for (const k of candidates) {
    const v = t(k);
    if (v !== k.slice(5)) return v;
  }
  return fallback;
}

/** The website's "show all" chip key (FilterChips resetKey). */
const ALL = "__all__";
/** The website folds more than three filters into one Filter control (FilterChips collapseAfter). */
const COLLAPSE_AFTER = 3;
/** The website's cards that end on a quiet "Open →" (rites, Church documents). */
const OPEN_ACTION = new Set<SectionKey>(["rites", "church-documents"]);

type FilterOption = { key: string; label: string; count?: number };

/**
 * The website's filter (FilterChips), centred under the page's opening: "All" first (unless
 * the section always filters), one choice at a time; choosing the chosen one again keeps it.
 * Up to three filters show as chips; more fold into one Filter control that opens the choices
 * in a sheet.
 */
function FilterControl({
  label,
  filters,
  value,
  allowAll,
  allLabel,
  onChange,
}: {
  label: string;
  filters: FilterOption[];
  value: string | null;
  allowAll: boolean;
  /** The website's word for "All" on this page. */
  allLabel?: string;
  onChange: (key: string | null) => void;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  if (!filters.length) return null;
  const options: FilterOption[] = allowAll
    ? [{ key: ALL, label: allLabel ?? t("site:ourLady.filter.all") }, ...filters]
    : filters;
  const chosen = value ?? (allowAll ? ALL : null);
  const pick = (k: string) => onChange(k === ALL ? null : k);
  if (filters.length <= COLLAPSE_AFTER) {
    return (
      <ChipGroup label={label} options={options} value={chosen} onChange={pick} align="center" />
    );
  }
  const active = options.find((o) => o.key === chosen) ?? null;
  const filtered = active !== null && active.key !== ALL;
  const spokenChoice = active
    ? active.count != null
      ? `${active.label}, ${active.count.toLocaleString(t.locale)}`
      : active.label
    : t("list.filter");
  return (
    <View style={{ flexDirection: "row", justifyContent: "center" }}>
      <Focusable
        testID="filter-trigger"
        accessibilityRole="button"
        // The website's label may already end with its colon ("…by theme:").
        accessibilityLabel={`${label.replace(/[\s:：]+$/u, "")}: ${spokenChoice}`}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        // The website's chip (.vf-chip): the control edge, 3 pt corners; blue once filtered.
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexDirection: "row",
          alignItems: "center",
          gap: space.tight,
          paddingHorizontal: 14,
          borderRadius: siteRadius.control,
          borderWidth: 1,
          borderColor: filtered ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
          backgroundColor: filtered
            ? colors.accent
            : pressed
              ? colors.surfacePressed
              : "transparent",
        })}
      >
        <Text variant="chip" weight="medium" tone={filtered ? "onAccent" : "soft"}>
          {filtered && active
            ? active.count != null
              ? `${active.label} ${active.count.toLocaleString(t.locale)}`
              : active.label
            : t("list.filter")}
        </Text>
        <Icon
          name="chevronDown"
          size={Math.round(16 * Math.min(fontScale, 2))}
          color={filtered ? colors.onAccent : colors.ink}
        />
      </Focusable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)} testID="filter-sheet">
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((o) => (
            <ListRow
              key={o.key}
              testID={`filter-${o.key}`}
              title={o.label}
              value={o.count != null ? o.count.toLocaleString(t.locale) : undefined}
              role="radio"
              selected={o.key === chosen}
              onPress={() => {
                pick(o.key);
                setOpen(false);
                announceAfterClosing(
                  o.count != null ? `${o.label}, ${o.count.toLocaleString(t.locale)}` : o.label,
                );
              }}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

/**
 * Pull to refresh on a list (DESIGN-1.1 §4): the light tick when it triggers; the spinner
 * stays until the list has its answer (at most ten seconds).
 */
function usePullToRefresh(items: unknown, error: unknown, reload: () => void) {
  const t = useT();
  const { colors } = useTheme();
  const [pending, setPending] = useState<{ items: unknown } | null>(null);
  const refreshing = pending !== null && pending.items === items && !error;
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setPending(null), 10_000);
    return () => clearTimeout(id);
  }, [pending]);
  return (
    <RefreshControl
      refreshing={refreshing}
      tintColor={colors.accent}
      colors={[colors.accent]}
      accessibilityLabel={t("today.refresh")}
      onRefresh={() => {
        haptics.light();
        setPending({ items });
        reload();
      }}
    />
  );
}

/** The end of a list: how many are shown of how many, then Show more across the column. */
export function MoreFooter({
  hasMore,
  loadingMore,
  moreFailed,
  onMore,
  shown,
  total,
}: {
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
  onMore: () => void;
  shown: number;
  total: number;
}) {
  const t = useT();
  if (!total) return null;
  return (
    <View style={{ padding: space.gutter, paddingTop: site.heroBottom, gap: space.close }}>
      <Text variant="meta" tone="faint" testID="list-count" style={{ textAlign: "center" }}>
        {t("list.shownOf", {
          shown: shown.toLocaleString(t.locale),
          total: total.toLocaleString(t.locale),
        })}
      </Text>
      {moreFailed ? <Notice tone="error" live text={t("list.moreFailed")} /> : null}
      {hasMore ? (
        <Button
          variant="secondary"
          label={t("list.showMore")}
          busy={loadingMore}
          onPress={onMore}
          testID="show-more"
        />
      ) : null}
    </View>
  );
}

/** The opening of a section's page in the website's words, and its heading for the screen reader. */
function useSectionHero(section: SectionKey) {
  const t = useT();
  const heroRef = useRef<ViewRef>(null);
  const words = sectionHero(section);
  const title = t(words.title);
  return {
    heroRef,
    title,
    hero: (
      <PageHero
        eyebrow={words.eyebrow ? t(words.eyebrow) : null}
        title={title}
        subtitle={words.subtitle ? t(words.subtitle) : null}
        headingRef={heroRef}
        testID="section-hero"
      />
    ),
  };
}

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

function ListNotices({
  status,
  error,
  offline,
  count,
  title,
  cards,
  reload,
}: {
  status: string;
  error: { code: string } | null | undefined;
  offline: boolean;
  count: number;
  title: string;
  cards: boolean;
  reload: () => void;
}) {
  const t = useT();
  return (
    <>
      {offline && count ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} />
        </View>
      ) : null}
      {status === "loading" ? (
        <Skeleton what={title} layout={cards ? "cards" : "list"} rows={8} testID="list-skeleton" />
      ) : null}
      {status === "error" && error ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={error.code === "offline" ? "offline" : "error"}
            text={error.code === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={reload} />}
          />
        </View>
      ) : null}
      {status === "ready" && !count ? <EmptyState text={t("list.empty")} testID="list-empty" /> : null}
    </>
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

function HistoryRow({ e }: { e: HistoryEvent }) {
  const t = useT();
  const router = useNav();
  const facts = [e.dateLabel, e.kindLabel, e.location].filter(Boolean).join(" · ");
  const open = (url: string, external: boolean) => {
    if (external) {
      openExternal(url);
      return;
    }
    const route = routeForIncoming(url);
    if (route !== "/") router.push(route as never);
  };
  return (
    <Accordion look="row" title={`${e.dateLabel}: ${e.title}`} testID={`event-${e.slug}`}>
      <View style={{ gap: space.tight }}>
        <Text variant="meta" tone="faint">
          {[facts, e.eraLabel].filter(Boolean).join(" · ")}
        </Text>
        {e.context ? (
          <Text variant="body" lang="en">
            {e.context}
          </Text>
        ) : null}
        {e.significance ? (
          <Text variant="body" tone="soft" lang="en">
            {e.significance}
          </Text>
        ) : null}
        {e.excerpt ? (
          <Text variant="note" lang="en">
            {e.excerpt}
          </Text>
        ) : null}
        {e.document ? (
          <Focusable
            accessibilityRole="link"
            accessibilityLabel={t("history.readDocument", { title: e.title })}
            onPress={() => open(e.document!.url, false)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text variant="note" tone="link" style={{ textDecorationLine: "underline" }}>
              {t("history.readDocument", { title: e.title })}
            </Text>
          </Focusable>
        ) : null}
        {e.links?.map((l) => (
          <Focusable
            key={l.url}
            accessibilityRole="link"
            accessibilityLabel={l.label}
            accessibilityHint={l.external ? t("common.opensBrowser") : undefined}
            onPress={() => open(l.url, l.external)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text variant="note" tone="link" style={{ textDecorationLine: "underline" }}>
              {l.label}
            </Text>
          </Focusable>
        ))}
      </View>
    </Accordion>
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
        style={{ paddingHorizontal: space.gutter, gap: space.close, paddingBottom: site.heroBottom }}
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
