/**
 * The names on the list pages' filters are in the reader's language: every filter of every
 * section has a word in each dictionary, the English one is the filter's own `label`, and
 * nothing in the dictionary names a filter that is no longer there.
 */
import { describe, expect, it } from "vitest";

import { DOCUMENT_CATEGORIES } from "@/lib/content-shared/church-documents";
import {
  FILTERED_SECTIONS,
  filterLabel,
  filterLabelKey,
  type FilteredSection,
} from "@/lib/content-shared/filter-labels";
import { GUIDE_FILTERS } from "@/lib/content-shared/guide-categories";
import { LITURGICAL_FILTERS } from "@/lib/content-shared/liturgical-categories";
import { OUR_LADY_FILTERS } from "@/lib/content-shared/our-lady";
import { PARISH_FILTERS } from "@/lib/content-shared/parish";
import { RITE_FILTERS } from "@/lib/content-shared/rite-categories";
import { SAINT_FILTERS } from "@/lib/content-shared/saint-categories";
import { SPIRITUAL_FILTERS } from "@/lib/content-shared/spiritual-categories";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { FILTER_STRINGS } from "@/lib/i18n/dictionaries/filters";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const SECTIONS: Record<FilteredSection, ReadonlyArray<{ key: string; label: string }>> = {
  saints: SAINT_FILTERS,
  rites: RITE_FILTERS,
  guides: GUIDE_FILTERS,
  liturgy: LITURGICAL_FILTERS,
  "spiritual-life": SPIRITUAL_FILTERS,
  "church-documents": DOCUMENT_CATEGORIES,
  parishes: PARISH_FILTERS,
};

describe("a filter's name", () => {
  it.each(FILTERED_SECTIONS.map((s) => [s] as const))(
    "%s: written in every language",
    (section) => {
      for (const { key } of SECTIONS[section]) {
        const dictKey = filterLabelKey(section, key);
        for (const locale of SUPPORTED_LOCALES) {
          const word = (DICTIONARIES[locale] as Record<string, string>)[dictKey];
          expect(word, `${locale} ${dictKey}`).toBeTruthy();
          expect(filterLabel(createTranslator(locale), section, key)).toBe(word);
        }
      }
    },
  );

  it.each(FILTERED_SECTIONS.map((s) => [s] as const))(
    "%s: in English, the filter's own label",
    (section) => {
      const t = createTranslator("en");
      for (const { key, label } of SECTIONS[section])
        expect(filterLabel(t, section, key)).toBe(label);
    },
  );

  it("Our Lady's filters have theirs under ourLady.filter", () => {
    const t = createTranslator("en");
    for (const { key, label } of OUR_LADY_FILTERS) expect(t(`ourLady.filter.${key}`)).toBe(label);
  });

  it("names no filter that is not there", () => {
    const used = new Set(
      FILTERED_SECTIONS.flatMap((s) => SECTIONS[s].map((f) => filterLabelKey(s, f.key))),
    );
    for (const key of Object.keys(FILTER_STRINGS.en)) expect(used, key).toContain(key);
  });

  it("says each filter of a section differently, so two are never confused", () => {
    for (const section of FILTERED_SECTIONS)
      for (const locale of SUPPORTED_LOCALES) {
        const t = createTranslator(locale);
        const names = SECTIONS[section].map((f) => filterLabel(t, section, f.key));
        expect(new Set(names).size, `${locale} ${section}: ${names.join(" | ")}`).toBe(
          names.length,
        );
      }
  });
});
