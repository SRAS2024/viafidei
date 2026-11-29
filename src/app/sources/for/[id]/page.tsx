import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { LICENCE_URLS, letterOf } from "@/lib/content-shared/sources/catalogue";
import { sourcesForItem } from "@/lib/content-shared/sources/item-sources";
import { prisma } from "@/lib/db/client";
import { listAllSources, SOURCES_PER_PAGE } from "@/lib/data/sources";
import { getTranslator } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

const ID = /^[a-z0-9]{8,64}$/i;

async function load(id: string) {
  if (!ID.test(id)) return null;
  return prisma.publishedContent.findFirst({
    where: { id, isPublished: true },
    select: { id: true, contentType: true, slug: true, title: true, payload: true },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { t } = await getTranslator();
  const item = await load(id).catch(() => null);
  return {
    title: item ? t("sources.for.title", { title: item.title }) : t("sources.title"),
    // One item's list of sources: useful to readers, not a page for search results.
    robots: { index: false, follow: true },
  };
}

/**
 * One item's sources: each source it used, what for (text quoted, text adapted, facts,
 * locations), the pages read, the licence and any credit the licence asks for. A
 * Wikipedia text names its article and links its history (its authors), as CC BY-SA 4.0
 * requires. Each source's name opens its entry in the full list at /sources.
 */
export default async function ItemSourcesPage({ params }: Props) {
  const { id } = await params;
  const item = await load(id);
  if (!item) notFound();
  const { t, locale } = await getTranslator();
  const english = locale === "en" ? undefined : "en";
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  const uses = sourcesForItem(item.contentType, item.slug, payload);
  const itemPath = publicRouteFor(item.contentType, item.slug).slugPath;

  // Where each source sits in the full list (its letter and page), for the link to it.
  const all = await listAllSources();
  const position = new Map<string, string>();
  const byLetter = new Map<string, number>();
  for (const s of all) {
    const l = letterOf(s.title);
    const n = byLetter.get(l) ?? 0;
    byLetter.set(l, n + 1);
    const page = Math.floor(n / SOURCES_PER_PAGE) + 1;
    position.set(
      s.key,
      `/sources?letter=${encodeURIComponent(l)}${page > 1 ? `&page=${page}` : ""}#src-${s.key}`,
    );
  }

  return (
    <article className="vf-detail vf-sources">
      <header className="vf-detail-header">
        <h1 className="vf-detail-title text-ink">
          {t("sources.for.title", { title: item.title })}
        </h1>
        <p className="vf-lede">{t("sources.for.lede")}</p>
        <p>
          <Link href={itemPath}>{t("sources.for.back", { title: item.title })}</Link>
        </p>
      </header>

      <ul className="vf-source-list">
        {uses.map((use) => {
          const licenceUrl = LICENCE_URLS[use.source.licence];
          return (
            <li
              key={`${use.source.key}-${use.role}-${use.article?.url ?? ""}`}
              className="vf-source"
            >
              <h2 className="vf-subhead">
                <Link href={position.get(use.source.key) ?? "/sources"}>
                  <cite lang={use.source.titleLang ?? english}>{use.source.title}</cite>
                </Link>
              </h2>
              <p>{t(`sources.role.${use.role}`)}</p>
              {use.article ? (
                <p>
                  <a
                    href={use.article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    lang={english}
                  >
                    {t("sources.article", { title: use.article.title })}
                    <span className="sr-only"> {t("common.opensInNewTab")}</span>
                  </a>
                  {" · "}
                  <a href={use.article.historyUrl} target="_blank" rel="noopener noreferrer">
                    {t("sources.authors")}
                    <span className="sr-only"> {t("common.opensInNewTab")}</span>
                  </a>
                </p>
              ) : null}
              {use.pages.filter((p) => p !== use.article?.url).length > 0 ? (
                <>
                  <h3 className="vf-fineprint">{t("sources.pagesUsed")}</h3>
                  <ul>
                    {use.pages
                      .filter((p) => p !== use.article?.url)
                      .map((page) => (
                        <li key={page}>
                          <a
                            href={page}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="vf-break-anywhere"
                          >
                            {page.replace(/^https?:\/\/(www\.)?/, "")}
                            <span className="sr-only"> {t("common.opensInNewTab")}</span>
                          </a>
                        </li>
                      ))}
                  </ul>
                </>
              ) : null}
              <p className="vf-source-licence">
                {licenceUrl ? (
                  <a href={licenceUrl} rel="license noopener noreferrer" target="_blank">
                    {t("sources.licence", { licence: t(`sources.licence.${use.source.licence}`) })}
                    <span className="sr-only"> {t("common.opensInNewTab")}</span>
                  </a>
                ) : (
                  t("sources.licence", { licence: t(`sources.licence.${use.source.licence}`) })
                )}
              </p>
              {use.source.credit ? (
                <p className="vf-source-credit" lang="en">
                  {use.source.credit}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p>
        <Link href="/sources">{t("sources.allSources")}</Link>
      </p>
    </article>
  );
}
