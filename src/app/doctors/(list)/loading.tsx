import { TabLoadingSkeleton } from "@/components/ui/TabLoadingSkeleton";
import { getTranslator } from "@/lib/i18n/server";

export default async function DoctorsLoading() {
  const { t } = await getTranslator();
  return (
    <TabLoadingSkeleton
      eyebrow={t("doctors.eyebrow")}
      title={t("nav.doctors")}
      subtitle={t("doctors.subtitle")}
      cards={12}
      summary={false}
    />
  );
}
