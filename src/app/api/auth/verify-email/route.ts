import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { openVerificationLink, resendVerificationEmail } from "@/lib/auth/email-verification";
import { getEdgeClientIp } from "@/lib/security/request";
import { jsonError, jsonOk, readJsonBody } from "@/lib/http";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";

// Token issuance + Prisma writes need the Node runtime.
export const runtime = "nodejs";

const consumeSchema = z.object({ token: z.string().min(20).max(256) });

/**
 * The "Verify email" link, opened on the website (/verify-email?token=… posts it here).
 * No sign-in needed: the link is the proof. A link already used, or run out, for an address
 * that is verified anyway answers ok, since that is all the member needs to hear.
 */
export async function POST(req: NextRequest) {
  const body = await readJsonBody(req);
  if (!body.ok) return jsonError("invalid");
  const parsed = consumeSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  let result: Awaited<ReturnType<typeof openVerificationLink>>;
  try {
    result = await openVerificationLink(parsed.data.token, getEdgeClientIp(req));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    const kind = /relation .* does not exist/i.test(message)
      ? "database_table_missing"
      : /column .* does not exist/i.test(message)
        ? "database_column_missing"
        : "db_error";
    logger.error("auth.email_verification.consume_failed", {
      requestId,
      kind,
      message,
    });
    return jsonError("server_error", { message: "consume_failed" });
  }
  if (!result.ok) {
    if (result.reason === "rate_limited") {
      return jsonError("rate_limited", {
        details: { retryAfterSeconds: result.retryAfterSeconds },
      });
    }
    if (result.reason === "not_found") return jsonError("not_found");
    return jsonError("invalid", { message: result.reason });
  }
  // User.emailVerifiedAt is set, every link and code still out for the account is spent,
  // and the unverified-email notice on /profile hides on the next render.
  return jsonOk({ verified: true, alreadyVerified: result.alreadyVerified });
}

/**
 * "Resend verification email" (the notice on /profile and Settings): a new email with a
 * new link and code. The /verify-email page's own Resend posts to ./resend, which answers a
 * plain post too; both share resendVerificationEmail.
 */
export async function PUT(req: NextRequest) {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");
  if (user.emailVerifiedAt) {
    return jsonError("conflict", { message: "already_verified" });
  }

  const outcome = await resendVerificationEmail(user.id, {
    ip: getEdgeClientIp(req),
    requestId: req.headers.get(REQUEST_ID_HEADER) ?? undefined,
  });
  if (outcome.ok) return jsonOk({ requested: true });
  switch (outcome.reason) {
    case "already_verified":
      return jsonError("conflict", { message: "already_verified" });
    case "not_found":
      return jsonError("unauthorized");
    case "rate_limited":
      return jsonError("rate_limited", {
        details: { retryAfterSeconds: outcome.retryAfterSeconds },
      });
    case "token_failed":
      return jsonError("server_error", { message: "token_creation_failed" });
    case "not_configured":
      return jsonError("server_error", {
        message: "email_not_configured",
        details: { reason: "not_configured" },
      });
    case "delivery_failed":
      return jsonError("server_error", {
        message: "delivery_failed",
        details: { reason: "delivery_failed" },
      });
  }
}
