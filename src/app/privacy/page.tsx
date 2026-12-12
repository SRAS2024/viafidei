import { AgreementPage } from "@/components/legal/AgreementPage";
import { getTranslator } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translator";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
  agreementTextFor,
  shownAgreementLocale,
} from "@/lib/legal/agreement";
import { earlierAgreementVersions } from "@/lib/legal/earlier-versions";
import { PRIVACY_PART_IDS, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/pages";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return {
    title: t("terms.privacyTitle"),
    description: t("terms.privacyMetaDescription"),
    alternates: { canonical: PRIVACY_PATH },
  };
}

/**
 * The Privacy Policy: Part 2 of the Via Fidei Agreement, at the address the app stores and
 * older links use. The rest of the text is at /terms, and the whole of it at /agreement
 * (/agreement#privacy-policy is this same part there). `?text=en` shows the governing
 * English.
 */
export default async function PrivacyPolicyPage({
  searchParams,
}: {
  searchParams: Promise<{ text?: string | string[] }>;
}) {
  const { text } = await searchParams;
  const { t, locale } = await getTranslator();
  const lang = shownAgreementLocale(locale, text);
  // In the language of the text: the reader's own, or English.
  const title = (lang === locale ? t : createTranslator("en"))("terms.privacyTitle");
  // A reader of the English text goes on to the English Terms & Conditions.
  const terms = text === "en" && locale !== "en" ? `${TERMS_PATH}?text=en` : TERMS_PATH;
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={agreementDocument(lang)}
      lang={lang}
      path={PRIVACY_PATH}
      hasTranslation={agreementTextFor(locale) !== null}
      earlier={await earlierAgreementVersions()}
      version={AGREEMENT_VERSION}
      effectiveDate={AGREEMENT_EFFECTIVE_DATE}
      title={title}
      partIds={PRIVACY_PART_IDS}
      companion={{ sentence: t("terms.privacyPart"), href: terms }}
    />
  );
}
