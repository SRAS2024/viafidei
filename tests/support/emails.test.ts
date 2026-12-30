import { describe, expect, it } from "vitest";

import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { fill, SUPPORT_STRINGS } from "@/lib/support/email-strings";
import { renderSupportConfirmation, renderSupportReply } from "@/lib/support/emails";

const NOW = new Date("2026-12-28T12:00:00Z");

describe("Support's emails", () => {
  it("have every string in every language of the site, with the same blanks to fill", () => {
    expect(Object.keys(SUPPORT_STRINGS).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    const blanks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const locale of SUPPORTED_LOCALES) {
      for (const [key, value] of Object.entries(SUPPORT_STRINGS[locale])) {
        const english = SUPPORT_STRINGS.en[key as keyof typeof SUPPORT_STRINGS.en];
        expect(value, `${locale}.${key}`).not.toBe("");
        expect(value, `${locale}.${key}`).not.toContain("\u2014");
        expect(blanks(value), `${locale}.${key}`).toEqual(blanks(english));
      }
    }
    expect(fill("{n} of {total}", { n: 1, total: 2 })).toBe("1 of 2");
  });

  it.each(SUPPORTED_LOCALES)("the %s confirmation names the request in its language", (locale) => {
    const email = renderSupportConfirmation({ code: "V42", locale, memberName: null, now: NOW });
    expect(email.htmlBody).toContain(`lang="${locale === "zh" ? "zh-Hans" : locale}"`);
    expect(email.subject).toContain("V42");
    expect(email.textBody).toContain("V42");
    expect(email.textBody).not.toMatch(/\{\w+\}/);
  });

  it("a reply is in the person's language, escaped, and keeps its subject and number", () => {
    const email = renderSupportReply({
      code: "V7",
      subject: "Una pregunta",
      body: "Hola <script>alert(1)</script>\n\n**Gracias** [enlace](https://etviafidei.com/rosary)",
      locale: "es",
      now: NOW,
    });
    expect(email.subject).toBe("Re: Una pregunta [#V7]");
    expect(email.htmlBody).not.toContain("<script>");
    expect(email.htmlBody).toContain("&lt;script&gt;");
    expect(email.htmlBody).toContain("<strong>Gracias</strong>");
    expect(email.htmlBody).toContain('href="https://etviafidei.com/rosary"');
    expect(email.textBody).toContain("Gracias");
    expect(email.textBody).toContain(fill(SUPPORT_STRINGS.es.replyLine, { n: "V7" }));
  });

  it("a confirmation greets a member by name, and repeats nothing a visitor typed", () => {
    const text = (memberName: string | null) =>
      renderSupportConfirmation({ code: "V1", locale: "en", memberName, now: NOW }).textBody;
    expect(text(null)).toContain("Hello,");
    expect(text("Emma Dawson")).toContain("Hello Emma Dawson,");
  });
});
