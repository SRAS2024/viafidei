import { TabLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";
import { OUR_LADY_FILTERS } from "@/lib/content-shared/our-lady";
import { getTranslator } from "@/lib/i18n/server";

export default async function OurLadyLoading() {
  const { t } = await getTranslator();
  return (
    <TabLoadingSkeleton
      eyebrow={t("ourLady.eyebrow")}
      title={t("nav.spiritualGuidance")}
      subtitle={t("ourLady.subtitle")}
      cards={12}
      filterLabels={OUR_LADY_FILTERS.map((filter) => t(`ourLady.filter.${filter.key}`))}
      metaLines={0}
    />
  );
}
