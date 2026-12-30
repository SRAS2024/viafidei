import type { Locale } from "@/lib/i18n/locales";

/**
 * How wide each language's store badge is shown in an email, in pixels. Written by
 * scripts/apps/draw-app-artwork.ts with the pictures; do not edit by hand.
 */
export const APP_BADGE_WIDTHS: Record<Locale, { ios: number; android: number }> = {
  en: { ios: 147, android: 146 },
  es: { ios: 146, android: 146 },
  fr: { ios: 159, android: 146 },
  it: { ios: 133, android: 146 },
  de: { ios: 133, android: 146 },
  pt: { ios: 133, android: 146 },
  pl: { ios: 133, android: 146 },
  la: { ios: 133, android: 146 },
  tl: { ios: 133, android: 146 },
  vi: { ios: 133, android: 146 },
  ko: { ios: 133, android: 146 },
  zh: { ios: 133, android: 146 },
};
