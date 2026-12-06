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
