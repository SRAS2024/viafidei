import { ok, requireAuth, v1Route } from "@/lib/api-v1/http";
import { revokeAllAppSessions } from "@/lib/auth/app-session";
import { endEveryWebSignIn } from "@/lib/auth/web-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Sign out everywhere: every app and every browser, this device included. */
export const POST = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  await endEveryWebSignIn(user.id);
  await revokeAllAppSessions(user.id);
  return ok(null, { status: 204 });
});
