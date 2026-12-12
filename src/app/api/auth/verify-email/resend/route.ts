import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { resendVerificationEmail } from "@/lib/auth/email-verification";
import { safeNextPath } from "@/lib/auth/safe-next";
import { verifyEmailPagePath } from "@/lib/auth/verify-email-path";
import { isFormPost, jsonError, jsonOk, readFormBody } from "@/lib/http";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { getEdgeClientIp, redirectTo } from "@/lib/security/request";

// Token issuance + Prisma writes need the Node runtime.
export const runtime = "nodejs";

/**
 * "Resend verification email" on /verify-email: a new email with a new link and code
 * (src/lib/auth/email-verification.ts resendVerificationEmail, which also holds the limits
 * per account, per mailbox, per connection and for the whole service).
 *
 * JSON once the page's script has run:
 *   200 { ok, requested: true, email }
 *   409 already_verified · 401 not signed in · 429 { details: { retryAfterSeconds } }
 *   500 { message: "token_creation_failed" | "email_not_configured" | "delivery_failed" }
 * A plain post comes back to the page (?resent=1, or ?resend=rate_limited|not_sent).
 * Anything unexpected is answered the same way (?resend=not_sent, or 500 resend_failed).
 */
export async function POST(req: NextRequest) {
  const plainPost = isFormPost(req);
  const posted = plainPost ? await readFormBody(req) : null;
  const next = safeNextPath(posted?.ok ? posted.form.get("next") : null);
  // The page said the sign-up email could not be sent: it still does if this one fails too.
  const notSentBefore = posted?.ok && posted.form.get("sent") === "0";
  const backToPage = (state: { resent?: "1"; resend?: string }) =>
    redirectTo(
      req,
      verifyEmailPagePath({
        next,
        sent: notSentBefore && !state.resent ? "0" : undefined,
        ...state,
      }),
    );

  let outcome: Awaited<ReturnType<typeof resendVerificationEmail>>;
  try {
    const user = await requireUser();
    if (!user) {
      // Back here after logging in, still going where the member was going.
      const back = verifyEmailPagePath({ next });
      if (plainPost) return redirectTo(req, `/login?next=${encodeURIComponent(back)}`);
      return jsonError("unauthorized");
    }
    outcome = await resendVerificationEmail(user.id, {
      ip: getEdgeClientIp(req),
      requestId: req.headers.get(REQUEST_ID_HEADER) ?? undefined,
    });
  } catch (error) {
    logger.error("auth.email_verification.resend_failed", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    if (plainPost) return backToPage({ resend: "not_sent" });
    return jsonError("server_error", { message: "resend_failed" });
  }

  if (outcome.ok) {
    if (plainPost) return backToPage({ resent: "1" });
    return jsonOk({ requested: true, email: outcome.email });
  }
  switch (outcome.reason) {
    case "already_verified":
      // The page shows the address as verified.
      if (plainPost) return backToPage({});
      return jsonError("conflict", { message: "already_verified" });
    case "not_found":
      if (plainPost) return redirectTo(req, "/login");
      return jsonError("unauthorized");
    case "rate_limited":
      if (plainPost) return backToPage({ resend: "rate_limited" });
      return jsonError("rate_limited", {
        details: { retryAfterSeconds: outcome.retryAfterSeconds },
      });
    case "token_failed":
    case "not_configured":
    case "delivery_failed":
      if (plainPost) return backToPage({ resend: "not_sent" });
      return jsonError("server_error", {
        message:
          outcome.reason === "token_failed"
            ? "token_creation_failed"
            : outcome.reason === "not_configured"
              ? "email_not_configured"
              : "delivery_failed",
      });
  }
}
