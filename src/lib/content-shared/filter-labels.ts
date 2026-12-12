/**
 * The name on a list page's filter, in the reader's language.
 *
 * The filters themselves (SAINT_FILTERS, GUIDE_FILTERS and the rest) carry an English
 * `label`: it names them where they are defined, and it is what the English pages say.
 * A page, its title and the apps' API show the name from here. Most names have a key of
 * their own, "filter.<section>.<filter>" (src/lib/i18n/dictionaries/filters.ts); the few
 * below already had a word in every language.
 */

/** The sections whose filters are named here. Our Lady's are "ourLady.filter.<filter>". */
export const FILTERED_SECTIONS = [
  "saints",
  "rites",
  "guides",
  "liturgy",
  "spiritual-life",
  "church-documents",
  "parishes",
] as const;

export type FilteredSection = (typeof FILTERED_SECTIONS)[number];

const SHARED_WORDS: Readonly<Record<string, string>> = {
  "guides.confession": "label.guide.confession",
  "guides.liturgy": "label.guide.massAndLiturgy",
  "guides.sacraments": "label.guide.sacraments",
  "guides.seasons": "label.guide.seasons",
  "liturgy.seasons": "label.guide.seasons",
  "spiritual-life.pilgrimage": "label.guide.pilgrimage",
  "parishes.parish": "nav.parishes",
};

/** The dictionary key of a filter's name. */
export function filterLabelKey(section: FilteredSection, key: string): string {
  // "All" of whatever the section lists: the one word that fits every noun's gender.
  if (key === "all") return "ourLady.filter.all";
  const id = `${section}.${key}`;
  return SHARED_WORDS[id] ?? `filter.${id}`;
}

export function filterLabel(
  t: (key: string) => string,
  section: FilteredSection,
  key: string,
): string {
  return t(filterLabelKey(section, key));
}
