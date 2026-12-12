import { TabLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";
import { getTranslator } from "@/lib/i18n/server";

export default async function NovenasLoading() {
  const { t } = await getTranslator();
  return (
    <TabLoadingSkeleton
      eyebrow={t("novenas.eyebrow")}
      title={t("nav.novenas")}
      subtitle={t("novenas.subtitle")}
      cards={12}
      metaLines={0}
      themeLines={2}
    />
  );
}
