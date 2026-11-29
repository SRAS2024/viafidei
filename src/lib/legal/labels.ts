import type { AgreementConsentLabels } from "@/components/legal/AgreementConsent";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The clickwrap's words in the reader's language. */
export function agreementConsentLabels(
  t: T,
  opts: { newTab?: boolean } = {},
): AgreementConsentLabels {
  return {
    legend: t("agreement.title"),
    keyPoints: t("agreement.keyPoints"),
    points: [
      t("agreement.point.arbitration"),
      t("agreement.point.notOfficial"),
      t("agreement.point.gifts"),
      t("agreement.point.notSold"),
      t("agreement.point.illegalUse"),
    ],
    read: opts.newTab === false ? t("agreement.read") : t("agreement.readNewTab"),
    agreement: t("agreement.check.agreement"),
    faith: t("agreement.check.faith"),
    englishGoverns: t("agreement.englishGoverns"),
    missing: t("agreement.missing"),
  };
}
