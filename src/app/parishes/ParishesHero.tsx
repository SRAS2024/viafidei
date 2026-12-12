import { PageHero } from "@/components/ui/PageHero";
import type { Translator } from "@/lib/i18n/translator";

/**
 * The directory's opening, on the finished page and on its loading placeholder
 * alike, so the search row and the cards arrive exactly where the placeholder
 * held room for them.
 */
export function ParishesHero({ t }: { t: Translator }) {
  return (
    <PageHero
      eyebrow={t("home.ql.parish")}
      title={t("nav.parishes")}
      subtitle={t("parishes.subtitle")}
    />
  );
}
