import { getAppBaseUrl } from "@/lib/email/links";
import { renderEmail, type EmailBlock } from "@/lib/email/layout";
import { sendTransactionalEmail } from "@/lib/email/resend";
import { renderAdminEmail } from "@/lib/email/admin-templates";
import { readAdminEmail } from "@/lib/email/admin-send";
import { SITE_URL_DEFAULT } from "@/lib/email/templates";
import { copyrightNotice } from "@/lib/email/translations";
import { logger } from "@/lib/observability/logger";
import { adminUserName } from "./identity";
import type { IssuedLink } from "./directory";
import { isAdminRole, roleWithArticle } from "./permissions";

/**
 * The console's emails to the people who use it, in Via Fidei's own email layout: the
 * invitation, the two kinds of password link, and the warning that somebody is guessing.
 * (The sign-in code is sent by src/lib/auth/admin-2fa.ts.) English, like the console.
 */

export type Delivery = "sent" | "not_configured" | "failed";
/** `added`: the first invitation. `sent`: an admin pressed the button. `asked`: Forgot password. */
export type LinkReason = "added" | "sent" | "asked";

export type RenderedAdminEmail = { subject: string; htmlBody: string; textBody: string };

function render(input: { title: string; preheader: string; blocks: EmailBlock[] }) {
  const { htmlBody, textBody } = renderEmail({
    locale: "en",
    title: input.title,
    preheader: input.preheader,
    blocks: input.blocks,
    footer: { lines: ["Via Fidei Admin"], copyright: copyrightNotice("en") },
    siteUrl: SITE_URL_DEFAULT,
    brandNote: "Admin",
  });
  return { subject: input.title, htmlBody, textBody };
}

export function setPasswordUrl(token: string): string {
  return `${getAppBaseUrl()}/admin/set-password/${token}`;
}

export function renderLinkEmail(link: IssuedLink, reason: LinkReason): RenderedAdminEmail {
  const invite = link.kind === "INVITE";
  const role = isAdminRole(link.user.role) ? roleWithArticle(link.user.role) : "an Admin";
  const title = invite
    ? "You have been added to the Via Fidei admin console"
    : reason === "asked"
      ? "Reset your admin password"
      : "Choose a new admin password";
  const lead = invite
    ? `The Super Admin added you as ${role} of the Via Fidei admin console. Open the link, confirm this email address and choose a password. After that you sign in with this email address and that password.`
    : reason === "asked"
      ? "Somebody asked to reset the password of the Via Fidei admin account that uses this email address. If it was you, choose a new password with the link."
      : "The Super Admin sent you a link to choose a new password for the Via Fidei admin console.";
  const url = setPasswordUrl(link.token);
  return render({
    title,
    preheader: "Choose a password. The link works once and expires in 24 hours.",
    blocks: [
      { type: "heading", text: title },
      { type: "paragraph", text: `Hello ${adminUserName(link.user)},` },
      { type: "paragraph", text: lead },
      { type: "button", label: "Choose a password", url },
      {
        type: "paragraph",
        text: `This link works once and expires in 24 hours. Each sign-in also asks for a six-digit code sent to this address.${invite ? "" : " Using the link signs out every browser you are signed in on."}`,
      },
      {
        type: "paragraph",
        text:
          reason === "asked"
            ? "If you did not ask for this, ignore it. Your password has not changed, and nothing changes unless the link is used."
            : "If you were not expecting this, you can ignore it. Nothing changes until the link is used.",
      },
      { type: "fineprint", text: `If the button does not work, open this address: ${url}` },
    ],
  });
}

/** Never throws, and never logs the link: only whether it went. */
export async function sendLinkEmail(link: IssuedLink, reason: LinkReason): Promise<Delivery> {
  if (!link.user.email) return "failed";
  const email = renderLinkEmail(link, reason);
  try {
    const result = await sendTransactionalEmail({ to: link.user.email, ...email });
    if (!result.ok) {
      logger.error("admin.link_email.failed", { adminId: link.user.id, reason: result.reason });
      return "failed";
    }
    return result.delivery === "sent" ? "sent" : "not_configured";
  } catch (error) {
    logger.error("admin.link_email.failed", {
      adminId: link.user.id,
      reason: error instanceof Error ? error.message : String(error),
    });
    return "failed";
  }
}

export function renderGuessingAlarm(input: {
  account: string;
  attempts: number;
  at: Date;
  ipAddress: string | null;
}): RenderedAdminEmail {
  return renderAdminEmail({
    subject: "Repeated sign-in attempts at the Via Fidei admin console",
    heading: "Repeated admin sign-in attempts",
    intro: `${input.attempts} wrong passwords have been tried for one admin within an hour, from any number of connections.`,
    sections: [
      {
        title: "What happened",
        table: {
          columns: [
            { key: "key", label: "Field" },
            { key: "value", label: "Value" },
          ],
          rows: [
            { key: "Admin tried", value: input.account },
            { key: "Latest attempt", value: input.at.toISOString() },
            {
              key: "Latest IP address",
              value: input.ipAddress ?? "IP address unavailable",
            },
          ],
        },
      },
      {
        title: "What to do",
        paragraphs: [
          "Nobody has been locked out: each connection has its own small limit, and a guessed password opens nothing without the code sent by email.",
          "If a sign-in code arrives that nobody asked for, the password is known. For the Super Admin, change ADMIN_PASSWORD on Railway, which signs the Super Admin out everywhere. For anybody else, send them a password reset link from their page in Admin Users, or disable them.",
        ],
      },
    ],
    signoff: "This is sent at most once an hour for each admin.",
  });
}

export async function sendGuessingAlarm(input: Parameters<typeof renderGuessingAlarm>[0]) {
  const to = readAdminEmail();
  if (!to) return;
  await sendTransactionalEmail({ to, ...renderGuessingAlarm(input) });
}
