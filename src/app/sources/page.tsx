import type { Metadata } from "next";

import { Pagination } from "@/components/ui/Pagination";
import { SourceEntry } from "@/components/ui/SourceEntry";
import { listAllSources, pageOfSources, parseSourceQuery } from "@/lib/data/sources";
import { getTranslator } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return {
    title: t("sources.title"),
    description: t("sources.metaDescription"),
    alternates: { canonical: "/sources" },
  };
}

/**
 * Sources: every source Via Fidei draws on, in one alphabetical list, 50 to a page, with
 * the page numbers at the bottom (the owner's wish, 2026-12-04: no letter index and no
 * labels). The current page is marked for VoiceOver (aria-current) in the page numbers.
 */
export default async function SourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const { t, locale } = await getTranslator();
  const english = locale === "en" ? undefined : ("en" as const);
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const { page } = parseSourceQuery(undefined, first(query.page));
  const all = await listAllSources();
  const result = pageOfSources(all, null, page);

  return (
    <article className="vf-detail vf-sources">
      <header className="vf-detail-header">
        <h1 className="vf-detail-title text-ink">{t("sources.title")}</h1>
        <p className="vf-lede">{t("sources.lede")}</p>
      </header>

      {result.items.length > 0 ? (
        <ul className="vf-source-list">
          {result.items.map((source) => (
            <SourceEntry key={source.key} source={source} t={t} english={english} />
          ))}
        </ul>
      ) : (
        <p>{t("sources.empty")}</p>
      )}

      {result.pages > 1 ? (
        <Pagination
          t={t}
          basePath="/sources"
          page={result.page}
          totalPages={result.pages}
          label={t("sources.pages")}
        />
      ) : null}
    </article>
  );
}
