import { describe, expect, it } from "vitest";
import { renderAdminEmail } from "@/lib/email/admin-templates";
import { GIVE_URL, SUPPORT_LINK_LABELS, escapeHtml } from "@/lib/email/layout";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderWelcomeEmail,
} from "@/lib/email/templates";
import { renderThankYouEmail } from "@/lib/email/thank-you";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

// Every Via Fidei email closes with one discreet "Support our mission" link to
// https://etviafidei.com/give, in the language the email is written in, in the HTML and
// the plain-text copy (owner, 2026-11-28).

const site = "https://etviafidei.com";
const counts = {
  prayers: 1028,
  litanies: 24,
  devotions: 106,
  novenas: 104,
  saints: 3752,
  apparitions: 52,
  marianTitles: 61,
  doctors: 38,
  popes: 265,
  parishes: 271768,
  spiritualLife: 55,
  guides: 103,
  liturgy: 145,
  rites: 36,
  history: 1427,
  churchDocuments: 268,
};
const when = new Date("2026-11-28T12:00:00Z");

function expectLink(email: { htmlBody: string; textBody: string }, locale: string) {
  const label = SUPPORT_LINK_LABELS[locale]!;
  expect(email.htmlBody, locale).toContain(
    `<a href="${GIVE_URL}" target="_blank" style="color:#1f3a8a;text-decoration:underline;">${escapeHtml(label)}</a>`,
  );
  expect(email.htmlBody.split(`href="${GIVE_URL}"`)).toHaveLength(2);
  expect(email.textBody, locale).toContain(`${label}: ${GIVE_URL}`);
}

describe("the Support our mission link", () => {
  it("has a label in all 12 languages, each its own", () => {
    expect(Object.keys(SUPPORT_LINK_LABELS).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    const labels = Object.values(SUPPORT_LINK_LABELS);
    expect(new Set(labels).size).toBe(labels.length);
    expect(GIVE_URL).toBe("https://etviafidei.com/give");
  });

  it.each([...SUPPORTED_LOCALES])("closes every member email in %s", (locale) => {
    const common = { firstName: "Emma", fullName: "Emma Dawson", siteUrl: site, locale };
    expectLink(
      renderWelcomeEmail({
        ...common,
        verifyUrl: `${site}/verify-email?t=x`,
        code: "042917",
        expiresAt: when,
      }),
      locale,
    );
    expectLink(
      renderPasswordResetEmail({
        ...common,
        resetUrl: `${site}/reset-password?t=x`,
        expiresAt: when,
      }),
      locale,
    );
    expectLink(
      renderEmailVerificationEmail({
        ...common,
        verifyUrl: `${site}/verify-email?t=x`,
        code: "042917",
        expiresAt: when,
      }),
      locale,
    );
    const thanks = renderThankYouEmail({ language: locale, counts, siteUrl: site });
    expectLink(thanks, thanks.locale);
  });

  it("closes the owner's operational mail too", () => {
    expectLink(
      renderAdminEmail({ subject: "Critical Failure", heading: "Critical Failure", intro: "x" }),
      "en",
    );
  });
});
