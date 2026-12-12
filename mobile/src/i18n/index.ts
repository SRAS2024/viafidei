import { useMemo, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { ANDROID_WORDS } from "./android";
import { APP_DICTIONARIES, type AppKey } from "./app";
import { DEFAULT_LOCALE, matchLocale, resolveLocale, type Locale } from "./locales";
import { formatNumber } from "./format";
import { fillIn } from "./names";
import { typesetOnce } from "./typography";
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

/** The words of `key` in the locale, else in English, and which of the two they are in. */
function wordsFor(locale: Locale, key: MessageKey): { in: Locale; text: string } | null {
  const site = key.startsWith("site:");
  const of = (l: Locale): string | undefined =>
    site ? SITE[l][key.slice(5)] : APP_DICTIONARIES[l][key as AppKey];
  // What an Android phone calls by another name than an iPhone (./android.ts).
  const android =
    Platform.OS === "android" && !site ? ANDROID_WORDS[locale]?.[key as AppKey] : undefined;
  const own = android ?? of(locale);
  if (own !== undefined) return { in: locale, text: own };
  const english = of(DEFAULT_LOCALE);
  return english === undefined ? null : { in: DEFAULT_LOCALE, text: english };
}

/**
 * Looks a key up in the locale, then English. A missing key returns the key itself:
 * visible in review, never a crash. The words take their language's own punctuation
 * (./typography.ts), and a name put into them its language's own joining (./names.ts).
 */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const words = wordsFor(locale, key);
  if (!words) return key.startsWith("site:") ? key.slice(5) : key;
  const text = typesetOnce(words.in, words.text);
  return vars ? fillIn(words.in, text, vars) : text;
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
 * no words of that category's own. `count` is passed to the message with `vars`, in the
 * reader's own figures ("1 234 résultats").
 */
export function pluralMessage(
  locale: Locale,
  base: `site:${string}`,
  count: number,
  vars: Vars = {},
): string {
  const all = { ...vars, count: formatNumber(count, locale) };
  const key: MessageKey = `${base}.${pluralCategory(locale, count)}`;
  const text = translate(locale, key, all);
  return text === key.slice(5) ? translate(locale, `${base}.other`, all) : text;
}

/** The app's own words that count: each base has all four forms (part v14e). */
export type CountedKey = {
  [K in AppKey]: K extends `${infer B}.few` ? B : never;
}[AppKey];

/**
 * Pure and tested: the app's own counted words in the reader's plural ("1 step", "2 kroki",
 * "5 kroków"), the figure as the reader's language writes it.
 */
export function counted(t: Translate, base: CountedKey, count: number, vars: Vars = {}): string {
  const key = `${base}.${pluralCategory(t.locale, count)}` as AppKey;
  return t(key, { ...vars, count: formatNumber(count, t.locale) });
}

let deviceTagsCache: string[] | null = null;

function readDeviceTags(): string[] {
  try {
    // Required lazily so pure modules and tests never load the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Localization = require("expo-localization") as typeof import("expo-localization");
    return Localization.getLocales().map((l) => l.languageTag);
  } catch {
    return [];
  }
}

/** The phone's preferred languages, as last read (useLocale keeps them the phone's on Android). */
export function deviceLocaleTags(): string[] {
  return (deviceTagsCache ??= readDeviceTags());
}

/** Whoever draws words: told when the phone's languages are others than before. */
const readers = new Set<() => void>();
let watching = false;

/**
 * iOS starts the app again when the phone's language changes; Android keeps it running, and it
 * stayed in the old language until it was closed. So on Android the languages are read again
 * each time the app comes back to the front (one listener for the whole app).
 */
function onDeviceTags(changed: () => void): () => void {
  if (Platform.OS !== "android") return () => undefined;
  readers.add(changed);
  if (!watching) {
    watching = true;
    AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      const now = readDeviceTags();
      if (now.length === 0 || now.join() === deviceLocaleTags().join()) return;
      deviceTagsCache = now;
      readers.forEach((tell) => tell());
    });
  }
  return () => void readers.delete(changed);
}

/** The interface language now in force (explicit choice, else the phone's, else English). */
export function useLocale(): Locale {
  const chosen = useSettings((s) => s.locale);
  return resolveLocale(chosen, useSyncExternalStore(onDeviceTags, deviceLocaleTags));
}

export type Translate = ((key: MessageKey, vars?: Vars) => string) & { locale: Locale };

/** The words of one language, as a screen is handed them (useT), for code that has no hook. */
export function translatorFor(locale: Locale): Translate {
  const t = ((key: MessageKey, vars?: Vars) => translate(locale, key, vars)) as Translate;
  t.locale = locale;
  return t;
}

export function useT(): Translate {
  const locale = useLocale();
  return useMemo(() => translatorFor(locale), [locale]);
}

/** A language's usual region when the device names none for it (the app's speech voices). */
const USUAL_TAG: Record<Locale, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  it: "it-IT",
  de: "de-DE",
  pt: "pt-BR",
  pl: "pl-PL",
  la: "la",
  tl: "fil-PH",
  vi: "vi-VN",
  ko: "ko-KR",
  zh: "zh-CN",
};

/** Where the week starts on Sunday (DESIGN-1.1 §9.3); everywhere else on Monday. */
const SUNDAY_FIRST = new Set(["en-US", "es-US", "pt-BR", "zh-TW"]);
const SUNDAY_FIRST_LANGUAGES = new Set(["ko", "tl", "fil"]);

/**
 * Pure and tested: the first day of the week for the reader (0 Sunday, 1 Monday): the
 * device's own region for the interface language (en-GB starts on Monday, en-US on Sunday),
 * from Intl's week data when the engine has it, else the table above.
 */
export function weekStartFor(locale: Locale, deviceTags: readonly string[], useIntl = true): 0 | 1 {
  const tag = deviceTags.find((t) => matchLocale(t) === locale) ?? USUAL_TAG[locale];
  if (useIntl) {
    try {
      const L = (Intl as unknown as { Locale?: new (t: string) => unknown }).Locale;
      if (L) {
        const loc = new L(tag) as {
          getWeekInfo?: () => { firstDay?: number };
          weekInfo?: { firstDay?: number };
        };
        const first = loc.getWeekInfo?.().firstDay ?? loc.weekInfo?.firstDay;
        if (first === 1) return 1;
        if (first === 7) return 0;
      }
    } catch {
      // No week data here: the table.
    }
  }
  const [lang, ...rest] = tag.split(/[-_]/);
  const region = rest.find((p) => /^[A-Za-z]{2}$|^\d{3}$/.test(p))?.toUpperCase();
  if (region && SUNDAY_FIRST.has(`${lang.toLowerCase()}-${region}`)) return 0;
  if (SUNDAY_FIRST_LANGUAGES.has(lang.toLowerCase())) return 0;
  return 1;
}

/** The reader's first day of the week (0 Sunday, 1 Monday). */
export function useWeekStart(): 0 | 1 {
  const locale = useLocale();
  return useMemo(() => weekStartFor(locale, deviceLocaleTags()), [locale]);
}
