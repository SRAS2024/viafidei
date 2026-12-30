import { formatEmailCode } from "@/lib/auth/email-code-format";
import { fill } from "@/lib/i18n/fill";
import { dateInWords, dayInWords } from "@/lib/i18n/months";

import {
  copyrightNotice,
  resolveEmailLocale,
  translateEmail,
  type EmailLocale,
} from "./translations";
import { escapeHtml, renderEmail, type EmailBlock } from "./layout";

export { escapeHtml };

export const SITE_NAME = "Via Fidei";
export const SITE_URL_DEFAULT = "https://etviafidei.com";

export type RenderedEmail = {
  subject: string;
  textBody: string;
  htmlBody: string;
};

type AccountEmailParts = {
  locale: EmailLocale;
  subject: string;
  preheader: string;
  heading: string;
  paragraphs: string[];
  cta: { label: string; url: string };
  /** A one-time code shown under the button, with the line that introduces it. */
  code?: { label: string; code: string };
  /** One line of small print, or several, each its own paragraph. */
  fineprint: string | string[];
  siteUrl: string;
  appBadges: boolean | undefined;
};

/**
 * Account emails (welcome, password reset, verification) share one shape: a
 * heading, a few lines, one button, a line of small print. The button is the
 * only place the link appears in the HTML — showing the same URL twice in two
 * formats is a known spam signal — while the plain-text copy spells it out for
 * anyone who prefers to paste it. The emails that verify an address also carry
 * the six-digit code under the button, for a reader who verifies on another
 * device (src/lib/auth/email-code.ts).
 */
function renderAccountEmail(parts: AccountEmailParts): RenderedEmail {
  const fineprint = Array.isArray(parts.fineprint) ? parts.fineprint : [parts.fineprint];
  const blocks: EmailBlock[] = [
    { type: "heading", text: parts.heading },
    ...parts.paragraphs.map((text): EmailBlock => ({ type: "paragraph", text })),
    { type: "button", label: parts.cta.label, url: parts.cta.url },
    ...(parts.code
      ? [{ type: "code", label: parts.code.label, code: parts.code.code } as EmailBlock]
      : []),
    ...fineprint.map((text): EmailBlock => ({ type: "fineprint", text })),
  ];
  const { htmlBody, textBody } = renderEmail({
    locale: parts.locale,
    title: parts.subject,
    preheader: parts.preheader,
    blocks,
    // Centered at the foot: the site's address, then the copyright notice.
    footer: {
      link: { url: parts.siteUrl, label: new URL(parts.siteUrl).host },
      copyright: copyrightNotice(parts.locale),
    },
    siteUrl: parts.siteUrl,
    appBadges: parts.appBadges,
  });
  return { subject: parts.subject, htmlBody, textBody };
}

/**
 * When a link and its code stop working, as the reader writes a day and a time: "January 1,
 * 2099 at 12:00 AM UTC", "1er janvier 2099 à 00:00 UTC", "1 Ianuarii 2099, 00:00 UTC".
 */
function momentInWords(at: Date, emailLocale: EmailLocale): string {
  const locale = resolveEmailLocale(emailLocale);
  const text =
    locale === "la"
      ? `${dayInWords(at, locale, { timeZone: "UTC" })}, ${at.toISOString().slice(11, 16)}`
      : dateInWords(at, locale, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });
  return `${text} UTC`;
}

export type WelcomeEmailParams = {
  firstName: string;
  fullName: string;
  siteUrl: string;
  locale: EmailLocale;
  /**
   * Verification URL embedded in the welcome email's CTA button. This
   * combines what used to be two separate emails (welcome + verify) into
   * a single onboarding message — the user sees one email after sign-up
   * with a "Verify email" button instead of two near-duplicate
   * messages arriving back-to-back.
   */
  verifyUrl: string;
  /** The six digits sent with the link (shown "123 456" under the button). */
  code: string;
  /** When the link and the code stop working (24 hours after sign-up). */
  expiresAt: Date;
  /** Whether the store badges close it (showAppBadges in ./app-badges.ts). */
  appBadges?: boolean;
};

export function renderWelcomeEmail(params: WelcomeEmailParams): RenderedEmail {
  const t = translateEmail(params.locale);
  return renderAccountEmail({
    locale: params.locale,
    subject: t.welcome_subject,
    preheader: t.welcome_intro,
    heading: t.welcome_heading,
    paragraphs: [
      t.welcome_intro,
      fill(t.welcome_required, { name: params.fullName }, params.locale),
      t.verify_select,
    ],
    // The CTA is the email-verification link: the part of onboarding that
    // actually needs a click, so one email does the work of two. The code under
    // it does the same from another device.
    cta: { label: t.verify_cta, url: params.verifyUrl },
    code: { label: t.code_lead, code: formatEmailCode(params.code) },
    fineprint: [
      fill(
        t.code_expires,
        { expiresAt: momentInWords(params.expiresAt, params.locale) },
        params.locale,
      ),
      t.welcome_fineprint,
    ],
    siteUrl: params.siteUrl,
    appBadges: params.appBadges,
  });
}

export type PasswordResetParams = {
  firstName: string;
  fullName: string;
  resetUrl: string;
  expiresAt: Date;
  siteUrl: string;
  locale: EmailLocale;
  /** Whether the store badges close it (showAppBadges in ./app-badges.ts). */
  appBadges?: boolean;
};

export function renderPasswordResetEmail(params: PasswordResetParams): RenderedEmail {
  const t = translateEmail(params.locale);
  return renderAccountEmail({
    locale: params.locale,
    subject: t.reset_subject,
    preheader: t.reset_intro,
    heading: t.reset_heading,
    // The 15-minute validity is in the body copy; the small print only says
    // what to do if the reader never asked for a reset.
    paragraphs: [t.reset_intro, t.reset_body],
    cta: {
      label: fill(t.reset_cta, { name: params.fullName }, params.locale),
      url: params.resetUrl,
    },
    fineprint: t.reset_fineprint,
    siteUrl: params.siteUrl,
    appBadges: params.appBadges,
  });
}

export type EmailVerificationParams = {
  firstName: string;
  fullName: string;
  verifyUrl: string;
  /** The six digits sent with the link (shown "123 456" under the button). */
  code: string;
  expiresAt: Date;
  siteUrl: string;
  locale: EmailLocale;
  /** Whether the store badges close it (showAppBadges in ./app-badges.ts). */
  appBadges?: boolean;
};

export function renderEmailVerificationEmail(params: EmailVerificationParams): RenderedEmail {
  const t = translateEmail(params.locale);
  return renderAccountEmail({
    locale: params.locale,
    subject: t.verify_subject,
    preheader: t.verify_body,
    heading: t.verify_heading,
    paragraphs: [fill(t.verify_intro, { name: params.fullName }, params.locale), t.verify_select],
    cta: { label: t.verify_cta, url: params.verifyUrl },
    code: { label: t.code_lead, code: formatEmailCode(params.code) },
    fineprint: fill(
      t.verify_fineprint,
      { expiresAt: momentInWords(params.expiresAt, params.locale) },
      params.locale,
    ),
    siteUrl: params.siteUrl,
    appBadges: params.appBadges,
  });
}
