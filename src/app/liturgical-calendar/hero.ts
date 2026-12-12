import type { Translator } from "@/lib/i18n/translator";

/** The page's opening, shared with its loading state so the two take the same space. */
export function calendarHero(t: Translator) {
  return {
    eyebrow: t("calendar.eyebrow"),
    title: t("nav.liturgicalCalendar"),
    subtitle: t("calendar.subtitle"),
  };
}
