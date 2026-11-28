import { ok, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A signed note the app's sign-up screen asks for when it opens, and sends back with the
 * new account (docs/api-v1.md §7; src/lib/auth/app-registration.ts).
 */
export const POST = v1Route({ policy: null, cache: "none" }, async ({ ip }) => {
  await takeOrRefuse(`app-register-token:${ip ?? "unknown"}`, "appRegistrationToken", { ip });
  return ok(issueAppRegistrationToken(), { status: 201 });
});
