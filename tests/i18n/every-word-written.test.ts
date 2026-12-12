/**
 * Every interface word, written out in every site language: the audit the interface
 * passes ran, kept here with its allowlist so a later change can tell a word that is
 * rightly the same as English from one that was forgotten.
 *
 * Each language file starts as a copy of English (`{ ...en, … }`), and the feature files
 * (account, support, give, sources, signup-age, verify-email, terms, goals, journal, pages,
 * filters, readings, parishes, sacraments) hold their own maps, so a word nobody wrote for a
 * language silently shows the English. For each of the eleven languages, every English key
 * with a word in it is written out in that language's own file or feature map, and reads
 * differently from the English, unless it is listed in SAME_AS_ENGLISH below with the
 * reason. Translations keep English's {placeholders}, and a counted phrase has every plural
 * form its language's grammar asks for.
 *
 * Not checked here: the Agreement's words (agreement.ts), which are legal text and are
 * translated only on the owner's review; and the words over a detail page that are empty
 * on purpose where a language cannot say them without knowing whether the person is a man
 * or a woman, which tests/i18n/detail-labels-dictionaries.test.ts pins.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { ACCOUNT_STRINGS } from "@/lib/i18n/dictionaries/account";
import { AGREEMENT_DICTIONARIES } from "@/lib/i18n/dictionaries/agreement";
import { FILTER_STRINGS } from "@/lib/i18n/dictionaries/filters";
import { GIVE_DICTIONARIES } from "@/lib/i18n/dictionaries/give";
import { GOAL_STRINGS } from "@/lib/i18n/dictionaries/goals";
import { JOURNAL_STRINGS } from "@/lib/i18n/dictionaries/journal";
import { PAGE_STRINGS } from "@/lib/i18n/dictionaries/pages";
import { PARISH_STRINGS } from "@/lib/i18n/dictionaries/parishes";
import { READINGS_STRINGS } from "@/lib/i18n/dictionaries/readings";
import { SACRAMENT_STRINGS } from "@/lib/i18n/dictionaries/sacraments";
import { SIGNUP_AGE_STRINGS } from "@/lib/i18n/dictionaries/signup-age";
import { SOURCES_DICTIONARIES } from "@/lib/i18n/dictionaries/sources";
import { SUPPORT_DICTIONARIES } from "@/lib/i18n/dictionaries/support";
import { TERMS_DICTIONARIES } from "@/lib/i18n/dictionaries/terms";
import { VERIFY_EMAIL_STRINGS } from "@/lib/i18n/dictionaries/verify-email";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";

type Dict = Record<string, string>;
type Other = Exclude<Locale, "en">;

const DIR = join(process.cwd(), "src/lib/i18n/dictionaries");
const read = (file: string) => readFileSync(join(DIR, file), "utf8");
const EN = DICTIONARIES.en as Dict;
const OTHERS = SUPPORTED_LOCALES.filter((l): l is Other => l !== "en");

/** The feature files index.ts merges over each language, by file name. */
const FEATURES: Record<string, Record<Locale, Dict>> = {
  account: ACCOUNT_STRINGS,
  support: SUPPORT_DICTIONARIES,
  give: GIVE_DICTIONARIES,
  sources: SOURCES_DICTIONARIES,
  agreement: AGREEMENT_DICTIONARIES,
  "signup-age": SIGNUP_AGE_STRINGS,
  "verify-email": VERIFY_EMAIL_STRINGS,
  terms: TERMS_DICTIONARIES,
  goals: GOAL_STRINGS,
  journal: JOURNAL_STRINGS,
  pages: PAGE_STRINGS,
  filters: FILTER_STRINGS,
  readings: READINGS_STRINGS,
  parishes: PARISH_STRINGS,
  sacraments: SACRAMENT_STRINGS,
};

/** The Agreement's words: legal text, translated only on the owner's review. */
const AGREEMENT_KEYS = new Set(Object.keys(AGREEMENT_DICTIONARIES.en));

/**
 * Words that are rightly the same as English in that language, written out on purpose in
 * its own file: the word that dictionary already uses for the idea, a proper name, a
 * licence's own name, or a word the language took whole. Anything listed here is intent;
 * anything the same as English and not listed is an omission.
 */
const LICENCES = {
  "sources.licence.cc-by-sa-4": "CC BY-SA 4.0: the licence's own name",
  "sources.licence.odbl": "Open Database License (ODbL) 1.0: the licence's own (English) title",
};
const LECTIO = { "label.practice.lectioDivina": "Lectio divina: the Church's Latin name" };
const OK = { "terms.notice.ok": "OK: the button's word in this language too" };
const SAME_AS_ENGLISH: Record<Other, Record<string, string>> = {
  es: {
    ...LICENCES,
    ...LECTIO,
    "nav.novenas": "Novenas: the Spanish word",
    "search.type.novena": "Novena: the Spanish word",
    "give.total": "Total: {total}: the Spanish word",
    "label.stage.venerable": "Venerable: the Spanish title",
    "profile.settings.section.audio": "Audio: the Spanish word",
    "admin.card.favicon": "Favicon: the word the language uses for a site's icon",
    "prayers.category.general": "General: the Spanish word",
    "filter.guides.general": "General: the Spanish word",
    "filter.church-documents.dogma": "Dogmas: the Spanish word",
    "prayers.category.novena": "Novena: the Spanish word",
  },
  pt: {
    ...LICENCES,
    ...LECTIO,
    ...OK,
    "nav.novenas": "Novenas: the Portuguese word",
    "search.type.novena": "Novena: the Portuguese word",
    "give.total": "Total: {total}: the Portuguese word",
    "admin.card.favicon": "Favicon: the word the language uses for a site's icon",
    "prayers.category.novena": "Novena: the Portuguese word",
    "filter.church-documents.dogma": "Dogmas: the Portuguese word",
  },
  fr: {
    ...LICENCES,
    ...LECTIO,
    ...OK,
    "nav.guides": "Guides: the French word",
    "nav.litanies": "Litanies: the French word",
    "nav.rites": "Rites: the French word",
    "nav.saintsTab": "Saints: the French word",
    "ourLady.filter.apparitions": "Apparitions: the French word",
    "pagination.page": "Page {page}: the French word",
    "prayerLanguage.la": "Latin: the French name of the language",
    "sources.link": "Sources: the French word",
    "sources.pages": "Pages: the French word",
    "sources.title": "Sources: the French word",
    "support.message": "Message: the French word",
    "footer.link.sources": "Sources: the French word",
    "church.byzantine": "Byzantine: feminine, as fr.ts's Arménienne, Chaldéenne",
    "church.maronite": "Maronite: feminine, as fr.ts's other Churches",
    "facts.apparition": "Apparition: the French word",
    "filter.saints.martyrs": "Martyrs: the French word",
    "facts.apparitions": "Apparitions: the French word",
    "facts.date": "Date: the French word",
    "facts.tradition": "Tradition: the French word",
    "facts.type": "Type: the French word",
    "guide.jump.steps": "Instructions: the French word",
    "guides.title": "Guides: the French word",
    "label.guide.adoration": "Adoration: the French word",
    "label.guide.confession": "Confession: the French word",
    "label.guide.vocation": "Vocation: the French word",
    "label.practice.mortification": "Mortification: the French word",
    "novena.day.intention": "Intention: the French word",
    "pagination.label": "Pagination: the French word",
    "profile.milestones.preset.confirmation": "Confirmation: the French word",
    "profile.settings.section.audio": "Audio: the French word",
    "profile.tab.journal": "Journal: the French word",
    "search.suggest.count.one": "{count} suggestion.: the French words",
    "search.suggest.count.other": "{count} suggestions.: the French words",
    "search.type.apparition": "Apparition: the French word",
    "search.type.guide": "Guide: the French word",
    "search.type.rite": "Rite: the French word",
    "search.type.saint": "Saint: the French word",
    "admin.card.favicon": "Favicon: the word the language uses for a site's icon",
    "admin.actions": "Actions: the French word",
    "litanies.title": "Litanies, as fr.ts's nav.litanies",
    "liturgy.rites": "Rites, as fr.ts's nav.rites",
    "privacy.contact.title": "Contact: the French word",
    "profile.tab.apparitions": "Apparitions, as fr.ts's ourLady.filter.apparitions",
    "rite.byzantine": "Byzantine: feminine, as fr.ts's church.byzantine",
    "rite.maronite": "Maronite: as fr.ts's church.maronite",
    "rite.melkite": "Melkite: the French word (Église melkite)",
    "saints.patronages": "Patronages: the French word",
    "spiritualLife.adoration": "Adoration, as fr.ts's label.guide.adoration",
    "spiritualLife.confession": "Confession, as fr.ts's label.guide.confession",
    "spiritualLife.vocations": "Vocations: the French word",
  },
  it: {
    ...LICENCES,
    ...LECTIO,
    ...OK,
    "auth.password": "Password: the Italian word on every Italian sign-in form",
    "account.section": "Account: the Italian word, as it.ts's other account words",
    "footer.link.privacy": "Privacy: the Italian word (informativa sulla privacy)",
    "nav.home": "Home: the Italian word for a site's home page",
    "search.type.novena": "Novena: the Italian word",
    "profile.settings.section.audio": "Audio: the Italian word",
    "admin.card.favicon": "Favicon: the word the language uses for a site's icon",
    "prayers.category.novena": "Novena: the Italian word",
    "profile.settings.privacy": "Privacy: the Italian word, as it.ts's footer link",
  },
  de: {
    ...LICENCES,
    ...LECTIO,
    ...OK,
    "facts.region": "Region: the German word",
    "facts.status": "Status: the German word",
    "facts.tradition": "Tradition: the German word",
    "label.guide.advent": "Advent: the German word",
    "label.saint.patriarch": "Patriarch: the German word",
    "label.saint.prophet": "Prophet: the German word",
    "profile.settings.section.audio": "Audio: the German word",
    "admin.card.favicon": "Favicon: the word the language uses for a site's icon",
    "admin.status": "Status: the German word",
  },
  pl: {
    ...LICENCES,
    ...LECTIO,
    ...OK,
    "facts.region": "Region: the Polish word",
    "facts.status": "Status: the Polish word",
  },
  la: {
    ...LICENCES,
    ...LECTIO,
    "facts.status": "Status: the Latin word",
  },
  tl: {
    ...LICENCES,
    ...LECTIO,
    ...OK,
    "auth.email": "Email: the word tl.ts uses",
    "auth.password": "Password: the word tl.ts uses",
    "nav.settings": "Settings: the word tl.ts uses",
    "nav.profile": "Profile: the word tl.ts uses",
    "prayerLanguage.la": "Latin: the Filipino name of the language",
    "account.section": "Account: the word tl.ts uses",
    "footer.link.privacy": "Privacy: the word tl.ts uses (patakaran sa privacy)",
    "calendar.region.gbEng": "England: the place names tl.ts's calendar notes use",
    "calendar.region.gbWls": "Wales: the place names tl.ts's calendar notes use",
    "calendar.region.gbSct": "Scotland: the place names tl.ts's calendar notes use",
    "calendar.region.gbNir": "Northern Ireland: the place names tl.ts's calendar notes use",
    "church.syro-malabar": "Syro-Malabar: the Church's own name",
    "church.syro-malankara": "Syro-Malankara: the Church's own name",
    "label.guide.ocia": "OCIA: the name the Church in the Philippines uses",
    "label.stage.venerable": "Venerable: the title as Filipino Catholics use it",
    "profile.settings.section.audio": "Audio: the Filipino word",
    "admin.card.favicon": "Favicon: the word the language uses for a site's icon",
    "admin.brand": "Via Fidei · Admin: the word tl.ts uses (portal para sa admin)",
    "home.ql.ocia": "OCIA / RCIA: the names the Church in the Philippines uses",
    "profile.settings.privacy": "Privacy: the word tl.ts uses",
    "profile.settings.section.profile": "Profile: the word tl.ts uses",
    "profile.tab.settings": "Settings: the word tl.ts uses",
    "profile.journal.format.bold": "Bold: the word Filipino writing apps use",
    "profile.journal.format.italic": "Italic: the word Filipino writing apps use",
    "profile.title": "Profile: the word tl.ts uses",
    "rite.syroMalabar": "Syro-Malabar: the Church's own name",
    "rite.syroMalankara": "Syro-Malankara: the Church's own name",
  },
  vi: {
    ...LICENCES,
    ...LECTIO,
    "church.byzantine": "Byzantine: the name Vietnamese uses",
    "church.maronite": "Maronite: the Church's own name",
    "church.syriac": "Syriac: the name Vietnamese uses",
    "church.syro-malabar": "Syro-Malabar: the Church's own name",
    "church.syro-malankara": "Syro-Malankara: the Church's own name",
    "rite.byzantine": "Byzantine: as vi.ts's church.byzantine",
    "rite.maronite": "Maronite: the Church's own name",
    "rite.melkite": "Melkite: the Church's own name, as vi.ts's church.melkite",
    "rite.syroMalabar": "Syro-Malabar: the Church's own name",
    "rite.syroMalankara": "Syro-Malankara: the Church's own name",
  },
  ko: { ...LICENCES },
  zh: { ...LICENCES },
};

/** The same in every language, and fine to inherit from English: the site's name and address. */
const SAME_EVERYWHERE: Record<string, string> = {
  "brand.name": "Via Fidei: the site's name",
  "footer.canonical": "etviafidei.com: the site's address",
};

/**
 * Four older prayer-category keys that no category value names (christ, daily,
 * sacramental, seasonal). Nothing looks them up: the library, its cards and the apps'
 * chips ask for the fourteen categories' keys. They are kept as they were.
 */
const LEGACY_UNTOUCHED = new Set([
  "prayers.category.christ",
  "prayers.category.daily",
  "prayers.category.sacramental",
  "prayers.category.seasonal",
]);

/** The words over a detail page, empty on purpose in some languages (see the header). */
const isDetailLabel = (key: string) => /^label\.(stage|role|saint)\./.test(key);

/**
 * The plural forms a counted phrase needs in a language: what the website (Intl) and the
 * apps ask for. Polish needs one, few and many (and other, for fractions); Vietnamese,
 * Korean and Chinese have no singular. The "many" Intl gives es, fr, it and pt for round
 * millions falls back to the language's own "other" (tPlural), never to English.
 */
function pluralForms(locale: Other): string[] {
  if (locale === "pl") return ["one", "few", "many", "other"];
  if (locale === "vi" || locale === "ko" || locale === "zh") return ["other"];
  return ["one", "other"];
}
const PLURAL = /\.(zero|one|two|few|many|other)$/;
/** The counted phrases: English has both a "one" and an "other" form. */
const COUNTED = new Set(
  Object.keys(EN)
    .filter((k) => k.endsWith(".one") && `${k.slice(0, -4)}.other` in EN)
    .map((k) => k.slice(0, -4)),
);
const formOf = (key: string) => {
  const m = key.match(PLURAL);
  return m && COUNTED.has(key.slice(0, -m[0].length)) ? m[1]! : null;
};

/** The keys a language writes itself: in its own file, or in a feature file's map. */
function ownKeys(locale: Other): Set<string> {
  const keys = new Set<string>();
  for (const m of read(`${locale}.ts`).matchAll(/^\s*"([^"]+)":/gm)) keys.add(m[1]!);
  for (const map of Object.values(FEATURES)) {
    for (const key of Object.keys(map[locale] ?? {})) keys.add(key);
  }
  return keys;
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

/** The English a key translates: its own, or for a plural form English lacks, its "other". */
function englishOf(key: string): string | undefined {
  if (key in EN) return EN[key];
  const form = formOf(key);
  return form ? EN[`${key.slice(0, -form.length - 1)}.other`] : undefined;
}

/** Every English word a language still shows in English without saying so. */
function gaps(locale: Other): string[] {
  const own = ownKeys(locale);
  const dict = DICTIONARIES[locale] as Dict;
  const allowed = SAME_AS_ENGLISH[locale];
  const forms = pluralForms(locale);
  const out: string[] = [];
  for (const key of Object.keys(EN).sort()) {
    const english = EN[key]!;
    if (!/\p{L}/u.test(english.replace(/\{\w+\}/g, ""))) continue; // no words in it
    if (AGREEMENT_KEYS.has(key) || LEGACY_UNTOUCHED.has(key) || key in SAME_EVERYWHERE) continue;
    const form = formOf(key);
    if (form && !forms.includes(form)) continue; // a form the language never uses
    const value = dict[key];
    if (!own.has(key)) out.push(`${key}: falls back to the English`);
    else if (value === "" && !isDetailLabel(key)) out.push(`${key}: empty`);
    else if (value === english && !(key in allowed)) out.push(`${key}: same as the English`);
  }
  return out;
}

describe("every interface word in every language", () => {
  it("checks every file the dictionaries are merged from", () => {
    const merged = [...read("index.ts").matchAll(/from "\.\/([\w-]+)"/g)]
      .map((m) => m[1]!)
      .filter((f) => f !== "types" && !(SUPPORTED_LOCALES as readonly string[]).includes(f));
    expect(merged.sort()).toEqual(Object.keys(FEATURES).sort());
  });

  it.each(OTHERS)(
    "has every word written out in %s, or listed as rightly the same as English",
    (locale) => {
      // A gap: write the word in the language's own file, or, when the English word is
      // rightly that language's own, list it in SAME_AS_ENGLISH with the reason.
      expect(gaps(locale)).toEqual([]);
    },
  );

  it.each(OTHERS)(
    "lists in %s only words that are really written the same on purpose",
    (locale) => {
      const own = ownKeys(locale);
      const dict = DICTIONARIES[locale] as Dict;
      const stale = Object.keys(SAME_AS_ENGLISH[locale]).filter(
        (key) => !(key in EN) || dict[key] !== EN[key] || !own.has(key),
      );
      expect(stale).toEqual([]);
    },
  );

  it.each(OTHERS)("keeps the English placeholders in every %s word", (locale) => {
    const own = ownKeys(locale);
    const dict = DICTIONARIES[locale] as Dict;
    const changed = [...own].filter((key) => {
      const english = englishOf(key);
      return english !== undefined && placeholders(dict[key]!) !== placeholders(english);
    });
    expect(changed).toEqual([]);
  });

  it.each(OTHERS)("has every plural form %s uses for each counted phrase", (locale) => {
    const own = ownKeys(locale);
    const missing = [...COUNTED]
      .flatMap((base) => pluralForms(locale).map((form) => `${base}.${form}`))
      .filter((key) => !own.has(key));
    expect(missing).toEqual([]);
  });

  it.each(OTHERS)("writes each key once in %s's own file", (locale) => {
    const seen = new Set<string>();
    const twice: string[] = [];
    for (const m of read(`${locale}.ts`).matchAll(/^\s*"([^"]+)":/gm)) {
      if (seen.has(m[1]!)) twice.push(m[1]!);
      seen.add(m[1]!);
    }
    expect(twice).toEqual([]);
  });
});
