/**
 * The sign-up form's age question and the apps' note on Part 3 (Giving), in every site
 * language. Every non-English dictionary starts as a copy of English, so a key someone forgot
 * would silently show English to a Polish reader, and a screen reader would then voice it
 * with the wrong language's sounds.
 */
import { describe, expect, it } from "vitest";

import { birthDateLabels } from "@/lib/auth/age-gate-labels";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { monthNames } from "@/lib/i18n/months";
import { createTranslator } from "@/lib/i18n/translator";

const EN = DICTIONARIES.en!;

/** Each key with the placeholders its code fills in. */
const KEYS: Record<string, string[]> = {
  "auth.birthDate.legend": [],
  "auth.birthDate.hint": [],
  "auth.birthDate.month": [],
  "auth.birthDate.chooseMonth": [],
  "auth.birthDate.year": [],
  "auth.birthDate.invalid": [],
  "auth.age.tooYoung": ["{min}"],
  "auth.age.parentNeeded": ["{adult}"],
  "auth.age.parentConsent": [],
  "auth.age.parentMissing": [],
  "agreement.websiteOnlyNote": [],
};

describe("the age question and the website-only note", () => {
  for (const [key, placeholders] of Object.entries(KEYS)) {
    it(`${key} is written out in all twelve languages, with its placeholders`, () => {
      for (const locale of SUPPORTED_LOCALES) {
        const text = DICTIONARIES[locale]?.[key];
        expect(text, `${locale} has ${key}`).toBeTruthy();
        for (const placeholder of placeholders) {
          expect(text, `${locale} ${key} keeps ${placeholder}`).toContain(placeholder);
        }
        if (locale !== "en") {
          expect(text, `${locale} ${key} is translated`).not.toBe(EN[key]);
        }
      }
    });
  }

  it("says the contract's English words under Part 3", () => {
    expect(EN["agreement.websiteOnlyNote"]).toBe("Applies only to gifts made on the website");
  });

  it("never hints at the limits before an answer is refused", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale]!;
      for (const key of [
        "auth.birthDate.legend",
        "auth.birthDate.hint",
        "auth.birthDate.month",
        "auth.birthDate.year",
      ]) {
        expect(dict[key], `${locale} ${key}`).not.toMatch(/1[38]/);
      }
    }
  });

  it("fills in 13 and 18 in every language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const labels = birthDateLabels(createTranslator(locale), locale);
      expect(labels.tooYoung, locale).toContain("13");
      expect(labels.tooYoung, locale).not.toContain("{");
      expect(labels.parentNeeded, locale).toContain("18");
      expect(labels.parentNeeded, locale).not.toContain("{");
    }
  });

  it("names the twelve months in each language, January first", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const months = monthNames(locale);
      expect(months, locale).toHaveLength(12);
      expect(new Set(months).size, `${locale} has twelve different names`).toBe(12);
    }
    expect(monthNames("en")[0]).toBe("January");
    expect(monthNames("en")[11]).toBe("December");
    expect(monthNames("es")[0]).toBe("enero");
    expect(monthNames("de")[2]).toBe("März");
    // The stand-alone name, not the "stycznia" of a date.
    expect(monthNames("pl")[0]).toBe("styczeń");
    expect(monthNames("tl")[0]).toBe("Enero");
    expect(monthNames("la")).toEqual([
      "Ianuarius",
      "Februarius",
      "Martius",
      "Aprilis",
      "Maius",
      "Iunius",
      "Iulius",
      "Augustus",
      "September",
      "October",
      "November",
      "December",
    ]);
    expect(monthNames("ko")[0]).toBe("1월");
    expect(monthNames("zh")[0]).toBe("一月");
  });
});
