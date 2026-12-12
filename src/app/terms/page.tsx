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
import { PRIVACY_PART_IDS, PRIVACY_PATH, TERMS_PART_IDS, TERMS_PATH } from "@/lib/legal/pages";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return {
    title: t("terms.title"),
    description: t("terms.metaDescription"),
    alternates: { canonical: TERMS_PATH },
  };
}

/**
 * The Terms & Conditions: the Via Fidei Agreement's opening, Part 1 and Part 3, the page the
 * "I Agree with Terms & Conditions" box links to. Part 2, the Privacy Policy, has its own
 * page at /privacy; the line under the title and the contents link to it. The complete text
 * stays at /agreement. `?text=en` shows the governing English.
 */
export default async function TermsPage({
  searchParams,
}: {
  searchParams: Promise<{ text?: string | string[] }>;
}) {
  const { text } = await searchParams;
  const { t, locale } = await getTranslator();
  const lang = shownAgreementLocale(locale, text);
  // In the language of the text: the reader's own, or English.
  const title = (lang === locale ? t : createTranslator("en"))("terms.title");
  // A reader of the English text goes on to the English Privacy Policy.
  const privacy = text === "en" && locale !== "en" ? `${PRIVACY_PATH}?text=en` : PRIVACY_PATH;
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={agreementDocument(lang)}
      lang={lang}
      path={TERMS_PATH}
      hasTranslation={agreementTextFor(locale) !== null}
      earlier={await earlierAgreementVersions()}
      version={AGREEMENT_VERSION}
      effectiveDate={AGREEMENT_EFFECTIVE_DATE}
      title={title}
      partIds={TERMS_PART_IDS}
      showOpening
      companion={{ sentence: t("terms.includesPrivacy"), href: privacy }}
      partLinks={Object.fromEntries(PRIVACY_PART_IDS.map((id) => [id, privacy]))}
    />
  );
}
