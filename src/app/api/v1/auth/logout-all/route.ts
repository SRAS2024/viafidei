import { ok, requireAuth, v1Route } from "@/lib/api-v1/http";
import { endEverySignIn } from "@/lib/auth/account";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Sign out everywhere: every app and every browser, this device included. */
export const POST = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  await endEverySignIn(user.id);
  return ok(null, { status: 204 });
});
