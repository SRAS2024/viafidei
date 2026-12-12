import { type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";

import { SETTINGS_NOT_READY } from "@/app/profile/settings/not-ready";
import { getSession } from "@/lib/auth";
import { deleteAccount } from "@/lib/auth/account";
import { PASSWORD_MAX_LENGTH } from "@/lib/auth/schemas";
import { userForSession } from "@/lib/auth/web-session";
import { isFormPost, jsonError, jsonOk, readJsonBody } from "@/lib/http";
import { LOCALE_COOKIE_NAME } from "@/lib/i18n/cookie";
import { COUNTRY_COOKIE_NAME, RITE_COOKIE_NAME } from "@/lib/i18n/rite-cookie";
import { THEME_COOKIE_NAME } from "@/lib/i18n/theme-cookie";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

const schema = z.object({ currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH) });

/**
 * POST /api/account/delete — a signed-in member deletes their own account, confirmed
 * with their password (Settings, and the public /account-deletion page explains it).
 * Everything that is theirs is erased at once (see deleteAccount); this browser is
 * signed out and its preference cookies cleared.
 *
 * The form asks once more, then sends JSON. Pressed before its page has loaded, the browser
 * posts the form itself, with nothing asked: nothing is deleted, and Settings says so.
 */
export async function POST(req: NextRequest) {
  if (isFormPost(req)) return redirectTo(req, SETTINGS_NOT_READY);
  const session = await getSession();
  const user = await userForSession(session);
  if (!user) return jsonError("unauthorized");
  const ip = getClientIpOrNull(req);
  const limit = await rateLimit(`account-security:${user.id}`, RATE_POLICIES.accountSecurity, {
    ipAddress: ip,
    userId: user.id,
  });
  if (!limit.ok) return jsonError("rate_limited");

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid");

  const outcome = await deleteAccount({
    userId: user.id,
    currentPassword: parsed.data.currentPassword,
  });
  if (!outcome.ok) return jsonError("unauthorized", { message: "wrong_password" });

  session.destroy();
  const jar = await cookies();
  jar.delete(THEME_COOKIE_NAME);
  jar.delete(RITE_COOKIE_NAME);
  jar.delete(COUNTRY_COOKIE_NAME);
  jar.delete(LOCALE_COOKIE_NAME);
  return jsonOk({ deleted: true });
}
