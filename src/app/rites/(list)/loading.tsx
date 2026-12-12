import { TabLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";
import { filterLabel } from "@/lib/content-shared/filter-labels";
import { RITE_FILTERS } from "@/lib/content-shared/rite-categories";
import { getTranslator } from "@/lib/i18n/server";

export default async function RitesLoading() {
  const { t } = await getTranslator();
  return (
    <TabLoadingSkeleton
      eyebrow={t("rites.eyebrow")}
      title={t("nav.rites")}
      subtitle={t("rites.subtitle")}
      cards={12}
      filterLabels={RITE_FILTERS.map((filter) => filterLabel(t, "rites", filter.key))}
      metaLines={0}
    />
  );
}
