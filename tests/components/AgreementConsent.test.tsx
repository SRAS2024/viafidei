/**
 * @vitest-environment jsdom
 */
/**
 * The one control, "I Agree with Terms & Conditions", in every site language: the sign-up
 * form and the acceptance page both draw it from here. A screen reader meets the box, named
 * with the whole sentence, then the link, which stands where the language's grammar puts it.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { afterEach, describe, expect, it } from "vitest";

import { AgreementConsent, useAgreementConsent } from "@/components/legal/AgreementConsent";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { agreementConsentLabels } from "@/lib/legal/labels";

/** The box's exact name, from the design (the apps speak the same sentence). */
const NAMES: Record<Locale, string> = {
  en: "I Agree with Terms & Conditions",
  es: "Acepto los Términos y condiciones",
  fr: "J’accepte les Conditions générales",
  it: "Accetto i Termini e condizioni",
  de: "Ich stimme den Allgemeinen Geschäftsbedingungen zu",
  pt: "Concordo com os Termos e Condições",
  pl: "Akceptuję Regulamin",
  la: "Legibus et condicionibus assentior",
  tl: "Sumasang-ayon ako sa Mga Tuntunin at Kundisyon",
  vi: "Tôi đồng ý với Điều khoản và Điều kiện",
  ko: "약관에 동의합니다",
  zh: "我同意条款和条件",
};

function Form({ locale, missing = false }: { locale: Locale; missing?: boolean }) {
  const consent = useAgreementConsent(missing);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        consent.check();
      }}
    >
      <AgreementConsent
        labels={agreementConsentLabels(createTranslator(locale))}
        version="2027-02-01"
        sha256="abc"
        consent={consent}
      />
      <button type="submit">Go</button>
    </form>
  );
}

afterEach(cleanup);

describe.each(SUPPORTED_LOCALES)("the control in %s", (locale) => {
  const t = createTranslator(locale);

  it("is one empty box named with the exact sentence, then its link", async () => {
    const { container } = render(<Form locale={locale} />);
    const box = screen.getByRole("checkbox");
    expect(box).toHaveAccessibleName(NAMES[locale]);
    expect(box).not.toBeChecked();
    expect(box).not.toHaveAccessibleDescription();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/terms");
    expect(link).toHaveAttribute("target", "_blank");
    const inLink = link.childNodes[0]!.textContent!;
    expect(NAMES[locale]).toContain(inLink);
    expect(link).toHaveAccessibleName(`${inLink} ${t("common.opensInNewTab")}`);
    // What is seen is the same sentence, in the same order.
    const seen = container.querySelector("label")!.cloneNode(true) as HTMLElement;
    seen.querySelectorAll(".sr-only").forEach((el) => el.remove());
    expect(seen.textContent).toBe(NAMES[locale]);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("says why under the box when it is left empty, and takes it back once checked", () => {
    render(<Form locale={locale} />);
    const box = screen.getByRole("checkbox");
    fireEvent.submit(document.querySelector("form")!);
    expect(screen.getByRole("alert").textContent).toBe(t("terms.missing"));
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription(t("terms.missing"));
    expect(box).toHaveAccessibleName(NAMES[locale]);
    fireEvent.click(box);
    expect(box).toBeChecked();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the control sent back by the server", () => {
  it("opens with its message, for a post made without JavaScript", () => {
    render(<Form locale="en" missing />);
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Check this box to continue.");
  });

  it("is a plain form field, so it works without JavaScript", () => {
    render(<Form locale="en" />);
    const sent = () => [...new FormData(document.querySelector("form")!).entries()];
    expect(sent()).toEqual([
      ["agreementVersion", "2027-02-01"],
      ["agreementSha256", "abc"],
    ]);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(sent()).toContainEqual(["terms", "on"]);
  });
});
