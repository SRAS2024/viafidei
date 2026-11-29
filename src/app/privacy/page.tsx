import { AgreementPage } from "@/components/legal/AgreementPage";
import { getTranslator } from "@/lib/i18n/server";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
  agreementTextFor,
  shownAgreementLocale,
} from "@/lib/legal/agreement";

export const metadata = {
  title: "Privacy Policy",
  description: "How Via Fidei handles your information: Part 2 of the Via Fidei Agreement.",
  alternates: { canonical: "/privacy" },
};

/**
 * The Privacy Policy: Part 2 of the Via Fidei Agreement, at the address the app stores
 * and older links use. The whole Agreement is at /agreement (/agreement#privacy-policy
 * is this same part there).
 */
export default async function PrivacyPolicyPage({
  searchParams,
}: {
  searchParams: Promise<{ text?: string | string[] }>;
}) {
  const { text } = await searchParams;
  const { t, locale } = await getTranslator();
  const lang = shownAgreementLocale(locale, text);
  const doc = agreementDocument(lang);
  const part = doc.parts.find((p) => p.id === "privacy-policy");
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={doc}
      lang={lang}
      path="/privacy"
      hasTranslation={agreementTextFor(locale) !== null}
      version={AGREEMENT_VERSION}
      effectiveDate={AGREEMENT_EFFECTIVE_DATE}
      title={part?.name ?? "Privacy Policy"}
      partIds={["privacy-policy"]}
    />
  );
}
