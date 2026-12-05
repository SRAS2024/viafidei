import type { AgreementConsentLabels } from "@/components/legal/AgreementConsent";

import { agreementKeyPoints } from "./key-points";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The clickwrap's words in the reader's language (the website's: every key point). */
export function agreementConsentLabels(
  t: T,
  opts: { newTab?: boolean } = {},
): AgreementConsentLabels {
  return {
    legend: t("agreement.title"),
    keyPoints: t("agreement.keyPoints"),
    points: agreementKeyPoints(t, "web"),
    read: opts.newTab === false ? t("agreement.read") : t("agreement.readNewTab"),
    agreement: t("agreement.check.agreement"),
    faith: t("agreement.check.faith"),
    englishGoverns: t("agreement.englishGoverns"),
    missing: t("agreement.missing"),
  };
}
