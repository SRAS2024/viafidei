import { ok, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";
import { signInNetwork } from "@/lib/auth/login-guard";
import { logger } from "@/lib/observability";
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A signed note the app's sign-up screen asks for when it opens, and sends back with the
 * new account (docs/api-v1.md §7; src/lib/auth/app-registration.ts). Held per connection
 * only, with room for a whole parish on one Wi-Fi (RATE_POLICIES.appRegistrationToken). A
 * refusal is logged: the apps before 1.4 show it as a lost connection, so the log is the only
 * place that tells what it was.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const ip = getEdgeClientIp(ctx.req);
  await takeOrRefuse(
    `app-register-token:${signInNetwork(ip)}`,
    "appRegistrationToken",
    { ip },
    () => logger.warn("auth.app_register.refused", { reason: "ip_hourly_notes" }),
  );
  return ok(issueAppRegistrationToken(), { status: 201 });
});
