import { AgreementPage } from "@/components/legal/AgreementPage";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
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
export default async function PrivacyPolicyPage() {
  const doc = agreementDocument("en");
  const part = doc.parts.find((p) => p.id === "privacy-policy");
  return (
    <AgreementPage
      doc={doc}
      version={AGREEMENT_VERSION}
      effectiveDate={AGREEMENT_EFFECTIVE_DATE}
      title={part?.name ?? "Privacy Policy"}
      partIds={["privacy-policy"]}
    />
  );
}
