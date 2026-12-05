import { presentUser } from "@/lib/api-v1/account";
import { VERIFY_CODE_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, requireAuth, V1Error, v1Route } from "@/lib/api-v1/http";
import { photoOrigin, photoUrlFor } from "@/lib/api-v1/photo";
import { submitEmailCode } from "@/lib/auth/email-verification";
import { prisma } from "@/lib/db";
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The API's words for each refusal (English, for logs only; the apps show their own). */
const REFUSAL = {
  invalid_code: "The code is not right.",
  expired: "No code is valid any more; ask for a new email.",
  too_many_tries:
    "This code can no longer be used after too many tries; open the link in the email or ask for a new one.",
} as const;

/**
 * The six-digit code from the verification email, for the signed-in member
 * (docs/api-v1.md §7.6). 200 with the member's `user` (emailVerified true), also when the
 * address was verified already; else 400 `invalid_request` with `reason` `invalid_code`
 * (and `triesLeft`), `expired` or `too_many_tries`; 429 with Retry-After. Limited per
 * account and per connection, like the website's form, which shares the same counts.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const body = await readBody(ctx, VERIFY_CODE_BODY);
  const outcome = await submitEmailCode(user.id, body.code, getEdgeClientIp(ctx.req));
  if (outcome.ok) {
    const fresh = await prisma.user.findUnique({ where: { id: user.id } });
    const photoUrl = await photoUrlFor(user.id, photoOrigin(ctx.req));
    return ok({
      user: presentUser(fresh ?? { ...user, emailVerifiedAt: new Date() }, photoUrl),
    });
  }
  if (outcome.reason === "rate_limited") {
    throw new V1Error("rate_limited", "Too many tries; wait and try again.", {
      retryAfter: outcome.retryAfterSeconds,
    });
  }
  throw new V1Error("invalid_request", REFUSAL[outcome.reason], {
    reason: outcome.reason,
    ...(outcome.reason === "invalid_code" ? { triesLeft: outcome.triesLeft } : {}),
  });
});
