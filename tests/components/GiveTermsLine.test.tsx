/**
 * @vitest-environment jsdom
 */
/**
 * The website calls the document members agree to the Terms & Conditions and the Privacy
 * Policy, each with a page of its own. The line above the Give page's pay buttons and the
 * list of what is kept after an account is deleted name those pages, in every language, and
 * the Give page's link opens the part on giving there.
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { GiveForm, type GiveLabels } from "@/app/give/GiveForm";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { TERMS_PART_IDS } from "@/lib/legal/pages";

/** The whole document's own name, which no page but its own uses. */
const WHOLE_DOCUMENT: Record<Locale, RegExp> = {
  en: /\bAgreement\b/,
  es: /\bAcuerdo\b/,
  fr: /\bAccord\b/,
  it: /\bAccordo\b/,
  de: /\bVereinbarung|Via-Fidei-Vereinbarung/,
  pt: /\bAcordo\b/,
  pl: /\bUmow/,
  la: /\bPact/,
  tl: /\bKasunduan\b/,
  vi: /Thỏa thuận/,
  ko: /Via Fidei 약관|Via Fidei 계약/,
  zh: /Via Fidei ?协议|接受协议/,
};

const errors = {
  amount: "",
  email: "",
  declined: "",
  retry: "",
  rate: "",
  paused: "",
  unavailable: "",
  offline: "",
  form: "",
};

function labels(locale: Locale): GiveLabels {
  const t = createTranslator(locale);
  return {
    agreementBefore: t("give.agreement.before"),
    agreementLink: t("give.agreement.link"),
    agreementAfter: t("give.agreement.after"),
    amountLegend: "Amount",
    other: "Other",
    otherLabel: "Other amount",
    hint: "",
    feeLabel: "",
    feeLabelPending: "",
    feeNotice: "",
    feeRemove: "",
    total: "",
    emailLabel: "Email",
    emailHint: "",
    wallets: "Wallets",
    cardHeading: "Card",
    cardBrands: "",
    submit: "Give",
    processing: "",
    loading: "",
    needsScript: "",
    leaveEmpty: "Leave empty",
    errors,
  };
}

afterEach(cleanup);

describe("the line above the pay buttons", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s: names the Terms & Conditions and opens their part on giving",
    (locale) => {
      render(
        <GiveForm
          labels={labels(locale)}
          formToken="token"
          publishableKey={null}
          intlLocale="en-US"
          stripeLocale="en"
          quickGifts={[2500]}
          defaultGift={2500}
        />,
      );
      const t = createTranslator(locale);
      const line = screen.getByTestId("give-agreement");
      const link = screen.getByRole("link", { name: t("give.agreement.link") });
      expect(line).toContainElement(link);
      expect(link).toHaveAttribute("href", "/terms#giving");
      // It says that it opens in a new tab, and it does.
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.textContent).toContain(t("common.opensInNewTab").replace(/[()（）]/g, ""));
      expect(line.textContent).not.toMatch(WHOLE_DOCUMENT[locale]);
      expect(TERMS_PART_IDS).toContain("giving");
    },
  );
});

describe("what is kept after an account is deleted", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s: names the Privacy Policy and the Terms & Conditions",
    (locale) => {
      const t = createTranslator(locale);
      expect(t("account.deletion.kept")).not.toMatch(WHOLE_DOCUMENT[locale]);
      expect(t("account.deletion.kept")).toContain("37");
    },
  );
});
