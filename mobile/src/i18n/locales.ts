/** The website's 12 languages, in its order (src/lib/i18n/locales.ts); checked by i18n:check. */
export const SUPPORTED_LOCALES = [
  "en",
  "es",
  "fr",
  "it",
  "de",
  "pt",
  "pl",
  "la",
  "tl",
  "vi",
  "ko",
  "zh",
] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Each language named in itself (the website's labels). */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  it: "Italiano",
  de: "Deutsch",
  pt: "Português",
  pl: "Polski",
  la: "Latina",
  tl: "Filipino",
  vi: "Tiếng Việt",
  ko: "한국어",
  zh: "中文",
};

/** BCP 47 tags for screen readers (accessibilityLanguage), so each language gets its own voice. */
export const SPEECH_LANGUAGE: Record<Locale, string> = {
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

export function isLocale(input: unknown): input is Locale {
  return typeof input === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(input);
}

/** Language subtag only: "pt-BR" → "pt", "zh-Hant-TW" → "zh", "fil" → "tl". */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const sub = tag.toLowerCase().split(/[-_]/)[0];
  if (sub === "fil") return "tl";
  return isLocale(sub) ? sub : null;
}

/** Explicit choice, else the first device language the app speaks, else English. */
export function resolveLocale(explicit: Locale | null, deviceTags: readonly string[]): Locale {
  if (explicit) return explicit;
  for (const tag of deviceTags) {
    const m = matchLocale(tag);
    if (m) return m;
  }
  return DEFAULT_LOCALE;
}
