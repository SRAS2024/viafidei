import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { submitEmailCode } from "@/lib/auth/email-verification";
import { safeNextPath } from "@/lib/auth/safe-next";
import { verifyEmailPagePath } from "@/lib/auth/verify-email-path";
import { isFormPost, jsonError, jsonOk, readFormBody, readJsonBody } from "@/lib/http";
import { logger } from "@/lib/observability";
import { getEdgeClientIp, redirectTo } from "@/lib/security/request";

// HMAC and Prisma writes need the Node runtime.
export const runtime = "nodejs";

/**
 * The six-digit code from the verification email, typed on /verify-email by the
 * signed-in member it was sent to (src/lib/auth/email-verification.ts submitEmailCode).
 *
 * The page sends JSON once its script has run and shows the answer where the reader is:
 *   200 { ok, verified: true }
 *   400 { error: "invalid", message: "invalid_code", details: { triesLeft } }
 *   400 { error: "invalid", message: "expired" | "too_many_tries" }
 *   401 not signed in · 429 { details: { retryAfterSeconds } }
 * Pressed before that, it is a plain post, answered with the page again
 * (/verify-email?verified=1, or ?error=<reason>), keeping `next`. Anything unexpected is
 * answered the same way (?error=error, or 500 server_error), never with a bare error page.
 */
export async function POST(req: NextRequest) {
  const plainPost = isFormPost(req);
  const posted = plainPost ? await readFormBody(req) : null;
  const form = posted?.ok ? posted.form : null;
  const next = safeNextPath(form?.get("next"));
  // The page said the sign-up email could not be sent; it still does when it comes back.
  const sent = form?.get("sent") === "0" ? ("0" as const) : undefined;
  const backToPage = (state: { verified?: "1"; error?: string }) =>
    redirectTo(req, verifyEmailPagePath({ next, sent, ...state }));

  let outcome: Awaited<ReturnType<typeof submitEmailCode>>;
  try {
    const user = await requireUser();
    if (!user) {
      // Back here after logging in, still going where the member was going.
      const back = verifyEmailPagePath({ next });
      if (plainPost) return redirectTo(req, `/login?next=${encodeURIComponent(back)}`);
      return jsonError("unauthorized");
    }

    let code: unknown = null;
    if (plainPost) {
      code = form?.get("code") ?? null;
    } else {
      const body = await readJsonBody<{ code?: unknown }>(req);
      if (!body.ok) return jsonError("invalid");
      code = body.data?.code ?? null;
    }
    outcome = await submitEmailCode(user.id, code, getEdgeClientIp(req));
  } catch (error) {
    logger.error("auth.email_code.failed", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    if (plainPost) return backToPage({ error: "error" });
    return jsonError("server_error", { message: "verify_failed" });
  }

  if (outcome.ok) {
    if (plainPost) return backToPage({ verified: "1" });
    return jsonOk({ verified: true });
  }
  if (outcome.reason === "rate_limited") {
    if (plainPost) return backToPage({ error: "rate_limited" });
    return jsonError("rate_limited", {
      details: { retryAfterSeconds: outcome.retryAfterSeconds },
    });
  }
  if (plainPost) return backToPage({ error: outcome.reason });
  return jsonError("invalid", {
    message: outcome.reason,
    ...(outcome.reason === "invalid_code" ? { details: { triesLeft: outcome.triesLeft } } : {}),
  });
}
