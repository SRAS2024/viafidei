import { ok, requireAuth, v1Route } from "@/lib/api-v1/http";
import { revokeAppSession } from "@/lib/auth/app-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Sign this device out: its session ends on the server at once. */
export const POST = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user, session } = requireAuth(ctx);
  await revokeAppSession(user.id, session.id);
  return ok(null, { status: 204 });
});
