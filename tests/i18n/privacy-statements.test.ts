/**
 * What the interface says of a member's privacy is what the Agreement says and the product
 * does. Settings used to tell members, in twelve languages, that they could change "how
 * others see you on Via Fidei", though no member is ever shown to another (sections 10(b)
 * and 30), and an older privacy policy, "not a legal document", still lay among the words.
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";

const words = (locale: Locale) =>
  Object.entries(DICTIONARIES[locale] as Record<string, string | undefined>).flatMap(
    ([key, text]) => (typeof text === "string" ? [[key, text] as const] : []),
  );

/** "How others see you", as each language's Settings had it. */
const SEEN_BY_OTHERS: Record<Locale, RegExp> = {
  en: /others see you/i,
  es: /te ven los demás/i,
  fr: /les autres vous voient/i,
  it: /gli altri ti vedono/i,
  de: /andere Sie/i,
  pt: /os outros veem/i,
  pl: /widzą Cię inni/i,
  la: /alii te/i,
  tl: /nakikita ng iba/i,
  vi: /người khác thấy bạn/i,
  ko: /다른 사람에게 보이는/,
  zh: /他人在 Via Fidei 上看到/,
};

describe("what is said of a member's privacy", () => {
  it.each(SUPPORTED_LOCALES)("%s: no one is told that other members see them", (locale) => {
    const wrong = words(locale).filter(([, text]) => SEEN_BY_OTHERS[locale].test(text));
    expect(wrong).toEqual([]);
    const settings = DICTIONARIES[locale]["profile.settings.section.profile.body"]!;
    // The name is changed in the apps (section 39): the website has no field for it.
    expect(settings).toContain("Via");
    if (locale !== "en") {
      expect(settings).not.toBe(DICTIONARIES.en["profile.settings.section.profile.body"]);
    }
  });

  it("holds no second privacy policy beside the Agreement's", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const keys = words(locale).map(([key]) => key);
      expect(
        keys.filter((key) => /^(privacy|auth\.privacyNotice)\.|^footer\.privacy$/.test(key)),
        locale,
      ).toEqual([]);
    }
    expect(words("en").filter(([, text]) => /not a legal document/i.test(text))).toEqual([]);
  });
});
