import { ok, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";
import { signInNetwork } from "@/lib/auth/login-guard";
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A signed note the app's sign-up screen asks for when it opens, and sends back with the
 * new account (docs/api-v1.md §7; src/lib/auth/app-registration.ts). Held per connection
 * only, with room for a whole parish on one Wi-Fi (RATE_POLICIES.appRegistrationToken).
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const ip = getEdgeClientIp(ctx.req);
  await takeOrRefuse(`app-register-token:${signInNetwork(ip)}`, "appRegistrationToken", { ip });
  return ok(issueAppRegistrationToken(), { status: 201 });
});
