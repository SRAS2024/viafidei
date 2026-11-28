/**
 * The prayer languages a reader can choose on a prayer (the chips over its text), as
 * saved on a member's profile so the choice follows them to every browser and app. Null
 * (not one of these) means the reader's own language, the vernacular. Browser-safe.
 */
export const PRAYER_LANGUAGE_CHOICES = [
  "en",
  "la",
  "el",
  "es",
  "it",
  "fr",
  "pt",
  "de",
  "pl",
] as const;

export type PrayerLanguageChoice = (typeof PRAYER_LANGUAGE_CHOICES)[number];

export function isPrayerLanguageChoice(value: unknown): value is PrayerLanguageChoice {
  return (
    typeof value === "string" && (PRAYER_LANGUAGE_CHOICES as readonly string[]).includes(value)
  );
}
