import { REFRESH_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, V1Error, v1Route } from "@/lib/api-v1/http";
import { refreshAppSession } from "@/lib/auth/app-session";
import { logger } from "@/lib/observability";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** A new token pair for a refresh token (docs/api-v1.md §7; reuse ends the session). */
export const POST = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const body = await readBody(ctx, REFRESH_BODY);
  const outcome = await refreshAppSession(body.refreshToken);
  if (!outcome.ok) {
    if (outcome.reason === "reused") logger.warn("auth.app_refresh.reused", {});
    throw new V1Error("unauthorized", "Sign in again.", { reason: "invalid_token" });
  }
  return ok({ tokens: outcome.tokens });
});
