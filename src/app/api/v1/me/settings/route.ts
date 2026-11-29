import { applySettings, settingsFor, SETTINGS_PATCH } from "@/lib/api-v1/account";
import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { ok, readBody, requireAuth, v1Route } from "@/lib/api-v1/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The settings that follow a member to every device (docs/api-v1.md §7): interface
 * language, prayer language, appearance, pray-along voice and speed, and their parish.
 */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  return ok(await settingsFor(user, ctx.locale));
});

export const PATCH = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = await requireAgreedAuth(ctx);
  const patch = await readBody(ctx, SETTINGS_PATCH);
  await applySettings(user, patch);
  const fresh = patch.language ? { ...user, language: patch.language } : user;
  return ok(await settingsFor(fresh, ctx.locale));
});
