/**
 * The prayer library's fourteen categories and the history timeline's themes, in every
 * site language.
 *
 * The website labelled both in English in code (PRAYER_CATEGORIES, FILTER_LABELS), and
 * the apps ask the dictionaries for `prayers.category.<value>` and `history.theme.<key>`
 * for their filter chips. These pin that every category and theme is a dictionary word in
 * all twelve languages, written out in each language's own file rather than inherited
 * from English, with the English word for word as the code has it; that the four
 * `prayers.category.*` words no category asks for today are written in every language too;
 * and that the labels come out in the reader's language, with the English as the fallback.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  FILTER_KEYS,
  FILTER_LABELS,
  buildHistoryView,
  historyStatusSpeech,
  historyThemeLabel,
  parseHistoryParams,
} from "@/app/history/historyView";
import { buildTimeline } from "@/lib/content-shared/church-history/timeline";
import {
  PRAYER_CATEGORIES,
  canonicalPrayerCategory,
  prayerCategoryKey,
  prayerCategoryLabel,
  prayerCategoryLabelIn,
  prayerCategoryLabels,
  prayerCategorySearchWords,
} from "@/lib/content-shared/prayer-categories";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const EN = DICTIONARIES.en;
const OTHERS = SUPPORTED_LOCALES.filter((l) => l !== "en");
const ownFile = (locale: string) =>
  readFileSync(join(process.cwd(), `src/lib/i18n/dictionaries/${locale}.ts`), "utf8");

/** Words that are the same as English in that language, on purpose. */
const SAME_ON_PURPOSE: Record<string, string[]> = {
  es: ["prayers.category.novena", "prayers.category.general", "prayers.category.sacramental"],
  it: ["prayers.category.novena"],
  pt: ["prayers.category.novena", "prayers.category.sacramental"],
};

const CATEGORY_KEYS = PRAYER_CATEGORIES.map((c) => `prayers.category.${c.value}`);

/** Categories no prayer is in today: their words must not turn up in English if one is. */
const SPARE_KEYS = ["christ", "sacramental", "seasonal", "daily"].map(
  (value) => `prayers.category.${value}`,
);
const THEME_KEYS = FILTER_KEYS.map((k) => `history.theme.${k}`);

describe("prayer category dictionary words", () => {
  it("has a key for each of the fourteen categories, the English word for word", () => {
    expect(PRAYER_CATEGORIES).toHaveLength(14);
    for (const c of PRAYER_CATEGORIES) {
      expect(EN[`prayers.category.${c.value}`], c.value).toBe(c.label);
      expect(prayerCategoryKey(c.value)).toBe(`prayers.category.${c.value}`);
    }
  });

  it("keeps the six older keys as they were", () => {
    expect(EN["prayers.category.marian"]).toBe("Marian");
    expect(EN["prayers.category.christ"]).toBe("Christ-centered");
    expect(EN["prayers.category.angelic"]).toBe("Angelic");
    expect(EN["prayers.category.sacramental"]).toBe("Sacramental");
    expect(EN["prayers.category.seasonal"]).toBe("Seasonal");
    expect(EN["prayers.category.daily"]).toBe("Daily");
  });

  it("writes every category, and the chips' group and first chip, in each language's own file", () => {
    for (const locale of OTHERS) {
      const source = ownFile(locale);
      for (const key of [
        ...CATEGORY_KEYS,
        ...SPARE_KEYS,
        "prayers.filter.label",
        "prayers.filter.all",
      ]) {
        expect(source, `${locale} ${key}`).toContain(`"${key}":`);
        const value = DICTIONARIES[locale][key];
        expect(value, `${locale} ${key}`).toBeTruthy();
        if (!(SAME_ON_PURPOSE[locale] ?? []).includes(key)) {
          expect(value, `${locale} ${key}`).not.toBe(EN[key]);
        }
      }
    }
  });

  it("names a category in the reader's language, aliases included", () => {
    const es = createTranslator("es");
    expect(prayerCategoryLabelIn(es, "marian")).toBe(DICTIONARIES.es["prayers.category.marian"]);
    expect(prayerCategoryLabelIn(es, "marian")).not.toBe("Marian");
    // A descriptive stored value is named as the category it stands for.
    expect(prayerCategoryLabelIn(es, "theological-virtue")).toBe(
      DICTIONARIES.es["prayers.category.act"],
    );
    expect(prayerCategoryLabelIn(createTranslator("ko"), "eucharistic")).toBe(
      DICTIONARIES.ko["prayers.category.eucharistic"],
    );
    expect(canonicalPrayerCategory("not-a-category")).toBe("general");
    expect(prayerCategoryLabelIn(es, "not-a-category")).toBe(
      DICTIONARIES.es["prayers.category.general"],
    );
  });

  it("falls back to the English label without a translator or a word", () => {
    expect(prayerCategoryLabelIn(undefined, "saintly")).toBe("Saint-related");
    // A translator that knows no word for it answers the key itself.
    const none = Object.assign((key: string) => key, { locale: "es" as const });
    expect(prayerCategoryLabelIn(none, "act")).toBe("Acts");
    expect(prayerCategoryLabelIn(createTranslator("en"), "act")).toBe(prayerCategoryLabel("act"));
  });

  it("lets a search read the reader's word and the English", () => {
    expect(prayerCategorySearchWords(createTranslator("es"), "marian")).toEqual([
      DICTIONARIES.es["prayers.category.marian"],
      "Marian",
    ]);
    expect(prayerCategorySearchWords(createTranslator("en"), "marian")).toEqual(["Marian"]);
  });

  it("hands a client component every category's label, by value", () => {
    const labels = prayerCategoryLabels(createTranslator("de"));
    expect(Object.keys(labels)).toEqual(PRAYER_CATEGORIES.map((c) => c.value));
    expect(labels.marian).toBe(DICTIONARIES.de["prayers.category.marian"]);
    expect(labels.chaplet).toBe(DICTIONARIES.de["prayers.category.chaplet"]);
  });
});

describe("history theme dictionary words", () => {
  it("has a key for every theme, the English word for word", () => {
    for (const key of FILTER_KEYS) {
      expect(EN[`history.theme.${key}`], key).toBe(FILTER_LABELS[key]);
    }
  });

  it("writes every theme in each language's own file, in its own words", () => {
    for (const locale of OTHERS) {
      const source = ownFile(locale);
      for (const key of THEME_KEYS) {
        expect(source, `${locale} ${key}`).toContain(`"${key}":`);
        expect(DICTIONARIES[locale][key], `${locale} ${key}`).not.toBe(EN[key]);
      }
    }
  });

  it("names a theme in the reader's language, else in English", () => {
    expect(historyThemeLabel("councils", createTranslator("es"))).toBe(
      DICTIONARIES.es["history.theme.councils"],
    );
    expect(historyThemeLabel("councils")).toBe("Councils");
    expect(historyThemeLabel("marian", (key) => key)).toBe("Our Lady");
  });

  it("says the theme in the reader's language when the view is announced", () => {
    const timeline = buildTimeline([], { currentYear: 2026 });
    const view = buildHistoryView(timeline, { ...parseHistoryParams({}), theme: "councils" });
    const t = createTranslator("es");
    const spoken = historyStatusSpeech(view, t, "es");
    expect(spoken.startsWith(`${DICTIONARIES.es["history.theme.councils"]}: `)).toBe(true);
    expect(spoken).not.toContain("Councils");
  });
});
