import { AgreementPage } from "@/components/legal/AgreementPage";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
  agreementTextFor,
  shownAgreementLocale,
} from "@/lib/legal/agreement";
import { earlierAgreementVersions } from "@/lib/legal/earlier-versions";
import { getTranslator } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return {
    title: t("agreement.title"),
    description: t("agreement.metaDescription"),
    alternates: { canonical: "/agreement" },
  };
}

/**
 * The whole Via Fidei Agreement: Terms of Use, Privacy Policy and Giving, in the reader's
 * language (the English text governs; `?text=en` shows it).
 */
export default async function AgreementRoute({
  searchParams,
}: {
  searchParams: Promise<{ text?: string | string[] }>;
}) {
  const { text } = await searchParams;
  const { t, locale } = await getTranslator();
  const lang = shownAgreementLocale(locale, text);
  const doc = agreementDocument(lang);
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={doc}
      lang={lang}
      path="/agreement"
      hasTranslation={agreementTextFor(locale) !== null}
      earlier={await earlierAgreementVersions()}
      version={AGREEMENT_VERSION}
      effectiveDate={AGREEMENT_EFFECTIVE_DATE}
      title={doc.title}
    />
  );
}
