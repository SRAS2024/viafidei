/**
 * Item summaries: the rows of every list and search answer (docs/api-v1.md §3.1).
 * Titles and card text in the reader's language where the translation cache has
 * them (the website's card depth), English otherwise, with `translated` saying so.
 */
import type { ChecklistContentType } from "@prisma/client";

import { wholeWordExcerpt } from "@/lib/content-shared/excerpt";
import type { Locale } from "@/lib/i18n/locales";
import { displayOverlay } from "@/lib/translation/display";
import { localizeItems } from "@/lib/translation/localize";

import { apiTypeOf, itemUrl, type ApiType } from "../types";

export interface ApiSummary {
  id: string;
  type: ApiType;
  slug: string;
  title: string;
  subtitle: string;
  excerpt?: string;
  meta?: string[];
  url: string;
  translated: boolean;
}

export interface SummarySource {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
  title: string;
  subtitle?: string | null;
  payload?: Record<string, unknown>;
}

/** Types whose website cards show the record's summary under the title. */
const CARD_SHOWS_SUMMARY: ReadonlySet<ChecklistContentType> = new Set([
  "GUIDE",
  "DEVOTION",
  "NOVENA",
  "SPIRITUAL_PRACTICE",
  "LITURGICAL",
  "CHURCH_DOCUMENT",
  "MARIAN_TITLE",
  "APPARITION",
]);

/**
 * Rows for a list. `meta` gives each row's card facts (a prayer's category, a pope's
 * reign) when the section supplies them, in the website's words.
 */
export async function presentSummaries(
  items: readonly SummarySource[],
  locale: Locale,
  metaOf?: (item: SummarySource) => Array<string | null | undefined>,
): Promise<ApiSummary[]> {
  const localized = await localizeItems(
    items.map((item) => ({ ...item, payload: item.payload ?? {} })),
    { locale, depth: "card" },
  );
  return items.map((item, i) => {
    const local = localized[i] ?? item;
    const overlay = displayOverlay(local);
    const title = overlay?.title ?? item.title;
    const subtitle = (overlay ? overlay.subtitle : item.subtitle) ?? "";
    const payload = (overlay?.payload ?? item.payload ?? {}) as Record<string, unknown>;
    const summary = CARD_SHOWS_SUMMARY.has(item.contentType) ? payload.summary : undefined;
    const excerpt =
      typeof summary === "string" && summary.trim()
        ? wholeWordExcerpt(summary.trim(), item.payload ?? null)
        : undefined;
    const meta = (metaOf?.(item) ?? []).filter((m): m is string => !!m && !!m.trim());
    return {
      id: item.id,
      type: apiTypeOf(item.contentType),
      slug: item.slug,
      title,
      subtitle,
      ...(excerpt ? { excerpt } : {}),
      ...(meta.length ? { meta } : {}),
      url: itemUrl(item.contentType, item.slug),
      translated:
        overlay?.translated === true ||
        overlay?.machineTranslated === true ||
        (!!overlay && title !== item.title),
    };
  });
}
