import { isProduction } from "@/lib/env";
import { logger } from "@/lib/observability";
import { showAppBadges } from "./app-badges";
import { buildEmailVerificationLink, buildPasswordResetLink, getAppBaseUrl } from "./links";
import { isEmailConfigured, sendTransactionalEmail, type SendEmailResult } from "./resend";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderWelcomeEmail,
  type RenderedEmail,
} from "./templates";
import { resolveEmailLocale, type EmailLocale } from "./translations";

type AccountUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  language?: string | null;
};

function fullNameOf(user: AccountUser): string {
  return `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.email;
}

function localeOf(user: AccountUser): EmailLocale {
  return resolveEmailLocale(user.language);
}

/**
 * Reusable sender used by all account email flows. Centralizes:
 *  - delivery (Resend, or skipped when no provider is configured)
 *  - structured logging
 *  - safe failure semantics (no thrown errors leak to callers)
 */
export async function sendAccountEmail(params: {
  user: AccountUser;
  rendered: RenderedEmail;
  flow: "welcome" | "password_reset" | "email_verification";
}): Promise<SendEmailResult> {
  const result = await sendTransactionalEmail({
    to: params.user.email,
    subject: params.rendered.subject,
    textBody: params.rendered.textBody,
    htmlBody: params.rendered.htmlBody,
  });
  if (!result.ok) {
    // Never log raw bodies/tokens — only the failure reason and userId.
    logger.error(`auth.${params.flow}.email_failed`, {
      userId: params.user.id,
      reason: result.reason,
    });
  } else {
    logger.info(`auth.${params.flow}.email_sent`, {
      userId: params.user.id,
      delivery: result.delivery,
    });
  }
  return result;
}

/**
 * Send the single onboarding email that welcomes the user and embeds the
 * email-verification link as the call-to-action, with the link's six-digit
 * code under it. This replaces the prior two-email flow (welcome + separate
 * verification). It's used immediately after registration, on the website
 * (/api/auth/register) and in the apps (/api/v1/auth/register).
 *
 * The caller passes a freshly issued verification token and its code; the URL
 * is built here so neither place leaks the raw token outside of email
 * delivery. Neither the token nor the code is ever logged in production.
 */
export async function sendWelcomeEmail(params: {
  user: AccountUser;
  token: string;
  code: string;
  expiresAt: Date;
}): Promise<SendEmailResult> {
  const link = buildEmailVerificationLink(params.token);
  const rendered = renderWelcomeEmail({
    firstName: params.user.firstName,
    fullName: fullNameOf(params.user),
    siteUrl: getAppBaseUrl(),
    locale: localeOf(params.user),
    appBadges: await showAppBadges({ userId: params.user.id }),
    verifyUrl: link,
    code: params.code,
    expiresAt: params.expiresAt,
  });
  if (!isProduction() && !isEmailConfigured()) {
    // Dev-only convenience so local QA can click the verify link from
    // the console without setting up Resend.
    logger.warn("auth.welcome.dev_link_logged", {
      userId: params.user.id,
      link,
      expiresAt: params.expiresAt.toISOString(),
    });
  }
  return sendAccountEmail({ user: params.user, rendered, flow: "welcome" });
}

export async function sendPasswordResetEmail(params: {
  user: AccountUser;
  token: string;
  expiresAt: Date;
}): Promise<SendEmailResult> {
  const link = buildPasswordResetLink(params.token);
  const rendered = renderPasswordResetEmail({
    firstName: params.user.firstName,
    fullName: fullNameOf(params.user),
    resetUrl: link,
    expiresAt: params.expiresAt,
    siteUrl: getAppBaseUrl(),
    locale: localeOf(params.user),
    appBadges: await showAppBadges({ userId: params.user.id }),
  });
  if (!isProduction() && !isEmailConfigured()) {
    // Dev-only convenience so local QA can click the link from the console.
    // Production never logs the raw token.
    logger.warn("auth.password_reset.dev_link_logged", {
      userId: params.user.id,
      link,
      expiresAt: params.expiresAt.toISOString(),
    });
  }
  return sendAccountEmail({ user: params.user, rendered, flow: "password_reset" });
}

/**
 * The verification email ("Resend verification email" on the website, POST
 * /api/v1/auth/resend-verification in the apps): the "Verify email" button and
 * the six-digit code of a freshly issued link.
 */
export async function sendEmailVerificationEmail(params: {
  user: AccountUser;
  token: string;
  code: string;
  expiresAt: Date;
}): Promise<SendEmailResult> {
  const link = buildEmailVerificationLink(params.token);
  const rendered = renderEmailVerificationEmail({
    firstName: params.user.firstName,
    fullName: fullNameOf(params.user),
    verifyUrl: link,
    code: params.code,
    expiresAt: params.expiresAt,
    siteUrl: getAppBaseUrl(),
    locale: localeOf(params.user),
    appBadges: await showAppBadges({ userId: params.user.id }),
  });
  if (!isProduction() && !isEmailConfigured()) {
    // Dev-only convenience so local QA can click the link from the console.
    // Production never logs the raw token.
    logger.warn("auth.email_verification.dev_link_logged", {
      userId: params.user.id,
      link,
      expiresAt: params.expiresAt.toISOString(),
    });
  }
  return sendAccountEmail({ user: params.user, rendered, flow: "email_verification" });
}
