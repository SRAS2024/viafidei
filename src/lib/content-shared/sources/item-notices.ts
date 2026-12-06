/**
 * The licence and copyright notices an item's own page must carry (1.3, X1). Items no
 * longer link to their own sources page, so a notice that a licence or a permission asks to
 * stand where the words are shown is printed as a quiet credit line at the foot of the page,
 * and the app API gives the same lines as `notices` (docs/api-v1.md §3.2). Pure: no I/O.
 *
 * - Text reworded from a Wikipedia article: an adaptation under CC BY-SA 4.0, so the line
 *   names the article (linked; its history credits its authors), says it was adapted, and
 *   names the licence.
 * - A source that asks for a credit where its words are used: ICEL's notice for the 2010
 *   Roman Missal on the Creeds and the Confiteor, on their own pages and on every page that
 *   shows one of them in full, and any other credit the catalogue holds for a source the
 *   item draws on.
 *
 * Left to the page itself: Wikipedia text quoted word for word (WikipediaAttribution, and
 * the API's `credit`), a public-domain text on the pages that keep their source lines, and
 * OpenStreetMap on a parish whose card shows its map credit. The full record of every
 * source stays at /sources/for/<id> and in the site-wide /sources.
 */
import { parishFromOpenStreetMap } from "@/lib/content-shared/parish-confirmed";
import {
  WIKIPEDIA_LICENSE,
  wikipediaEditionName,
} from "@/lib/content-shared/wikipedia-attribution";
import type { Translator } from "@/lib/i18n/translator";

import { sourceByKey } from "./catalogue";
import { ROMAN_MISSAL_TEXTS, sourcesForItem } from "./item-sources";

export type ItemNotice =
  | {
      kind: "adapted";
      /** "Wikipedia", or "Italian Wikipedia" for another edition (English, as credited). */
      work: string;
      /** The article's title, and the language it is written in. */
      title: string;
      titleLang: string;
      /** The article (its history names its authors). */
      url: string;
      licence: { name: string; url: string };
    }
  | {
      kind: "credit";
      /** The catalogue key of the source that asks for it. */
      source: string;
      /** The credit exactly as its source asks for it, in English. */
      text: string;
      /** A link the credit itself asks for (OpenStreetMap's copyright page), else null. */
      url: string | null;
    };

/** One notice as the app API gives it (docs/api-v1.md §3.2). */
export interface NoticeLine {
  text: string;
  url: string | null;
  /**
   * The licence an adaptation names, linked beside the article as the page links it (CC
   * BY-SA 4.0 asks for the licence's address with the credit); null for a credit.
   */
  licenseUrl: string | null;
  /** The language `text` is written in. */
  lang: string;
}

const ROMAN_MISSAL = "roman-missal-icel-2010";

/** "it" for it.wikipedia.org, "en" when the address says no edition. */
function articleLanguage(url: string): string {
  try {
    const sub = new URL(url).hostname.split(".")[0]!;
    return /^[a-z]{2,3}$/.test(sub) && sub !== "www" ? sub : "en";
  } catch {
    return "en";
  }
}

/**
 * The notices an item's page carries, in the order they are shown: adaptations first, then
 * credits, each once. `prayersInFull` names the other prayers whose words the page shows in
 * full (listed, or opened in place from a name in the text).
 */
export function itemNotices(
  item: { contentType: string; slug: string; payload: Record<string, unknown> },
  prayersInFull: Iterable<string> = [],
): ItemNotice[] {
  const adapted: ItemNotice[] = [];
  const credits: ItemNotice[] = [];
  const credited = new Set<string>();
  const credit = (key: string) => {
    const source = sourceByKey(key);
    if (!source?.credit || credited.has(key)) return;
    credited.add(key);
    credits.push({
      kind: "credit",
      source: key,
      text: source.credit,
      url: source.licence === "odbl" ? source.url : null,
    });
  };

  for (const use of sourcesForItem(item.contentType, item.slug, item.payload)) {
    if (use.role === "adapted" && use.article && use.source.licence === "cc-by-sa-4") {
      const lang = articleLanguage(use.article.url);
      adapted.push({
        kind: "adapted",
        work: wikipediaEditionName(lang),
        title: use.article.title,
        titleLang: lang,
        url: use.article.url,
        licence: { name: WIKIPEDIA_LICENSE.name, url: WIKIPEDIA_LICENSE.url },
      });
      continue;
    }
    if (!use.source.credit) continue;
    // A parish from OpenStreetMap shows the map credit in its own card.
    if (
      use.source.key === "openstreetmap" &&
      item.contentType === "PARISH" &&
      parishFromOpenStreetMap(item.payload)
    ) {
      continue;
    }
    credit(use.source.key);
  }
  for (const slug of prayersInFull) {
    if (ROMAN_MISSAL_TEXTS.has(slug)) credit(ROMAN_MISSAL);
  }
  return [...adapted, ...credits];
}

/**
 * A notice as one line of text: an adaptation in the reader's language ("Adaptado de
 * Wikipedia (Pope Urban III), CC BY-SA 4.0"), a credit as its source words it.
 */
export function noticeLine(notice: ItemNotice, t: Translator): NoticeLine {
  if (notice.kind === "adapted") {
    return {
      text: `${t("sources.notice.adapted", { source: `${notice.work} (${notice.title})` })}, ${notice.licence.name}`,
      url: notice.url,
      licenseUrl: notice.licence.url,
      lang: t.locale ?? "en",
    };
  }
  return { text: notice.text, url: notice.url, licenseUrl: null, lang: "en" };
}
