import { FORGOT_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { startPasswordReset } from "@/lib/auth/password-reset-request";
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * "Forgot password" from the app: the website's own flow (an email link to the reset
 * page, 15 minutes, single use). Always 202 with the same body, account or not. Reset
 * emails to one account are capped off the response path (startPasswordReset), and only
 * while a link that still works is already in the inbox; an install that has signed in
 * to the account before (`device.installId`, optional) is never held.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const ip = getEdgeClientIp(ctx.req);
  await takeOrRefuse(`forgot:${ip}`, "passwordReset", { ip });
  const body = await readBody(ctx, FORGOT_BODY);
  const installId = body.device?.installId;
  await startPasswordReset(
    body.email,
    ctx.req.headers.get("x-request-id") ?? undefined,
    installId ? { kind: "app", installId } : undefined,
  );
  return ok({ sent: true }, { status: 202 });
});
