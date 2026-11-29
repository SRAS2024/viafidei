/**
 * The Sources answers for the apps (docs/api-v1.md §4.12): the alphabetical list, and
 * one item's own sources. The same data as /sources and /sources/for/<id>, so the app's
 * Sources screen (bottom of Profile) and the website say the same thing. Licence words
 * come in the asked language; titles, edition details and credit lines as written.
 */
import { LICENCE_URLS, type Source } from "@/lib/content-shared/sources/catalogue";
import { sourcesForItem, type ItemSourceUse } from "@/lib/content-shared/sources/item-sources";
import { listAllSources, pageOfSources } from "@/lib/data/sources";
import { createTranslator } from "@/lib/i18n/translator";
import type { Locale } from "@/lib/i18n/locales";

export interface ApiSource {
  key: string;
  title: string;
  titleLang: string | null;
  author: string | null;
  edition: string | null;
  publisher: string | null;
  year: string | null;
  url: string;
  licence: { key: string; label: string; url: string | null };
  credit: string | null;
  note: string | null;
}

export function presentSource(source: Source, locale: Locale): ApiSource {
  const t = createTranslator(locale);
  return {
    key: source.key,
    title: source.title,
    titleLang: source.titleLang ?? null,
    author: source.author ?? null,
    edition: source.edition ?? null,
    publisher: source.publisher ?? null,
    year: source.year ?? null,
    url: source.url,
    licence: {
      key: source.licence,
      label: t(`sources.licence.${source.licence}`),
      url: LICENCE_URLS[source.licence] ?? null,
    },
    credit: source.credit ?? null,
    note: source.note ?? null,
  };
}

export async function sourcesPage(letter: string | null, page: number, locale: Locale) {
  const result = pageOfSources(await listAllSources(), letter, page);
  return { ...result, items: result.items.map((s) => presentSource(s, locale)) };
}

export function presentItemSources(
  item: { id: string; contentType: string; slug: string; payload: Record<string, unknown> },
  locale: Locale,
) {
  const t = createTranslator(locale);
  return {
    id: item.id,
    uses: sourcesForItem(item.contentType, item.slug, item.payload).map((use: ItemSourceUse) => ({
      role: use.role,
      roleLabel: t(`sources.role.${use.role}`),
      source: presentSource(use.source, locale),
      pages: use.pages,
      article: use.article ?? null,
    })),
  };
}
