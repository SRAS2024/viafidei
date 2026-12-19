/**
 * r4 sac (Pixel F11): "SACRAMENT OF HEALING" stood in capitals over the Reconciliation and
 * Anointing pages while the other sacraments' groups were in sentence case. The cause is the app's
 * (and the website's) eyebrow rule, not the website's data: a label of 24 characters or fewer is
 * drawn in spaced capitals, a longer one keeps its case, and the healing group is the one short
 * label among its kin in nearly every language. A family of labels now has one kind
 * (familyEyebrowKind): a sacrament page's group is in sentence case wherever one of the four is
 * too long for capitals, and in capitals only where all four are short (Korean and Chinese, which
 * capitals do not change). Fails on 230c3158.
 */
import { eyebrowKind, familyEyebrowKind } from "@/components/Eyebrow";
import { SUPPORTED_LOCALES, translatorFor } from "@/i18n";
import { GROUP_LABELS, groupLabelKind } from "@/sacraments/received";

describe("a family of labels has one kind", () => {
  it("capitals only when every one is short enough for them", () => {
    expect(familyEyebrowKind(["Rosary", "Chaplet"])).toBe("capitals");
    expect(familyEyebrowKind(["Rosary", "Roman calendar for the United States"])).toBe("sentence");
    expect(familyEyebrowKind([])).toBe("capitals");
  });

  it("by the length rule alone the healing group was the one in capitals, in English", () => {
    const en = translatorFor("en");
    expect(GROUP_LABELS.map((key) => [en(key), eyebrowKind(en(key))])).toEqual([
      ["Sacrament of Christian Initiation", "sentence"],
      ["Sacrament of Healing", "capitals"],
      ["Sacrament at the Service of Communion", "sentence"],
      ["One of the seven sacraments of the Church", "sentence"],
    ]);
  });

  it("every sacrament page's group in one kind, in every language: sentence case but in Korean and Chinese", () => {
    const kinds = Object.fromEntries(
      SUPPORTED_LOCALES.map((locale) => [locale, groupLabelKind(translatorFor(locale))]),
    );
    expect(kinds).toEqual({
      de: "sentence",
      en: "sentence",
      es: "sentence",
      fr: "sentence",
      it: "sentence",
      ko: "capitals",
      la: "sentence",
      pl: "sentence",
      pt: "sentence",
      tl: "sentence",
      vi: "sentence",
      zh: "capitals",
    });
    // Before, in all but Korean, Chinese and Tagalog, one of them stood apart from the rest.
    const mixed = SUPPORTED_LOCALES.filter((locale) => {
      const t = translatorFor(locale);
      return new Set(GROUP_LABELS.map((key) => eyebrowKind(t(key)))).size > 1;
    });
    expect([...mixed].sort()).toEqual(["de", "en", "es", "fr", "it", "la", "pl", "pt", "vi"]);
  });
});
