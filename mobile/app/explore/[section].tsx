import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, HistoryEvent, HistoryPage, ItemSummary, SectionKey } from "@/api/types";
import {
  Accordion,
  Button,
  Card,
  ChipGroup,
  Focusable,
  ListRow,
  Notice,
  Screen,
  SegmentedControl,
  Skeleton,
  Text,
  TextField,
} from "@/components";
import { useT, type MessageKey, type Translate } from "@/i18n";
import { HUB_GROUPS } from "@/routes/hub";
import { openExternal, pathForItem, routeForIncoming } from "@/routes/links";
import { useListState } from "@/store/lists";
import { space } from "@/theme/tokens";

const SECTIONS = new Set(HUB_GROUPS.flatMap((g) => g.sections.map((s) => s.key)));
const CARD_SECTIONS = new Set<SectionKey>([
  "guides",
  "devotions",
  "novenas",
  "spiritual-life",
  "our-lady",
]);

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
  return (
    <View style={{ padding: space.gutter, gap: space.close, alignItems: "flex-start" }}>
      <Text variant="meta" tone="faint" testID="list-count">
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
  const router = useRouter();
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

  useEffect(() => {
    if (state.q && list.status === "ready" && list.page) {
      announce(
        total
          ? t(total === 1 ? "site:listSearch.results.one" : "site:listSearch.results.other", {
              count: total,
              query: state.q,
            })
          : t("site:listSearch.none", { query: state.q }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.q, list.status, total]);

  const filters = meta?.filters ?? [];
  const labelKey = SEARCH_LABEL[section];
  const searchLabel = labelKey ? t(`site:listSearch.${labelKey}`) : t("search.label");
  return (
    <>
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
        {filters.length ? (
          <ChipGroup
            label={t("list.filterBy", { title })}
            options={filters.map((f) => ({
              key: f.key,
              label: filterLabel(t, section, f.key, f.label),
              count: f.count,
            }))}
            value={filter}
            onChange={(k) => setState({ filter: k === filter && !meta?.defaultFilter ? null : k })}
          />
        ) : null}
      </View>
      {list.offline && list.items.length ? (
        <View style={{ padding: space.gutter }}>
          <Notice tone="offline" text={t("offline.showingSaved")} />
        </View>
      ) : null}
      {list.status === "loading" ? (
        <Skeleton
          what={title}
          layout={CARD_SECTIONS.has(section) ? "cards" : "list"}
          rows={8}
          testID="list-skeleton"
        />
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
        <View style={{ paddingHorizontal: space.gutter, gap: space.tight }}>
          <Text variant="note" tone="soft">
            {state.q ? t("site:listSearch.none", { query: state.q }) : t("list.empty")}
          </Text>
          {state.q ? (
            <Text variant="meta" tone="faint">
              {t("site:listSearch.noneHint")}
            </Text>
          ) : null}
        </View>
      ) : null}
      {CARD_SECTIONS.has(section) ? (
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          {list.items.map((item) => (
            <Card
              key={`${item.type}:${item.id}`}
              title={item.title}
              subtitle={item.subtitle || undefined}
              meta={item.meta}
              excerpt={item.excerpt}
              onPress={() => {
                const p = pathForItem(item);
                if (p) router.push(p);
              }}
            />
          ))}
        </View>
      ) : (
        list.items.map((item) => (
          <ListRow
            key={`${item.type}:${item.id}`}
            title={item.title}
            detail={item.subtitle || undefined}
            onPress={() => {
              const p = pathForItem(item);
              if (p) router.push(p);
            }}
          />
        ))
      )}
      <MoreFooter
        hasMore={list.hasMore}
        loadingMore={list.loadingMore}
        moreFailed={Boolean(list.moreError)}
        onMore={list.loadMore}
        shown={list.items.length}
        total={total}
      />
    </>
  );
}

function HistoryRow({ e }: { e: HistoryEvent }) {
  const t = useT();
  const router = useRouter();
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
    <Accordion title={`${e.dateLabel}: ${e.title}`} testID={`event-${e.slug}`}>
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
  return (
    <>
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
        <ChipGroup
          label={t("site:history.theme.menu")}
          options={[
            { key: "all", label: t("site:history.theme.all") },
            ...filters.map((f) => ({
              key: f.key,
              label: filterLabel(t, "history", f.key, f.label),
            })),
          ]}
          value={state.filter ?? "all"}
          onChange={(k) => setState({ filter: k === "all" ? null : k })}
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
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {state.q ? t("site:listSearch.none", { query: state.q }) : t("list.empty")}
          </Text>
        </View>
      ) : null}
      {list.items.map((e) => (
        <HistoryRow key={`${e.type}:${e.slug}`} e={e} />
      ))}
      <MoreFooter
        hasMore={list.hasMore}
        loadingMore={list.loadingMore}
        moreFailed={Boolean(list.moreError)}
        onMore={list.loadMore}
        shown={list.items.length}
        total={total}
      />
    </>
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
  return (
    <Screen header="stack" title={title} testID={`screen-section-${section}`}>
      {!known ? (
        <View style={{ padding: space.gutter }}>
          <Notice text={t("notFound.body")} />
        </View>
      ) : key === "history" ? (
        <HistoryList title={title} />
      ) : (
        <ItemsList section={key} title={title} />
      )}
    </Screen>
  );
}
