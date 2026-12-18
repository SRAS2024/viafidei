/**
 * The reader's prayer language as Pray along asks for it (1.5): the Latin and Greek chips (the
 * reader's prayer language, Profile settings) are sent as `chosen`, so the prayer is read in that
 * language where it has its words. Any other choice is the reader's own language, which the API
 * reads by itself. Pure and tested (__tests__/prayer-language.test.ts).
 */
import type { PrayAlongTarget } from "./engine";

/** The languages a prayer is asked in beside the reader's own (the website's /offline takes these). */
export const CHOSEN_LANGUAGES = ["la", "el"] as const;
export type ChosenLanguage = (typeof CHOSEN_LANGUAGES)[number];

/** Pure: the reader's prayer language as Pray along asks for it, or none (the reader's own). */
export function prayerChosen(
  prayerLanguage: string | null | undefined,
): ChosenLanguage | undefined {
  return (CHOSEN_LANGUAGES as readonly string[]).includes(prayerLanguage ?? "")
    ? (prayerLanguage as ChosenLanguage)
    : undefined;
}

/** Pure: the same prayer asked in `chosen` (none: in the reader's own language). */
export function withChosen(t: PrayAlongTarget, chosen: string | undefined): PrayAlongTarget {
  const out: PrayAlongTarget = { ...t };
  delete out.chosen;
  if (chosen) out.chosen = chosen;
  return out;
}
