import { AgreementPage } from "@/components/legal/AgreementPage";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
} from "@/lib/legal/agreement";
import { getTranslator } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return {
    title: t("agreement.title"),
    description: t("agreement.metaDescription"),
    alternates: { canonical: "/agreement" },
  };
}

/** The whole Via Fidei Agreement: Terms of Use, Privacy Policy and Giving. */
export default async function AgreementRoute() {
  const { t, locale } = await getTranslator();
  const doc = agreementDocument("en");
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={doc}
      version={AGREEMENT_VERSION}
      effectiveDate={AGREEMENT_EFFECTIVE_DATE}
      title={doc.title}
    />
  );
}
