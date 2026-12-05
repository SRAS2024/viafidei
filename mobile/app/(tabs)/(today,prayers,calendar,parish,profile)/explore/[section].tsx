import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, RefreshControl, useWindowDimensions, View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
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
  Screen,
  SegmentedControl,
  Sheet,
  Skeleton,
  Text,
  TextField,
} from "@/components";
import { pluralMessage, useT, type MessageKey, type Translate } from "@/i18n";
import { HUB_GROUPS } from "@/routes/hub";
import { openExternal, pathForItem, routeForIncoming } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useListState } from "@/store/lists";
import { gridColumnsFor, useTheme, useWindowClass } from "@/theme";
import { radius, space } from "@/theme/tokens";

const SECTIONS = new Set(HUB_GROUPS.flatMap((g) => g.sections.map((s) => s.key)));
const CARD_SECTIONS = new Set<SectionKey>([
  "guides",
  "devotions",
  "novenas",
  "spiritual-life",
  "our-lady",
]);
/** On a tablet these lists are a grid of cards too (DESIGN-1.1 §4.2); rows on a phone. */
const GRID_SECTIONS = new Set<SectionKey>(["saints"]);

const SEARCH_LABEL: Partial<Record<SectionKey, string>> = {
  prayers: "prayers",
  litanies: "litanies",
  saints: "saints",
  "our-lady": "ourLady",
  doctors: "doctors",
  popes: "popes",
  "spiritual-life": "spiritualLife",
  guides: "guides",
  liturgy: "liturgy",
  rites: "rites",
  "church-documents": "churchDocuments",
  devotions: "devotions",
  novenas: "novenas",
};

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

/** The search field of a list: types freely, searches after a pause or on Search. */
/** The website's "show all" chip key (FilterChips resetKey). */
const ALL = "__all__";
/** The website folds more than three filters into one Filter control (FilterChips collapseAfter). */
const COLLAPSE_AFTER = 3;

type FilterOption = { key: string; label: string; count?: number };

/**
 * The website's filter: "All" first (unless the section always filters), one choice at a
 * time; choosing the chosen one again keeps it. Up to three filters show as chips; more
 * fold into one Filter control that opens the choices in a sheet.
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
  // Centred under the search field, as the website's list controls.
  return (
    <View style={{ flexDirection: "row", justifyContent: "center" }}>
      <Focusable
        testID="filter-trigger"
        accessibilityRole="button"
        // The website's label may already end with its colon ("…by theme:").
        accessibilityLabel={`${label.replace(/[\s:：]+$/u, "")}: ${spokenChoice}`}
        onPress={() => {
          // The search field's keyboard would come back over the list when the sheet closes.
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexDirection: "row",
          alignItems: "center",
          gap: space.tight,
          paddingHorizontal: space.close + 2,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: filtered ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
          backgroundColor: filtered
            ? colors.accent
            : pressed
              ? colors.surfacePressed
              : "transparent",
        })}
      >
        <Text variant="chip" weight="medium" tone={filtered ? "onAccent" : "ink"}>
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
  // The list's rows when the pull began: the spinner shows until they are replaced.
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

function useDebouncedQuery(q: string, setQ: (q: string) => void) {
  const [text, setText] = useState(q);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return { text, setText, submit: () => setQ(text.trim().slice(0, 100)) };
}

function MoreFooter({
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
  // Centred count, then Show more across the width: the list ends symmetrically.
  return (
    <View style={{ padding: space.gutter, paddingTop: space.wide, gap: space.close }}>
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

function ItemsList({ section, title }: { section: SectionKey; title: string }) {
  const t = useT();
  const router = useNav();
  const catalog = useApiResource<Catalog>("/catalog");
  const meta = catalog.data?.sections.find((s) => s.key === section);
  const [state, setState] = useListState(section);
  const filter = state.filter ?? meta?.defaultFilter ?? null;
  const search = useDebouncedQuery(state.q, (q) => setState({ q }));
  const list = usePagedList<ItemSummary>(`/sections/${section}/items`, {
    filter: filter ?? undefined,
    q: state.q || undefined,
    pageSize: 30,
  });
  const total = list.page?.total ?? 0;
  const refreshControl = usePullToRefresh(list.items, list.error, list.reload);

  useEffect(() => {
    if (state.q && list.status === "ready" && list.page) {
      announce(
        total
          ? pluralMessage(t.locale, "site:listSearch.results", total, { query: state.q })
          : t("site:listSearch.none", { query: state.q }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.q, list.status, total]);

  const filters = meta?.filters ?? [];
  const labelKey = SEARCH_LABEL[section];
  const searchLabel = labelKey ? t(`site:listSearch.${labelKey}`) : t("search.label");
  const { windowClass, multiColumn } = useWindowClass();
  const gridColumns = gridColumnsFor(windowClass, multiColumn);
  // Card sections are a 2- or 3-column grid on a tablet; row sections stay one column.
  const cards = CARD_SECTIONS.has(section) || (gridColumns > 1 && GRID_SECTIONS.has(section));
  const numColumns = cards ? gridColumns : 1;
  const openItem = (item: ItemSummary) => {
    const p = pathForItem(item);
    if (p) router.push(p);
  };
  // The rows are drawn by the screen's own list (only those near the screen stay drawn), so
  // a long list scrolls smoothly however far "Show more" has gone.
  return (
    <Screen<ItemSummary>
      header="stack"
      title={title}
      testID={`screen-section-${section}`}
      wide={numColumns > 1}
      refreshControl={refreshControl}
      list={{
        data: list.items,
        keyExtractor: (item) => `${item.type}:${item.id}`,
        gap: cards ? space.close : 0,
        numColumns,
        renderItem: (item) =>
          cards ? (
            <View style={numColumns > 1 ? { flex: 1 } : { paddingHorizontal: space.gutter }}>
              <Card
                title={item.title}
                subtitle={item.subtitle || undefined}
                meta={item.meta}
                excerpt={item.excerpt}
                onPress={() => openItem(item)}
                fill={numColumns > 1}
              />
            </View>
          ) : (
            <ListRow
              title={item.title}
              detail={item.subtitle || undefined}
              onPress={() => openItem(item)}
            />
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
      <View
        style={{ paddingHorizontal: space.gutter, gap: space.close, paddingBottom: space.close }}
      >
        {meta?.searchable !== false ? (
          <TextField
            testID="list-search"
            label={searchLabel}
            value={search.text}
            onChangeText={search.setText}
            returnKeyType="search"
            onSubmitEditing={search.submit}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
        ) : null}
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
      {list.offline && list.items.length ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} />
        </View>
      ) : null}
      {list.status === "loading" ? (
        <Skeleton what={title} layout={cards ? "cards" : "list"} rows={8} testID="list-skeleton" />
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
      {list.status === "ready" && !list.items.length ? (
        <EmptyState
          text={state.q ? t("site:listSearch.none", { query: state.q }) : t("list.empty")}
          detail={state.q ? t("site:listSearch.noneHint") : undefined}
          testID="list-empty"
        />
      ) : null}
      {cards && list.items.length ? <View style={{ height: space.tight }} /> : null}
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

function HistoryList({ title }: { title: string }) {
  const t = useT();
  const catalog = useApiResource<Catalog>("/catalog");
  const [state, setState] = useListState("history");
  const search = useDebouncedQuery(state.q, (q) => setState({ q }));
  const order = state.order ?? "oldest";
  const list = usePagedList<HistoryEvent, HistoryPage>("/history/events", {
    theme: state.filter ?? undefined,
    q: state.q || undefined,
    order,
    pageSize: 60,
  });
  const filters = catalog.data?.sections.find((s) => s.key === "history")?.filters ?? [];
  const total = list.page?.total ?? 0;
  const refreshControl = usePullToRefresh(list.items, list.error, list.reload);
  return (
    <Screen<HistoryEvent>
      header="stack"
      title={title}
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
      <View
        style={{ paddingHorizontal: space.gutter, gap: space.close, paddingBottom: space.close }}
      >
        <TextField
          testID="list-search"
          label={t("site:history.searchAll")}
          value={search.text}
          onChangeText={search.setText}
          returnKeyType="search"
          onSubmitEditing={search.submit}
          autoCorrect={false}
        />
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
      {list.status === "loading" ? <Skeleton what={title} rows={10} /> : null}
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
      {list.status === "ready" && !list.items.length ? (
        <EmptyState
          text={state.q ? t("site:listSearch.none", { query: state.q }) : t("list.empty")}
          testID="list-empty"
        />
      ) : null}
    </Screen>
  );
}

/** One section of the website (/litanies, /saints, /history, …): filters, search, paging. */
export default function SectionScreen() {
  const t = useT();
  const { section } = useLocalSearchParams<{ section: string }>();
  const key = section as SectionKey;
  const known = SECTIONS.has(key);
  const entry = HUB_GROUPS.flatMap((g) => g.sections).find((s) => s.key === key);
  const title = entry ? t(entry.title) : t("notFound.title");
  if (!known) {
    return (
      <Screen header="stack" title={title} testID={`screen-section-${section}`}>
        <View style={{ padding: space.gutter }}>
          <Notice text={t("notFound.body")} />
        </View>
      </Screen>
    );
  }
  return key === "history" ? (
    <HistoryList title={title} />
  ) : (
    <ItemsList key={key} section={key} title={title} />
  );
}
