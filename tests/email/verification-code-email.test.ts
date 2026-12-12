/**
 * The emails that verify an address carry both ways to do it (owner, 2026-12-05): the
 * "Verify email" button (the link) and, under it, "Or enter this code: 123 456", in the
 * member's language and the shared Via Fidei design.
 */
import { describe, expect, it } from "vitest";

import { renderEmailVerificationEmail, renderWelcomeEmail } from "@/lib/email/templates";
import { translateEmail } from "@/lib/email/translations";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const SITE = "https://etviafidei.com";
const URL_ = `${SITE}/verify-email?token=tkn`;
const EXPIRES = new Date("2099-01-01T12:00:00Z");
const common = { firstName: "Emma", fullName: "Emma Dawson", siteUrl: SITE } as const;

const welcome = (locale: (typeof SUPPORTED_LOCALES)[number]) =>
  renderWelcomeEmail({ ...common, locale, verifyUrl: URL_, code: "042917", expiresAt: EXPIRES });
const verification = (locale: (typeof SUPPORTED_LOCALES)[number]) =>
  renderEmailVerificationEmail({
    ...common,
    locale,
    verifyUrl: URL_,
    code: "042917",
    expiresAt: EXPIRES,
  });

describe("the verification emails in English", () => {
  for (const [name, render] of [
    ["welcome (sign-up)", welcome],
    ["verification (Resend)", verification],
  ] as const) {
    it(`${name}: a "Verify email" button, then "Or enter this code in Via Fidei: 042 917"`, () => {
      const out = render("en");
      expect(out.textBody).toContain(`Verify email: ${URL_}`);
      expect(out.textBody).toContain("Or enter this code in Via Fidei: 042 917");
      expect(out.textBody.indexOf("Verify email:")).toBeLessThan(
        out.textBody.indexOf("Or enter this code"),
      );
      expect(out.textBody).toContain("To verify your email address, select “Verify email” below.");
      expect(out.textBody).toMatch(/This link and code expire on January 1, 2099 .*UTC\./);
      expect(out.htmlBody).toContain(">Verify email<");
      expect(out.htmlBody).toContain(">Or enter this code in Via Fidei:</p>");
      expect(out.htmlBody).toContain(">042 917</td>");
      // The link appears once in the HTML (the button), as before.
      expect(out.htmlBody.split(`href="${URL_.replace(/&/g, "&amp;")}"`)).toHaveLength(2);
    });
  }

  it("keeps the owner's required welcome words", () => {
    const out = welcome("en");
    expect(out.subject).toBe("Welcome!");
    expect(out.textBody).toContain("Welcome, Emma Dawson. Account creation successful.");
  });
});

describe("the verification emails in every language", () => {
  it.each([...SUPPORTED_LOCALES])(
    "%s: the button, the code and its line, nothing left unfilled",
    (locale) => {
      const t = translateEmail(locale);
      for (const out of [welcome(locale), verification(locale)]) {
        expect(out.textBody, locale).toContain(`${t.verify_cta}: ${URL_}`);
        expect(out.textBody, locale).toContain(`${t.code_lead} 042 917`);
        expect(out.htmlBody, locale).toContain("042 917");
        expect(out.textBody, locale).toContain(t.verify_select);
        expect(out.htmlBody, locale).not.toMatch(/\{[a-zA-Z]+\}/);
        expect(out.textBody, locale).not.toMatch(/\{[a-zA-Z]+\}/);
        // The line before the button names the button as it reads.
        expect(t.verify_select, locale).toContain(t.verify_cta);
        if (locale !== "en") {
          expect(out.textBody, locale).not.toContain("Or enter this code");
        }
      }
    },
  );

  it("says the button's name the same way everywhere it is named", () => {
    expect(translateEmail("en").verify_cta).toBe("Verify email");
    const labels = SUPPORTED_LOCALES.map((l) => translateEmail(l).verify_cta);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
