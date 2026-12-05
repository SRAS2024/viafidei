import { describe, expect, it } from "vitest";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderWelcomeEmail,
  SITE_NAME,
  escapeHtml,
} from "@/lib/email/templates";

const FUTURE = new Date("2099-01-01T00:00:00Z");

describe("renderWelcomeEmail", () => {
  it("uses the required subject 'Welcome!' and required body wording", () => {
    const out = renderWelcomeEmail({
      firstName: "Maria",
      fullName: "Maria Goretti",
      siteUrl: "https://etviafidei.com",
      verifyUrl: "https://etviafidei.com/verify-email?token=abc",
      code: "042917",
      expiresAt: FUTURE,
      locale: "en",
    });
    expect(out.subject).toBe("Welcome!");
    expect(out.textBody).toContain("Welcome, Maria Goretti. Account creation successful.");
    expect(out.htmlBody).toContain("Welcome, Maria Goretti. Account creation successful.");
    // Welcome email now carries the verify link as its CTA — there is
    // no longer a separate verification email.
    expect(out.htmlBody).toContain("https://etviafidei.com/verify-email?token=abc");
    expect(out.textBody).toContain("https://etviafidei.com/verify-email?token=abc");
  });

  it("includes the brand name and site URL link", () => {
    const out = renderWelcomeEmail({
      firstName: "Maria",
      fullName: "Maria Goretti",
      siteUrl: "https://etviafidei.com",
      verifyUrl: "https://etviafidei.com/verify-email?token=abc",
      code: "042917",
      expiresAt: FUTURE,
      locale: "en",
    });
    expect(out.htmlBody).toContain(SITE_NAME);
    expect(out.htmlBody).toContain("https://etviafidei.com");
    expect(out.textBody).toContain("https://etviafidei.com");
  });

  it("includes both HTML and text bodies", () => {
    const out = renderWelcomeEmail({
      firstName: "Pio",
      fullName: "Pio Pietrelcina",
      siteUrl: "https://etviafidei.com",
      verifyUrl: "https://etviafidei.com/verify-email?token=abc",
      code: "042917",
      expiresAt: FUTURE,
      locale: "en",
    });
    expect(out.htmlBody).toMatch(/<html/i);
    expect(out.textBody.length).toBeGreaterThan(0);
    expect(out.textBody).not.toMatch(/<html/i);
  });

  it("escapes HTML in the user's name", () => {
    const out = renderWelcomeEmail({
      firstName: "<script>",
      fullName: "<script>alert(1)</script>",
      siteUrl: "https://etviafidei.com",
      verifyUrl: "https://etviafidei.com/verify-email?token=abc",
      code: "042917",
      expiresAt: FUTURE,
      locale: "en",
    });
    expect(out.htmlBody).not.toContain("<script>alert(1)</script>");
    expect(out.htmlBody).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("falls back to English when locale is unsupported", () => {
    const out = renderWelcomeEmail({
      firstName: "Maria",
      fullName: "Maria Goretti",
      siteUrl: "https://etviafidei.com",
      verifyUrl: "https://etviafidei.com/verify-email?token=abc",
      code: "042917",
      expiresAt: FUTURE,
      // @ts-expect-error - simulate runtime mistake
      locale: "klingon",
    });
    expect(out.subject).toBe("Welcome!");
    expect(out.htmlBody).toContain("Welcome, Maria Goretti. Account creation successful.");
  });

  it("renders the whole welcome in Spanish for a Spanish-speaking member", () => {
    const out = renderWelcomeEmail({
      firstName: "Maria",
      fullName: "María Goretti",
      siteUrl: "https://etviafidei.com",
      verifyUrl: "https://etviafidei.com/verify-email?token=abc",
      code: "042917",
      expiresAt: FUTURE,
      locale: "es",
    });
    expect(out.subject).not.toBe("Welcome!");
    expect(out.htmlBody).toContain("Bienvenido a Via Fidei");
    expect(out.htmlBody).toContain("María Goretti");
    expect(out.htmlBody).not.toContain("Account creation successful");
  });
});

describe("renderPasswordResetEmail", () => {
  it("uses a descriptive reset subject, mentions the 15-minute TTL, and includes the reset URL in both bodies", () => {
    const url = "https://etviafidei.com/reset-password?token=abc";
    const out = renderPasswordResetEmail({
      firstName: "Pio",
      fullName: "Pio Pietrelcina",
      resetUrl: url,
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      locale: "en",
    });
    expect(out.subject).toBe("Password Reset");
    expect(out.textBody).toContain("15 minutes");
    expect(out.htmlBody).toContain("15 minutes");
    expect(out.textBody).toContain(url);
    expect(out.htmlBody).toContain(url);
  });

  it("uses 'Reset password for [User Name]' as the link text", () => {
    const url = "https://etviafidei.com/reset-password?token=abc";
    const out = renderPasswordResetEmail({
      firstName: "Pio",
      fullName: "Pio Pietrelcina",
      resetUrl: url,
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      locale: "en",
    });
    expect(out.htmlBody).toContain("Reset password for Pio Pietrelcina");
    expect(out.textBody).toContain("Reset password for Pio Pietrelcina");
  });

  it("html-escapes URLs that contain unsafe characters", () => {
    const url = "https://etviafidei.com/reset-password?token=a&b=<x>";
    const out = renderPasswordResetEmail({
      firstName: "Pio",
      fullName: "Pio Pietrelcina",
      resetUrl: url,
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      locale: "en",
    });
    expect(out.htmlBody).not.toContain("<x>");
    expect(out.htmlBody).toContain("&lt;x&gt;");
    expect(out.textBody).toContain(url);
  });

  it("escapes HTML in the user's name", () => {
    const out = renderPasswordResetEmail({
      firstName: "<x>",
      fullName: "<script>alert(1)</script>",
      resetUrl: "https://etviafidei.com/reset-password?token=a",
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      locale: "en",
    });
    expect(out.htmlBody).not.toContain("<script>alert(1)</script>");
    expect(out.htmlBody).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

describe("renderEmailVerificationEmail", () => {
  it("contains the verification URL in both bodies", () => {
    const url = "https://etviafidei.com/verify-email?token=abc";
    const out = renderEmailVerificationEmail({
      firstName: "Pio",
      fullName: "Pio Pietrelcina",
      verifyUrl: url,
      code: "042917",
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      locale: "en",
    });
    expect(out.subject).toBe("Email Verification");
    expect(out.textBody).toContain(url);
    expect(out.htmlBody).toContain(url);
  });

  it("uses the saved language for the email body", () => {
    const url = "https://etviafidei.com/verify-email?token=abc";
    const out = renderEmailVerificationEmail({
      firstName: "Maria",
      fullName: "Maria Goretti",
      verifyUrl: url,
      code: "042917",
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      locale: "fr",
    });
    expect(out.htmlBody).toContain("Vérifiez votre e-mail");
  });

  it("falls back to English for unsupported locales", () => {
    const url = "https://etviafidei.com/verify-email?token=abc";
    const out = renderEmailVerificationEmail({
      firstName: "Maria",
      fullName: "Maria Goretti",
      verifyUrl: url,
      code: "042917",
      expiresAt: FUTURE,
      siteUrl: "https://etviafidei.com",
      // @ts-expect-error - simulate runtime mistake
      locale: "klingon",
    });
    expect(out.htmlBody).toMatch(/Verify your Via Fidei email/);
  });
});

describe("account emails in every language", () => {
  const LOCALES = ["en", "es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"] as const;

  it("never leaves a {placeholder} unfilled", () => {
    for (const locale of LOCALES) {
      const common = {
        firstName: "Pio",
        fullName: "Pio Pietrelcina",
        siteUrl: "https://etviafidei.com",
        locale,
      };
      const bodies = [
        renderWelcomeEmail({
          ...common,
          verifyUrl: "https://etviafidei.com/verify-email?token=a",
          code: "042917",
          expiresAt: FUTURE,
        }),
        renderPasswordResetEmail({
          ...common,
          resetUrl: "https://etviafidei.com/reset-password?token=a",
          expiresAt: FUTURE,
        }),
        renderEmailVerificationEmail({
          ...common,
          verifyUrl: "https://etviafidei.com/verify-email?token=a",
          code: "042917",
          expiresAt: FUTURE,
        }),
      ];
      for (const out of bodies) {
        expect(out.htmlBody, locale).not.toMatch(/\{[a-zA-Z]+\}/);
        expect(out.textBody, locale).not.toMatch(/\{[a-zA-Z]+\}/);
        expect(out.subject.length, locale).toBeGreaterThan(0);
      }
    }
  });

  it("names the 15-minute validity of a reset link in every language", () => {
    for (const locale of LOCALES) {
      const out = renderPasswordResetEmail({
        firstName: "Pio",
        fullName: "Pio Pietrelcina",
        resetUrl: "https://etviafidei.com/reset-password?token=a",
        expiresAt: FUTURE,
        siteUrl: "https://etviafidei.com",
        locale,
      });
      expect(out.textBody, locale).toMatch(/15/);
    }
  });

  it("writes the verification expiry as a date in the reader's language", () => {
    const out = renderEmailVerificationEmail({
      firstName: "Pio",
      fullName: "Pio Pietrelcina",
      verifyUrl: "https://etviafidei.com/verify-email?token=a",
      code: "042917",
      expiresAt: new Date("2099-01-01T12:00:00Z"),
      siteUrl: "https://etviafidei.com",
      locale: "fr",
    });
    expect(out.textBody).toContain("1 janvier 2099");
    expect(out.textBody).toContain("UTC");
  });
});

describe("escapeHtml", () => {
  it("escapes the five XML special characters", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });
});
