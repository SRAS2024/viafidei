import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { GIVE_DICTIONARIES } from "@/lib/i18n/dictionaries/give";
import type { Locale } from "@/lib/i18n/locales";
import { typeset } from "@/lib/i18n/typography";

// The Give page in all 12 languages: every key, translated, each {placeholder} kept, and
// the owner's message word for word in English.

const ENGLISH = GIVE_DICTIONARIES.en;
const KEYS = Object.keys(ENGLISH);
const SAME_AS_ENGLISH = new Set(["es give.total", "pt give.total", "fr give.wallets.label"]);

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
}

describe("Give page words", () => {
  it("has every key in all 12 languages, and the site's dictionaries carry them", () => {
    expect(Object.keys(GIVE_DICTIONARIES)).toHaveLength(12);
    for (const [locale, dict] of Object.entries(GIVE_DICTIONARIES)) {
      expect(Object.keys(dict).sort(), locale).toEqual([...KEYS].sort());
      for (const key of KEYS) {
        expect(dict[key]?.trim(), `${locale} ${key}`).toBeTruthy();
        expect(placeholders(dict[key]!), `${locale} ${key}`).toEqual(placeholders(ENGLISH[key]!));
        expect((DICTIONARIES as Record<string, Record<string, string>>)[locale]![key]).toBe(
          typeset(locale as Locale, dict[key]!),
        );
      }
    }
  });

  it("names the accepted cards once, as the row's one name, in every language", () => {
    for (const [locale, dict] of Object.entries(GIVE_DICTIONARIES)) {
      const name = dict["give.card.brands"]!;
      for (const brand of [
        "Visa",
        "Mastercard",
        "American Express",
        "Discover",
        "Diners Club",
        "JCB",
        "UnionPay",
      ]) {
        expect(name, `${locale} ${brand}`).toContain(brand);
      }
    }
    expect(ENGLISH["give.card.brands"]).toBe(
      "Accepted cards: Visa, Mastercard, American Express, Discover, Diners Club, JCB and UnionPay",
    );
  });

  it("translates every phrase that is not a name", () => {
    for (const [locale, dict] of Object.entries(GIVE_DICTIONARIES)) {
      if (locale === "en") continue;
      for (const key of KEYS) {
        if (key === "give.wallets.label" || SAME_AS_ENGLISH.has(`${locale} ${key}`)) continue;
        expect(dict[key], `${locale} ${key}`).not.toBe(ENGLISH[key]);
      }
    }
  });

  it("keeps the owner's message exactly, names no company, and says 'not available' nowhere", () => {
    expect(ENGLISH["give.message"]).toBe(
      "We thank you for considering supporting our mission. Via Fidei is a free resource for people and thus only funded by donations.",
    );
    // The owner (2026-12-04): no Averentium LLC on the Give screens; the not-tax-deductible
    // note sits in small print after a gift and on Stripe's receipt.
    expect(ENGLISH["give.notDeductible"]).toBe("Gifts are not tax-deductible.");
    expect(ENGLISH["give.error.unavailable"]).toBe(
      "Something went wrong. Please reload the page and try again.",
    );
    for (const [locale, dict] of Object.entries(GIVE_DICTIONARIES)) {
      expect(dict["give.recipient"], locale).toBeUndefined();
      expect(dict["give.notDeductible"], locale).toBeTruthy();
      for (const [key, value] of Object.entries(dict)) {
        expect(value, `${locale} ${key}`).not.toContain("Averentium");
      }
    }
  });

  it("has no 'processed securely by Stripe' line in any language (the owner, 2026-12-05)", () => {
    for (const [locale, dict] of Object.entries(GIVE_DICTIONARIES)) {
      expect(dict["give.secure"], locale).toBeUndefined();
      expect(
        (DICTIONARIES as Record<string, Record<string, string>>)[locale]!["give.secure"],
        locale,
      ).toBeUndefined();
    }
    for (const [key, value] of Object.entries(ENGLISH)) {
      expect(value, key).not.toMatch(/processed securely|never sees your card/i);
    }
  });

  it("carries the owner's fee notice, its Remove button and a fee line that names no amount", () => {
    expect(ENGLISH["give.fee.notice"]).toBe(
      "Card processing fees are automatically added to your gift so Via Fidei receives the full amount.",
    );
    expect(ENGLISH["give.fee.remove"]).toBe("Remove");
    for (const [locale, dict] of Object.entries(GIVE_DICTIONARIES)) {
      expect(dict["give.fee.notice"], locale).toContain("Via Fidei");
      expect(placeholders(dict["give.fee.labelPending"]!), locale).toEqual([]);
      expect(dict["give.fee.remove"]!.length, locale).toBeLessThanOrEqual(12);
    }
  });
});
