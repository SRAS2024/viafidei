import type { Metadata } from "next";
import Link from "next/link";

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
 * Sources: every source Via Fidei draws on, alphabetically, 50 to a page, with a letter
 * index. Letters with no source are plain text, not links. The current letter and page
 * are marked for VoiceOver (aria-current).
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
  const { letter, page } = parseSourceQuery(first(query.letter), first(query.page));
  const all = await listAllSources();
  const result = pageOfSources(all, letter, page);

  return (
    <article className="vf-detail vf-sources">
      <header className="vf-detail-header">
        <h1 className="vf-detail-title text-ink">{t("sources.title")}</h1>
        <p className="vf-lede">{t("sources.lede")}</p>
      </header>

      <nav aria-label={t("sources.byLetter")} className="vf-letter-index">
        <ul>
          <li>
            <Link href="/sources" aria-current={letter === null ? "page" : undefined}>
              {t("sources.allLetters")}
            </Link>
          </li>
          {result.letters.map(({ letter: l, count }) => (
            <li key={l}>
              {count > 0 ? (
                <Link
                  href={`/sources?letter=${encodeURIComponent(l)}`}
                  aria-current={letter === l ? "page" : undefined}
                >
                  {l}
                </Link>
              ) : (
                <span className="vf-letter-empty">{l}</span>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {result.pages > 1 ? (
        <p className="vf-fineprint">
          {t("sources.pageOf", { page: result.page, pages: result.pages })}
        </p>
      ) : null}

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
          searchParams={{ letter: letter ?? undefined }}
          label={t("sources.pages")}
        />
      ) : null}
    </article>
  );
}
