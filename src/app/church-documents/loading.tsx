import { TabLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";
import { getTranslator } from "@/lib/i18n/server";

export default async function ChurchDocumentsLoading() {
  const { t } = await getTranslator();
  return (
    <TabLoadingSkeleton
      eyebrow={t("churchDocuments.eyebrow")}
      title={t("nav.churchDocuments")}
      subtitle={t("churchDocuments.subtitle")}
      cards={12}
      filterWidth="5.125rem"
    />
  );
}
