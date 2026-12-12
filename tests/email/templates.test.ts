import { describe, expect, it } from "vitest";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderWelcomeEmail,
  SITE_NAME,
  escapeHtml,
} from "@/lib/email/templates";
import { translateEmail } from "@/lib/email/translations";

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
    expect(out.htmlBody).toContain("Te damos la bienvenida a Via Fidei");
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

  it.each([
    ["en", "2099-01-01T12:00:00Z", "expire on January 1, 2099 at 12:00"],
    ["fr", "2099-01-01T12:00:00Z", "expirent le 1er janvier 2099 à 12:00"],
    ["pt", "2099-01-01T12:00:00Z", "expiram em 1º de janeiro de 2099 às 12:00"],
    ["la", "2099-01-01T12:00:00Z", "die 1 Ianuarii 2099, 12:00 UTC exspirant"],
    // Italian joins its article to a day said with a vowel first.
    ["it", "2099-01-08T12:00:00Z", "scadono l’8 gennaio 2099"],
    ["it", "2099-01-11T12:00:00Z", "scadono l’11 gennaio 2099"],
    ["it", "2099-01-01T12:00:00Z", "scadono il 1º gennaio 2099"],
    ["it", "2099-01-18T12:00:00Z", "scadono il 18 gennaio 2099"],
  ] as const)(
    "writes when the link and the code stop working as a date in %s (%s)",
    (locale, expiresAt, sentence) => {
      const common = {
        firstName: "Pio",
        fullName: "Pio Pietrelcina",
        verifyUrl: "https://etviafidei.com/verify-email?token=a",
        code: "042917",
        expiresAt: new Date(expiresAt),
        siteUrl: "https://etviafidei.com",
        locale,
      };
      for (const out of [renderEmailVerificationEmail(common), renderWelcomeEmail(common)]) {
        // The engine writes the space before "PM" in its own way.
        expect(out.textBody.replace(/\s/gu, " ")).toContain(sentence);
        expect(out.textBody).toContain("UTC");
      }
    },
  );

  it("puts a member's name in exactly as they wrote it", () => {
    const name = "Ana $& {name} $1";
    for (const locale of LOCALES) {
      const common = { firstName: "Ana", fullName: name, expiresAt: FUTURE, locale };
      const siteUrl = "https://etviafidei.com";
      const verify = { ...common, siteUrl, verifyUrl: `${siteUrl}/verify-email`, code: "042917" };
      const bodies = [
        renderWelcomeEmail(verify),
        renderEmailVerificationEmail(verify),
        renderPasswordResetEmail({ ...common, siteUrl, resetUrl: `${siteUrl}/reset-password` }),
      ];
      for (const out of bodies) expect(out.textBody, locale).toContain(name);
    }
  });

  it("uses no long dash, names its button in quotation marks, and has one form of address", () => {
    const QUOTES: Partial<Record<(typeof LOCALES)[number], [string, string]>> = {
      es: ["«", "»"],
      fr: ["«\u00a0", "\u00a0»"],
      it: ["«", "»"],
      la: ["«", "»"],
      de: ["„", "“"],
      pl: ["„", "”"],
      ko: ["‘", "’"],
    };
    for (const locale of LOCALES) {
      const words = translateEmail(locale);
      for (const [key, text] of Object.entries(words)) {
        expect(text, `${locale} ${key}`).not.toMatch(/[—–]/);
      }
      const [open, close] = QUOTES[locale] ?? ["“", "”"];
      expect(words.verify_select, locale).toContain(`${open}${words.verify_cta}${close}`);
    }
    // The site says "Sie" to its German readers, and so do its emails.
    const german = Object.values(translateEmail("de")).join("\n");
    expect(german).not.toMatch(/\b(?:du|dir|dich|deine?[rmns]?|wähle|gib|setze|verwende)\b/iu);
    // The welcome is said to everybody, not to a man.
    expect(translateEmail("es").welcome_heading).toBe("Te damos la bienvenida a Via Fidei");
    expect(translateEmail("it").welcome_heading).toBe("Ti diamo il benvenuto in Via Fidei");
    expect(translateEmail("pt").welcome_heading).toBe("Boas-vindas ao Via Fidei");
  });
});

describe("escapeHtml", () => {
  it("escapes the five XML special characters", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });
});
