import type { Metadata } from "next";
import Link from "next/link";

import { Pagination } from "@/components/ui/Pagination";
import { LICENCE_URLS, type Source } from "@/lib/content-shared/sources/catalogue";
import { listAllSources, pageOfSources, parseSourceQuery } from "@/lib/data/sources";
import { getTranslator } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translator";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return {
    title: t("sources.title"),
    description: t("sources.metaDescription"),
    alternates: { canonical: "/sources" },
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** One source: its title, who made it and the edition, its licence, and a working link. */
export function SourceEntry({ source, t, english }: { source: Source; t: Translator; english?: "en" }) {
  const edition = [source.author, source.edition, source.publisher, source.year].filter(Boolean).join(" · ");
  const licenceUrl = LICENCE_URLS[source.licence];
  const licence = t(`sources.licence.${source.licence}`);
  return (
    <li id={`src-${source.key}`} className="vf-source">
      <p className="vf-source-title">
        <cite lang={source.titleLang ?? english}>{source.title}</cite>
      </p>
      {edition ? (
        <p className="vf-source-edition" lang={english}>
          {edition}
        </p>
      ) : null}
      {source.note ? (
        <p className="vf-source-note" lang={english}>
          {source.note}
        </p>
      ) : null}
      <p className="vf-source-licence">
        {licenceUrl ? (
          <>
            {t("sources.licence", { licence: "" }).trim()}{" "}
            <a href={licenceUrl} rel="license noopener noreferrer" target="_blank">
              {licence}
              <span className="sr-only"> {t("common.opensInNewTab")}</span>
            </a>
          </>
        ) : (
          t("sources.licence", { licence })
        )}
      </p>
      {source.credit ? (
        <p className="vf-source-credit" lang="en">
          {source.credit}
        </p>
      ) : null}
      <p className="vf-source-link">
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {hostOf(source.url)}
          <span className="sr-only"> {t("common.opensInNewTab")}</span>
        </a>
      </p>
    </li>
  );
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
        <p className="vf-fineprint">{t("sources.pageOf", { page: result.page, pages: result.pages })}</p>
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
