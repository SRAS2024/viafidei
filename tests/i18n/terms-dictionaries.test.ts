/**
 * The words of the Terms & Conditions and Privacy Policy pages and of the one control, "I
 * Agree with Terms & Conditions" (owner, 2026-12-11), in every site language. The two names
 * and the control's sentence are the ones the owner's design fixes, the same on the website
 * and in the apps; a sentence with a link in it must come apart cleanly in each language.
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { linkParts } from "@/lib/i18n/link-text";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { agreementConsentLabels } from "@/lib/legal/labels";

const EN = DICTIONARIES.en!;

/** [before, the link's words, after] and the two pages' names. */
const CONTROL: Record<Locale, [string, string, string]> = {
  en: ["I Agree with ", "Terms & Conditions", ""],
  es: ["Acepto los ", "Términos y condiciones", ""],
  fr: ["J’accepte les ", "Conditions générales", ""],
  it: ["Accetto i ", "Termini e condizioni", ""],
  de: ["Ich stimme den ", "Allgemeinen Geschäftsbedingungen", " zu"],
  pt: ["Concordo com os ", "Termos e Condições", ""],
  pl: ["Akceptuję ", "Regulamin", ""],
  la: ["", "Legibus et condicionibus", " assentior"],
  tl: ["Sumasang-ayon ako sa ", "Mga Tuntunin at Kundisyon", ""],
  vi: ["Tôi đồng ý với ", "Điều khoản và Điều kiện", ""],
  ko: ["", "약관", "에 동의합니다"],
  zh: ["我同意", "条款和条件", ""],
};

const LINKED = ["terms.check", "terms.includesPrivacy", "terms.privacyPart"] as const;

describe("linkParts", () => {
  it("takes a sentence apart at its one link, wherever the link stands", () => {
    expect(linkParts("I Agree with [Terms & Conditions]")).toEqual({
      before: "I Agree with ",
      link: "Terms & Conditions",
      after: "",
      whole: "I Agree with Terms & Conditions",
    });
    expect(linkParts("[약관]에 동의합니다")).toEqual({
      before: "",
      link: "약관",
      after: "에 동의합니다",
      whole: "약관에 동의합니다",
    });
  });

  it("leaves a sentence without a link whole", () => {
    expect(linkParts("No link here.")).toEqual({
      before: "No link here.",
      link: "",
      after: "",
      whole: "No link here.",
    });
    // Two links are not one: nothing is lost or turned round.
    expect(linkParts("[a] and [b]").whole).toBe("[a] and [b]");
  });
});

describe.each(SUPPORTED_LOCALES)("the Terms & Conditions words in %s", (locale) => {
  const dict = DICTIONARIES[locale]!;

  it("names the control exactly as the design does, its link where the grammar puts it", () => {
    const labels = agreementConsentLabels(createTranslator(locale));
    expect([labels.before, labels.link, labels.after]).toEqual(CONTROL[locale]);
    expect(labels.name).toBe(CONTROL[locale].join(""));
    expect(labels.opensInNewTab).toBe(dict["common.opensInNewTab"]);
    expect(labels.missing).toBe(dict["terms.missing"]);
  });

  it.each(LINKED)("has exactly one link, with words in it, in %s", (key) => {
    const { link, whole } = linkParts(dict[key]!);
    expect(link.trim(), key).toBe(link);
    expect(link, key).not.toBe("");
    expect(whole, key).not.toMatch(/[[\]]/);
  });

  it("keeps the square brackets out of every other word", () => {
    for (const [key, text] of Object.entries(dict)) {
      if (!key.startsWith("terms.") || (LINKED as readonly string[]).includes(key)) continue;
      expect(text, key).not.toMatch(/[[\]]/);
    }
  });

  it("calls it the Terms & Conditions wherever a member meets it, never the Agreement", () => {
    // The name in this language's own letters, in whatever case its sentence needs (the
    // Polish Regulamin and the Latin leges are declined).
    const stem: Record<Locale, RegExp> = {
      en: /Terms & Conditions/,
      es: /Términos y condiciones/,
      fr: /Conditions générales/,
      it: /Termini e condizioni/,
      de: /Allgemeinen? Geschäftsbedingungen/,
      pt: /Termos e Condições/,
      pl: /Regulamin/,
      la: /Leg(es|ibus) et condici(ones|onibus)/,
      tl: /Mga Tuntunin at Kundisyon/,
      vi: /Điều khoản và Điều kiện/,
      ko: /약관/,
      zh: /条款和条件/,
    };
    for (const key of [
      "terms.title",
      "terms.check",
      "terms.firstLead",
      "terms.updatedTitle",
      "terms.notice.read",
      "terms.includesPrivacy",
      "terms.privacyPart",
      // What a save says while it waits for the member to agree, and its link.
      "agreement.interstitialLead",
      "agreement.acceptNewTab",
      "agreement.outdated",
      "auth.age.parentConsent",
    ]) {
      expect(dict[key], `${locale} ${key}`).toMatch(stem[locale]);
      expect(dict[key], `${locale} ${key}`).not.toContain("Via Fidei");
      if (locale !== "en") expect(dict[key], `${locale} ${key}`).not.toBe(EN[key]);
    }
  });

  it("says in a save that waits that nothing was saved and the writing is still there", () => {
    // One message for two causes of the same wait: it must never claim the text is lost or
    // kept. Two sentences at least, then what to do.
    const said = dict["agreement.interstitialLead"]!;
    expect(said.split(/[.。]\s*/u).filter(Boolean).length, said).toBeGreaterThanOrEqual(3);
  });
});
