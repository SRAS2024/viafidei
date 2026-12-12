import type { AgreementConsentLabels } from "@/components/legal/AgreementConsent";
import { linkParts } from "@/lib/i18n/link-text";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The one control's words in the reader's language: "I Agree with Terms & Conditions". */
export function agreementConsentLabels(t: T): AgreementConsentLabels {
  const { before, link, after, whole } = linkParts(t("terms.check"));
  return {
    name: whole,
    before,
    link,
    after,
    opensInNewTab: t("common.opensInNewTab"),
    missing: t("terms.missing"),
  };
}
