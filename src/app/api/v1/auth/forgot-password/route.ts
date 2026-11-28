import { FORGOT_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { startPasswordReset } from "@/lib/auth/password-reset-request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * "Forgot password" from the app: the website's own flow (an email link to the reset
 * page, 15 minutes, single use). Always 202 with the same body, account or not.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  await takeOrRefuse(`forgot:${ctx.ip ?? "unknown"}`, "passwordReset", { ip: ctx.ip });
  const body = await readBody(ctx, FORGOT_BODY);
  await startPasswordReset(body.email, ctx.req.headers.get("x-request-id") ?? undefined);
  return ok({ sent: true }, { status: 202 });
});
