import { ok, requireAuth, V1Error, v1Route } from "@/lib/api-v1/http";
import { resendVerificationEmail } from "@/lib/auth/email-verification";
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A new verification email for the signed-in member (docs/api-v1.md §7.6): a new "Verify
 * email" link and six-digit code, in the language saved on the account. Earlier emails'
 * links and codes keep working for their own 24 hours. Held per account (five an hour, ten
 * a day, website and apps together), per mailbox's day, per connection and for the whole
 * service's day (src/lib/auth/email-verification.ts): 202 `{ sent: true, email }`; 409
 * `already_verified`; 429 with Retry-After; 503 `email_not_sent` (try again later). It is
 * also how a member gets the first email when sign-up answered `verificationEmailSent`
 * false.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const outcome = await resendVerificationEmail(user.id, {
    ip: getEdgeClientIp(ctx.req),
    requestId: ctx.req.headers.get("x-request-id") ?? undefined,
  });
  if (outcome.ok) return ok({ sent: true, email: outcome.email }, { status: 202 });
  switch (outcome.reason) {
    case "already_verified":
      throw new V1Error("conflict", "The email address is already verified.", {
        reason: "already_verified",
      });
    case "not_found":
      throw new V1Error("unauthorized", "Sign in first.", { reason: "invalid_token" });
    case "rate_limited":
      throw new V1Error("rate_limited", "Too many verification emails; wait and try again.", {
        retryAfter: outcome.retryAfterSeconds,
      });
    default:
      throw new V1Error("unavailable", "The email could not be sent; try again later.", {
        reason: "email_not_sent",
      });
  }
});
