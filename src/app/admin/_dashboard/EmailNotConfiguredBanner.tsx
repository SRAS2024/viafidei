import Link from "next/link";
import { readResendApiKey } from "@/lib/email/resend";

/**
 * Prominent banner shown on /admin when transactional email is not
 * configured. Without a Resend API key every welcome / password-reset /
 * verification send is skipped at the transport layer and the calling
 * routes return `email_not_configured` — surfacing this at the top of
 * the admin dashboard is the most reliable way to alert the operator
 * before they discover it through a user complaint.
 *
 * Resolves the API key through the same helper the runtime sender uses
 * (`readResendApiKey`), which reads `RESEND_API_KEY` from process.env.
 * Diagnostic and live sender MUST agree, otherwise the banner state
 * would lie about what the actual send pipeline sees.
 */
export function EmailNotConfiguredBanner() {
  if (readResendApiKey() !== null) return null;

  return (
    <div className="admin__banner">
      <h2 className="admin__banner-title">Email is off</h2>
      <p>
        <code>RESEND_API_KEY</code> is not set, so nothing is sent: no welcome, password reset or
        verification emails, no sign-in codes for admins. Set it on Railway and deploy again. The{" "}
        <Link href="/admin/diagnostics">Operations</Link> page shows whether it was found.
      </p>
    </div>
  );
}
