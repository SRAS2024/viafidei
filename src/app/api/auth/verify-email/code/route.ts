import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { submitEmailCode } from "@/lib/auth/email-verification";
import { safeNextPath } from "@/lib/auth/safe-next";
import { verifyEmailPagePath } from "@/lib/auth/verify-email-path";
import { isFormPost, jsonError, jsonOk, readFormBody, readJsonBody } from "@/lib/http";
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
 * (/verify-email?verified=1, or ?error=<reason>), keeping `next`.
 */
export async function POST(req: NextRequest) {
  const plainPost = isFormPost(req);
  const posted = plainPost ? await readFormBody(req) : null;
  const form = posted?.ok ? posted.form : null;
  const next = safeNextPath(form?.get("next"));
  const backToPage = (state: { verified?: "1"; error?: string }) =>
    redirectTo(req, verifyEmailPagePath({ next, ...state }));

  const user = await requireUser();
  if (!user) {
    if (plainPost) return redirectTo(req, `/login?next=${encodeURIComponent("/verify-email")}`);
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

  const outcome = await submitEmailCode(user.id, code, getEdgeClientIp(req));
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
