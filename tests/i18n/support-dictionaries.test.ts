import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORT_DICTIONARIES } from "@/lib/i18n/dictionaries/support";
import type { Locale } from "@/lib/i18n/locales";
import { typeset } from "@/lib/i18n/typography";

/**
 * The Support page, the download page and the footer's links in all 12 languages: every
 * key in every language, translated (not English left in place), with each {placeholder}
 * kept, so VoiceOver reads each person's own language.
 */
const ENGLISH = SUPPORT_DICTIONARIES.en;
const KEYS = Object.keys(ENGLISH);

// Words that are the same in that language as in English.
const SAME_AS_ENGLISH = new Set([
  "fr support.message",
  "fr footer.link.sources",
  "it footer.link.privacy",
  "tl footer.link.privacy",
]);

describe("support, download and footer words", () => {
  it("has every key in all 12 languages, and the site's dictionaries carry them", () => {
    expect(Object.keys(SUPPORT_DICTIONARIES)).toHaveLength(12);
    for (const [locale, dict] of Object.entries(SUPPORT_DICTIONARIES)) {
      expect(Object.keys(dict).sort(), locale).toEqual([...KEYS].sort());
      for (const key of KEYS) {
        expect(dict[key]?.trim(), `${locale} ${key}`).toBeTruthy();
        expect((DICTIONARIES as Record<string, Record<string, string>>)[locale]![key]).toBe(
          typeset(locale as Locale, dict[key]!),
        );
      }
    }
  });

  it("translates every word that differs from English", () => {
    for (const [locale, dict] of Object.entries(SUPPORT_DICTIONARIES)) {
      if (locale === "en") continue;
      for (const key of KEYS) {
        if (key === "support.privacy.after" || SAME_AS_ENGLISH.has(`${locale} ${key}`)) continue;
        expect(dict[key], `${locale} ${key}`).not.toBe(ENGLISH[key]);
      }
    }
  });

  it("keeps each placeholder", () => {
    for (const [locale, dict] of Object.entries(SUPPORT_DICTIONARIES)) {
      expect(dict["support.sent.number"], locale).toContain("{number}");
      expect(dict["support.error.retry"], locale).toContain("{button}");
    }
  });

  it("names the store that has the app, and the devices whose app is still to come", () => {
    for (const [locale, dict] of Object.entries(SUPPORT_DICTIONARIES)) {
      const play = dict["download.googlePlayOnly"]!;
      const apple = dict["download.appStoreOnly"]!;
      for (const name of ["Google Play", "Android", "iPhone", "iPad"]) {
        expect(play, `${locale} Google Play only`).toContain(name);
      }
      expect(play, `${locale} Google Play only`).not.toContain("App Store");
      // What can be had comes before what is to come.
      expect(play.indexOf("Android"), locale).toBeLessThan(play.indexOf("iPhone"));
      for (const name of ["App Store", "iPhone", "iPad", "Android"]) {
        expect(apple, `${locale} App Store only`).toContain(name);
      }
      expect(apple, `${locale} App Store only`).not.toContain("Google Play");
      expect(apple.indexOf("iPhone"), locale).toBeLessThan(apple.indexOf("Android"));
    }
  });

  it("says 'Download Via Fidei' in English, exactly", () => {
    expect(ENGLISH["download.title"]).toBe("Download Via Fidei");
    for (const dict of Object.values(SUPPORT_DICTIONARIES))
      expect(dict["download.title"]).toContain("Via Fidei");
  });
});
