import type { Locale } from "@/lib/i18n/locales";

/**
 * How wide each language's store badge is shown in an email, in pixels. Written by
 * scripts/apps/draw-app-artwork.ts with the pictures; do not edit by hand.
 */
export const APP_BADGE_WIDTHS: Record<Locale, { ios: number; android: number }> = {
  en: { ios: 164, android: 164 },
  es: { ios: 163, android: 164 },
  fr: { ios: 177, android: 164 },
  it: { ios: 152, android: 164 },
  de: { ios: 152, android: 164 },
  pt: { ios: 152, android: 164 },
  pl: { ios: 152, android: 164 },
  la: { ios: 152, android: 164 },
  tl: { ios: 152, android: 164 },
  vi: { ios: 152, android: 164 },
  ko: { ios: 152, android: 164 },
  zh: { ios: 152, android: 164 },
};
