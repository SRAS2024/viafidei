import type { Metadata } from "next";
import { cache } from "react";

import { getTranslator } from "@/lib/i18n/server";
import { englishWhereUntranslated } from "@/lib/translation/shown-language";
import {
  ContentCard,
  FilterChips,
  LIST_PAGE_SIZE,
  ListControls,
  ListSearch,
  ListSearchNoResults,
  PageHero,
  PaginatedGrid,
  Pagination,
  pageSlice,
  parsePageParam,
} from "@/components/ui";
import { listPublished } from "@/lib/data/published";
import { sortPrayersForDisplay } from "@/lib/content-shared/display-order";
import { listPageTitleFor } from "@/lib/content-shared/list-page";
import {
  listHref,
  parseSearchQuery,
  publishedSearchFields,
  rankBySearch,
} from "@/lib/content-shared/list-search";
import {
  PRAYER_CATEGORIES,
  categorizePrayer,
  prayerCategoryLabelIn,
  prayerCategorySearchWords,
} from "@/lib/content-shared/prayer-categories";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ filter?: string; page?: string; q?: string | string[] }>;
};

/** The category a `?filter=` names, or null for the whole library. */
function selectedCategory(filter: unknown): string | null {
  return typeof filter === "string" && PRAYER_CATEGORIES.some((c) => c.value === filter)
    ? filter
    : null;
}

// The category and the search read the prayer's own fields (its type, its
// words), which the payload-free projection does not carry, so the library is
// read whole and paged here. Only the current page of cards is rendered. One read
// per request: the tab's title and the page both need the answer.
const loadPrayers = cache(async (selected: string | null, pageNumber: number, query: string) => {
  const { t } = await getTranslator();
  const prayers = sortPrayersForDisplay(await listPublished("PRAYER"));

  // Categorise each prayer (Marian / Angelic / Liturgical / …) so the filter
  // works against real data even before the worker emits canonical categories.
  const annotated = prayers.map((p) => ({
    prayer: p,
    category: categorizePrayer({
      title: p.title,
      prayerType: p.payload.prayerType as string | undefined,
      body: p.payload.body as string | undefined,
      category: p.payload.category as string | undefined,
    }),
  }));

  const present = new Set(annotated.map((a) => a.category));
  const inCategory = selected ? annotated.filter((a) => a.category === selected) : annotated;
  // Searched by title, the category on the card, and the prayer's own words.
  const visible = query
    ? rankBySearch(inCategory, query, ({ prayer, category }) =>
        publishedSearchFields(prayer, prayerCategorySearchWords(t, category)),
      )
    : inCategory;
  return { prayers, present, visible, page: pageSlice(visible, pageNumber, LIST_PAGE_SIZE) };
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { t, locale } = await getTranslator();
  const { filter, page, q } = await searchParams;
  const query = parseSearchQuery(q);
  const selected = selectedCategory(filter);
  const pageNumber = parsePageParam(page);
  return {
    title: await listPageTitleFor(
      {
        name: t("nav.prayers"),
        filter: selected ? prayerCategoryLabelIn(t, selected) : null,
        query,
        t,
        locale,
      },
      pageNumber > 1,
      async () => {
        const data = await loadPrayers(selected, pageNumber, query);
        return { pages: [data.page], total: data.visible.length };
      },
    ),
  };
}

export default async function PrayersPage({ searchParams }: Props) {
  const { t, locale } = await getTranslator();
  const { filter, page: pageParam, q: rawQuery } = await searchParams;
  const query = parseSearchQuery(rawQuery);
  const selected = selectedCategory(filter);
  const { prayers, present, visible, page } = await loadPrayers(
    selected,
    parsePageParam(pageParam),
    query,
  );
  // The chips keep the search, so a reader can narrow a search by category. Each
  // category is named in the reader's language.
  const filterChips = [
    { key: "__all__", label: t("prayers.filter.all"), href: listHref("/prayers", { q: query }) },
    ...PRAYER_CATEGORIES.filter((c) => present.has(c.value)).map((c) => ({
      key: c.value,
      label: prayerCategoryLabelIn(t, c.value),
      href: listHref("/prayers", { filter: c.value, q: query }),
    })),
  ];
  const keep = { filter: selected ?? undefined };

  return (
    <div>
      {/* No line under the title: that this is a library of Catholic prayers goes
          without saying. */}
      <PageHero eyebrow={t("nav.prayers")} title={t("prayers.title")} />

      <ListControls>
        <ListSearch
          action="/prayers"
          query={query}
          label={t("listSearch.prayers")}
          keep={keep}
          resultCount={visible.length}
          t={t}
          locale={locale}
        />
        {prayers.length > 0 ? (
          <FilterChips
            ariaLabel={t("prayers.filter.label")}
            triggerLabel={t("common.filter")}
            activeKey={selected ?? "__all__"}
            items={filterChips}
            resetKey="__all__"
          />
        ) : null}
      </ListControls>

      {prayers.length === 0 ? (
        <div className="vf-card rounded-sm px-6 py-8 text-center font-serif text-ink-soft">
          {t("list.empty")}
        </div>
      ) : query && visible.length === 0 ? (
        <ListSearchNoResults action="/prayers" query={query} keep={keep} t={t} />
      ) : (
        <>
          {/* A card is the prayer's title and, beneath it, its type; the
              prayer itself opens on its own page. "General" names no type. */}
          <PaginatedGrid
            items={page.items.map(({ prayer: p, category }) => (
              <ContentCard
                key={p.id}
                href={`/prayers/${p.slug}`}
                title={p.title}
                lang={englishWhereUntranslated(locale, p.title, p.title)}
                meta={[category !== "general" ? prayerCategoryLabelIn(t, category) : null]}
              />
            ))}
          />
          <Pagination
            t={t}
            basePath="/prayers"
            page={page.page}
            totalPages={page.pageCount}
            searchParams={{ filter: selected ?? undefined, q: query || undefined }}
          />
        </>
      )}
    </div>
  );
}
