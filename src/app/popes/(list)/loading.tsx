import { TabLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";
import { getTranslator } from "@/lib/i18n/server";

export default async function PopesLoading() {
  const { t } = await getTranslator();
  return (
    <TabLoadingSkeleton
      eyebrow={t("popes.eyebrow")}
      title={t("nav.popes")}
      subtitle={t("popes.subtitle")}
      cards={12}
      columns={4}
      summary={false}
    />
  );
}
