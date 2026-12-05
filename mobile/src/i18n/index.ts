import { useMemo } from "react";

import { APP_DICTIONARIES, type AppKey } from "./app";
import { DEFAULT_LOCALE, resolveLocale, SPEECH_LANGUAGE, type Locale } from "./locales";
import { useSettings } from "@/store/settings";

import siteEn from "./site/en.json";
import siteEs from "./site/es.json";
import siteFr from "./site/fr.json";
import siteIt from "./site/it.json";
import siteDe from "./site/de.json";
import sitePt from "./site/pt.json";
import sitePl from "./site/pl.json";
import siteLa from "./site/la.json";
import siteTl from "./site/tl.json";
import siteVi from "./site/vi.json";
import siteKo from "./site/ko.json";
import siteZh from "./site/zh.json";

export * from "./locales";
export type { AppKey } from "./app";

type Dict = Record<string, string>;

/** The website's words: English in full, every other language only where it differs. */
const SITE: Record<Locale, Dict> = {
  en: siteEn,
  es: siteEs,
  fr: siteFr,
  it: siteIt,
  de: siteDe,
  pt: sitePt,
  pl: sitePl,
  la: siteLa,
  tl: siteTl,
  vi: siteVi,
  ko: siteKo,
  zh: siteZh,
};

/** A website key (`site:nav.prayers`) or an app key (`tabs.today`). */
export type MessageKey = AppKey | `site:${string}`;
export type Vars = Record<string, string | number>;

function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/**
 * Looks a key up in the locale, then English. A missing key returns the key itself:
 * visible in review, never a crash.
 */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  if (key.startsWith("site:")) {
    const k = key.slice(5);
    const text = SITE[locale][k] ?? SITE[DEFAULT_LOCALE][k] ?? k;
    return interpolate(text, vars);
  }
  const appKey = key as AppKey;
  const text = APP_DICTIONARIES[locale][appKey] ?? APP_DICTIONARIES.en[appKey] ?? key;
  return interpolate(text, vars);
}

export type PluralCategory = "one" | "few" | "many" | "other";

/**
 * Pure and tested: the plural category of a whole number in one of the app's languages
 * (CLDR's rules for integers; Hermes has no Intl.PluralRules to ask). Strings that count
 * define every category, so a language's own forms are always found.
 */
export function pluralCategory(locale: Locale, n: number): PluralCategory {
  const i = Math.abs(Math.trunc(n));
  switch (locale) {
    case "fr":
    case "pt":
      return i === 0 || i === 1 ? "one" : "other";
    case "pl":
      if (i === 1) return "one";
      return i % 10 >= 2 && i % 10 <= 4 && !(i % 100 >= 12 && i % 100 <= 14) ? "few" : "many";
    case "tl":
      return i === 1 || i === 2 || i === 3 || ![4, 6, 9].includes(i % 10) ? "one" : "other";
    case "vi":
    case "ko":
    case "zh":
      return "other";
    default:
      return i === 1 ? "one" : "other";
  }
}

/**
 * Pure and tested: a counted website message in the reader's own plural (`<base>.one`,
 * `.few`, `.many` or `.other`, by pluralCategory), with the language's `.other` when it has
 * no words of that category's own. `count` is passed to the message with `vars`.
 */
export function pluralMessage(
  locale: Locale,
  base: `site:${string}`,
  count: number,
  vars: Vars = {},
): string {
  const all = { ...vars, count };
  const key: MessageKey = `${base}.${pluralCategory(locale, count)}`;
  const text = translate(locale, key, all);
  return text === key.slice(5) ? translate(locale, `${base}.other`, all) : text;
}

let deviceTagsCache: string[] | null = null;

/** The phone's preferred languages, read once (iOS relaunches the app when they change). */
export function deviceLocaleTags(): string[] {
  if (deviceTagsCache) return deviceTagsCache;
  try {
    // Required lazily so pure modules and tests never load the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Localization = require("expo-localization") as typeof import("expo-localization");
    deviceTagsCache = Localization.getLocales().map((l) => l.languageTag);
  } catch {
    deviceTagsCache = [];
  }
  return deviceTagsCache;
}

/** The interface language now in force (explicit choice, else the phone's, else English). */
export function useLocale(): Locale {
  const chosen = useSettings((s) => s.locale);
  return resolveLocale(chosen, deviceLocaleTags());
}

export type Translate = ((key: MessageKey, vars?: Vars) => string) & {
  locale: Locale;
  speechLanguage: string;
};

function makeT(locale: Locale): Translate {
  const t = ((key: MessageKey, vars?: Vars) => translate(locale, key, vars)) as Translate;
  t.locale = locale;
  t.speechLanguage = SPEECH_LANGUAGE[locale];
  return t;
}

export function useT(): Translate {
  const locale = useLocale();
  return useMemo(() => makeT(locale), [locale]);
}
