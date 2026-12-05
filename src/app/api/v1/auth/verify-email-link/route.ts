import { presentUser } from "@/lib/api-v1/account";
import { VERIFY_LINK_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, V1Error, v1Route } from "@/lib/api-v1/http";
import { photoOrigin, photoUrlFor } from "@/lib/api-v1/photo";
import { openVerificationLink } from "@/lib/auth/email-verification";
import { prisma } from "@/lib/db";
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const REFUSAL = {
  not_found: { reason: "invalid_link", message: "This verification link is not valid." },
  expired: { reason: "expired", message: "This verification link has expired." },
  used: { reason: "used", message: "This verification link has already been used." },
} as const;

/**
 * A "Verify email" link the app was opened with: https://etviafidei.com/verify-email?token=…
 * reaches the app as a universal link / App Link when it is installed (the website's page
 * verifies it otherwise). The app sends the `token` here; no sign-in is needed, since the
 * link itself is the proof (docs/api-v1.md §7.6).
 *
 * 200 `{ verified: true }`, also for a link already used or run out when the address is
 * verified anyway; with a valid bearer of the same member, `user` too. 400
 * `invalid_request` with `reason` `invalid_link`, `expired` or `used`; 429 with Retry-After.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const body = await readBody(ctx, VERIFY_LINK_BODY);
  const outcome = await openVerificationLink(body.token, getEdgeClientIp(ctx.req));
  if (!outcome.ok) {
    if (outcome.reason === "rate_limited") {
      throw new V1Error("rate_limited", "Too many requests; wait and try again.", {
        retryAfter: outcome.retryAfterSeconds,
      });
    }
    const refusal = REFUSAL[outcome.reason];
    throw new V1Error("invalid_request", refusal.message, { reason: refusal.reason });
  }
  if (ctx.auth && ctx.auth.user.id === outcome.userId) {
    const fresh = await prisma.user.findUnique({ where: { id: outcome.userId } });
    if (fresh) {
      const photoUrl = await photoUrlFor(fresh.id, photoOrigin(ctx.req));
      return ok({ verified: true, user: presentUser(fresh, photoUrl) });
    }
  }
  return ok({ verified: true });
});
