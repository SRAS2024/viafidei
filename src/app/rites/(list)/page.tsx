import type { Metadata } from "next";
import { cache } from "react";

import {
  ContentCard,
  FilterChips,
  ListControls,
  ListSearch,
  ListSearchNoResults,
  PageHero,
  PaginatedGrid,
} from "@/components/ui";
import { filterLabel } from "@/lib/content-shared/filter-labels";
import { listPageTitleFor } from "@/lib/content-shared/list-page";
import {
  listHref,
  parseSearchQuery,
  publishedSearchFields,
  rankBySearch,
} from "@/lib/content-shared/list-search";
import { RITE_FILTERS } from "@/lib/content-shared/rite-categories";
import { applyPayloadFilter, resolvePayloadFilter } from "@/lib/content-shared/payload-filter";
import { listPublished } from "@/lib/data/published";
import { getTranslator } from "@/lib/i18n/server";
import { englishWhereUntranslated, markEnglish } from "@/lib/translation/shown-language";
import { CHURCH_RITE_KEY } from "@/lib/content-shared/calendar/churches";
import { getChurchCookieValue } from "@/lib/i18n/rite-cookie";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ filter?: string; q?: string | string[] }>;

// Rite cards show the rite's history paragraph from the payload, and the rites
// are a short closed list that runs only just past one page of cards, so the
// type is read whole and stays on one page rather than strand a card on a second.
// One read per request: the tab's title and the page both need the answer.
const loadRites = cache(async (filterKey: string, query: string) => {
  const all = await listPublished("RITE");
  const rites = applyPayloadFilter(RITE_FILTERS, all, filterKey);
  // Searched by name, family and region, then the history on the card.
  const visible = query ? rankBySearch(rites, query, (r) => publishedSearchFields(r)) : rites;
  return { all, rites, visible };
});

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { t, locale } = await getTranslator();
  const { filter, q } = await searchParams;
  const query = parseSearchQuery(q);
  const selected = resolvePayloadFilter(RITE_FILTERS, filter);
  return {
    title: await listPageTitleFor(
      {
        name: t("nav.rites"),
        filter: selected.key === "all" ? null : filterLabel(t, "rites", selected.key),
        query,
        t,
        locale,
      },
      false,
      async () => ({ total: (await loadRites(selected.key, query)).visible.length }),
    ),
  };
}

export default async function RitesPage({ searchParams }: { searchParams: SearchParams }) {
  const { t, locale } = await getTranslator();
  const { filter, q: rawQuery } = await searchParams;
  const query = parseSearchQuery(rawQuery);
  const selected = resolvePayloadFilter(RITE_FILTERS, filter);
  const [{ all, rites, visible }, selectedChurch] = await Promise.all([
    loadRites(selected.key, query),
    getChurchCookieValue(),
  ]);
  // The rite key of the visitor's Church ("Your rite" on the cards that carry it).
  const selectedRite = CHURCH_RITE_KEY[selectedChurch];
  const keep = { filter: selected.key === "all" ? undefined : selected.key };

  // Only offer a family chip when at least one rite falls under it.
  const present = new Set<string>();
  for (const f of RITE_FILTERS) {
    if (f.key === "all") continue;
    if (all.some((r) => f.matches(r.payload))) present.add(f.key);
  }

  return (
    <div>
      <PageHero
        eyebrow={t("rites.eyebrow")}
        title={t("nav.rites")}
        subtitle={t("rites.subtitle")}
      />

      <ListControls>
        <ListSearch
          action="/rites"
          query={query}
          label={t("listSearch.rites")}
          keep={keep}
          resultCount={visible.length}
          t={t}
          locale={locale}
        />
        <FilterChips
          ariaLabel={t("listFilter.rites")}
          triggerLabel={t("common.filter")}
          activeKey={selected.key}
          items={RITE_FILTERS.filter((f) => f.key === "all" || present.has(f.key)).map((f) => ({
            key: f.key,
            label: filterLabel(t, "rites", f.key),
            href: listHref("/rites", { filter: f.key === "all" ? undefined : f.key, q: query }),
          }))}
        />
      </ListControls>

      {rites.length === 0 ? (
        <div className="vf-card rounded-sm px-6 py-8 text-center font-serif text-ink-soft">
          {t("list.empty")}
        </div>
      ) : query && visible.length === 0 ? (
        <ListSearchNoResults action="/rites" query={query} keep={keep} t={t} />
      ) : (
        <PaginatedGrid
          items={visible.map((r) => {
            const payload = r.payload as Record<string, unknown>;
            const history =
              (typeof payload.history === "string" && payload.history) ||
              (typeof payload.background === "string" && payload.background) ||
              "";
            return (
              <ContentCard
                key={r.id}
                href={`/rites/${r.slug}`}
                title={r.title}
                lang={englishWhereUntranslated(locale, r.title, r.title)}
                meta={[payload.riteKey === selectedRite ? t("rites.yours") : null]}
                summary={history}
                summaryLang={markEnglish(locale)}
                action={t("common.open")}
              />
            );
          })}
        />
      )}
    </div>
  );
}
