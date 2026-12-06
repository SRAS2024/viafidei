/**
 * Search (1.2): where a search looks and how it opens. Pure and tested; the screen is
 * app/(tabs)/(explore,parish,content,profile)/search.tsx.
 */
import type { SectionKey } from "@/api/types";
import type { MessageKey } from "@/i18n";
import { SECTION_KEYS } from "@/screens/sections";

/** The kinds a search may be kept to ("prayer,guide"), as the API takes them. */
export const TYPES = /^[a-z-]+(,[a-z-]+)*$/;

/** The website's own label for searching a section (ListSearch), where it has one. */
export const LIST_SEARCH: Partial<Record<SectionKey, MessageKey>> = {
  prayers: "site:listSearch.prayers",
  litanies: "site:listSearch.litanies",
  saints: "site:listSearch.saints",
  "our-lady": "site:listSearch.ourLady",
  doctors: "site:listSearch.doctors",
  popes: "site:listSearch.popes",
  parishes: "site:listSearch.parishes",
  "spiritual-life": "site:listSearch.spiritualLife",
  guides: "site:listSearch.guides",
  liturgy: "site:listSearch.liturgy",
  rites: "site:listSearch.rites",
  "church-documents": "site:listSearch.churchDocuments",
  devotions: "site:listSearch.devotions",
  novenas: "site:listSearch.novenas",
};

/** Pure and tested: the section a search is kept to, from its address (anything else: none). */
export function searchScope(section: unknown): SectionKey | null {
  return typeof section === "string" && SECTION_KEYS.has(section as SectionKey)
    ? (section as SectionKey)
    : null;
}

/** Pure and tested: where a search looks: everywhere, or the one section's own list. */
export function searchPath(scope: SectionKey | null): string {
  if (scope === "parishes") return "/parishes";
  if (scope === "history") return "/history/events";
  return scope ? `/sections/${scope}/items` : "/search";
}

/** A filter's key as the API takes it ("marian", "basilica", a history theme). */
const FILTER = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** Pure and tested: a filter carried in a search's address (anything malformed: none). */
export function searchFilter(filter: unknown): string | null {
  return typeof filter === "string" && FILTER.test(filter) ? filter : null;
}

/**
 * Pure and tested: the Explore header's search opens Search kept to that section, with the
 * list's filter riding along (the website's ListSearch keeps the active filter as a hidden
 * field). Without words it opens with the keyboard up; with words (typed in the header's
 * field) it carries them and shows their results, keyboard down.
 */
export function sectionSearchHref(
  section: SectionKey | undefined,
  filter?: string | null,
  q?: string | null,
): string {
  const words = q?.trim();
  const tail = words ? `q=${encodeURIComponent(words)}` : "focus=1";
  if (!section) return `/search?${tail}`;
  const kept = searchFilter(filter);
  return `/search?section=${section}${kept ? `&filter=${kept}` : ""}&${tail}`;
}

/**
 * Pure and tested: what a search asks: everywhere, the words and the kinds; in a section, the
 * words and the section's filter (a theme on Church History), as its list page asks.
 */
export function searchQuery(
  scope: SectionKey | null,
  opts: { q: string; types?: string; filter?: string | null; pageSize: number },
): Record<string, string | number | undefined> {
  const { q, types, filter, pageSize } = opts;
  if (!scope) return { q, types, pageSize };
  if (scope === "history") return { q, theme: filter ?? undefined, pageSize };
  return { q, filter: filter ?? undefined, pageSize };
}

/** Pure and tested: two things said as one announcement, each its own sentence. */
export function spokenTogether(first: string, second: string | null): string {
  if (!second) return first;
  if (/[。！？]$/u.test(first)) return `${first}${second}`;
  return /[.!?…]$/u.test(first) ? `${first} ${second}` : `${first}. ${second}`;
}

/**
 * Pure and tested: the keyboard comes up when the search was opened to type (the Explore
 * header's search bar sends focus=1, as does a plain "/search"); a link that already carries
 * its words ("/search?q=rosary") shows its results instead.
 */
export function searchFocus(focus: unknown, q: unknown): boolean {
  if (focus === "1") return true;
  if (focus === "0") return false;
  return !(typeof q === "string" && q.trim());
}
