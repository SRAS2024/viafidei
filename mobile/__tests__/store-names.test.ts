/**
 * 1.2 (N1): the app is "Via Fidei - The Way of Faith", with the tagline in each language. The
 * Profile's About line and the store listings (store/listings.json, made by
 * store/tools/check_listings.py from store/listings/*.md) say the same name in every language.
 */
import fs from "node:fs";
import path from "node:path";

import { translate } from "@/i18n";
import { SUPPORTED_LOCALES as LOCALES } from "@/i18n/locales";

type Listings = {
  languages: Record<string, { appStore?: { name: string }; googlePlay: { title: string } }>;
};
const listings = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "store", "listings.json"), "utf8"),
) as Listings;

it("Profile names the app as the stores do in each language (Latin: Via Fidei alone)", () => {
  for (const lang of LOCALES) {
    const name = translate(lang, "profilePage.appName");
    if (lang === "la") {
      // Latin is on neither store, and its tagline is the brand's own two words.
      expect(name).toBe("Via Fidei");
      continue;
    }
    const store = listings.languages[lang];
    expect(store).toBeDefined();
    expect(name).toBe(store!.googlePlay.title);
    if (store!.appStore) expect(name).toBe(store!.appStore.name);
  }
});

it("each name is 'Via Fidei - ' and the website's tagline, English where it would not fit", () => {
  for (const lang of LOCALES) {
    const name = translate(lang, "profilePage.appName");
    expect(name.length).toBeLessThanOrEqual(30);
    expect(name).not.toMatch(/Catholic Prayers|Oraciones|Prière|Gebete|Modlitwy/);
    if (lang === "la") continue;
    const tagline = translate(lang, "site:brand.tagline");
    const english = "Via Fidei - The Way of Faith";
    if (lang === "de") expect(name).toBe("Via Fidei - Weg des Glaubens");
    else if (`Via Fidei - ${tagline}`.length > 30) expect(name).toBe(english);
    else expect(name).toBe(`Via Fidei - ${tagline}`);
  }
});
