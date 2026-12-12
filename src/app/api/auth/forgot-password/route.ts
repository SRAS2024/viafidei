import { type NextRequest } from "next/server";
import { z } from "zod";
import { signInNetwork } from "@/lib/auth/login-guard";
import { startPasswordReset } from "@/lib/auth/password-reset-request";
import { keepFormFields } from "@/lib/auth/form-flash";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getEdgeClientIp, redirectTo } from "@/lib/security/request";
import { isFormPost, jsonError, jsonOk, readFormBody, readJsonBody } from "@/lib/http";
import { REQUEST_ID_HEADER } from "@/lib/observability";
import { DEVICE_CREDENTIAL_COOKIE } from "@/middleware";

// Token issuance uses node:crypto for the random + hash; pin Node runtime.
export const runtime = "nodejs";

const schema = z.object({
  email: z.string().email().max(200),
});

/**
 * The one and only success body this endpoint returns, for every well-formed
 * request — account or no account, delivery succeeded or failed, database
 * healthy or broken.
 *
 * `sent: true` is deliberately unconditional: the client renders
 * "If an account exists for {email}, we have sent a password reset link to that
 * address." from it, which is true in both cases and reveals nothing.
 */
const OPAQUE_ACCEPTED_BODY = { sent: true } as const;

/**
 * POST /api/auth/forgot-password
 *
 * Enumeration-safe by construction: a well-formed request always gets the
 * same 200 and the same body, whether or not the address belongs to an
 * account. An earlier revision returned 404 `not_found` for unknown
 * addresses and leaked Resend's error text for known ones, which let anyone
 * confirm membership one address at a time and read deployment internals
 * while doing it.
 *
 * The two status codes that remain distinguishable are properties of the
 * *request*, not of the account: 400 for a malformed email, 429 for the
 * per-IP rate limit. Neither one varies with whether the account exists. The
 * limits on the reset emails themselves are applied off the response path
 * (startPasswordReset), so they never show in the answer either.
 *
 * The form sends JSON once its script has run. Pressed before that, or where
 * script never runs, it is a plain post, which gets the same answers as a
 * redirect back to the form's page, with the address in a cookie rather than
 * the URL. That redirect does not vary with the account either.
 *
 * Every downstream protection is unchanged — 32 random bytes per token,
 * SHA-256 hashed at rest, 15-minute expiry, single use, sibling tokens
 * invalidated on consume, and all sessions torn down after the password
 * rotates (see @/lib/auth/tokens).
 */
export async function POST(req: NextRequest) {
  const plainPost = isFormPost(req);
  const posted = plainPost ? await readFormBody(req) : null;
  const typedEmail = posted?.ok ? posted.form.get("email") : null;
  const refusePlainPost = async (error: "rate_limited" | "invalid") => {
    await keepFormFields("/forgot-password", { email: typedEmail });
    return redirectTo(req, `/forgot-password?error=${error}`);
  };

  const ip = getEdgeClientIp(req);
  const limit = await rateLimit(`forgot:${signInNetwork(ip)}`, RATE_POLICIES.passwordReset, {
    ipAddress: ip,
  });
  if (!limit.ok) {
    if (plainPost) return refusePlainPost("rate_limited");
    // Tell the caller how long they have to wait so the form can render
    // a precise message ("try again in N minutes") instead of an opaque
    // "too many requests". Independent of account existence.
    const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
    return jsonError("rate_limited", {
      details: { retryAfterSeconds },
    });
  }

  let input: unknown = { email: typedEmail };
  if (!plainPost) {
    const body = await readJsonBody(req);
    if (!body.ok) return jsonError("invalid");
    input = body.data;
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    if (plainPost) return refusePlainPost("invalid");
    return jsonError("invalid", { details: parsed.error.flatten() });
  }

  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  await startPasswordReset(
    parsed.data.email,
    requestId,
    { kind: "web", credential: req.cookies?.get(DEVICE_CREDENTIAL_COOKIE)?.value ?? null },
    ip,
  );

  if (plainPost) {
    await keepFormFields("/forgot-password", { email: parsed.data.email });
    return redirectTo(req, "/forgot-password?sent=1");
  }
  return jsonOk(OPAQUE_ACCEPTED_BODY);
}
