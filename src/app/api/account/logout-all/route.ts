import { type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";

import { getSession } from "@/lib/auth";
import { endEverySignIn } from "@/lib/auth/account";
import { userForSession } from "@/lib/auth/web-session";
import { jsonError, jsonOk, readJsonBody } from "@/lib/http";
import { LOCALE_COOKIE_NAME } from "@/lib/i18n/cookie";
import { COUNTRY_COOKIE_NAME, RITE_COOKIE_NAME } from "@/lib/i18n/rite-cookie";
import { THEME_COOKIE_NAME } from "@/lib/i18n/theme-cookie";
import { logger } from "@/lib/observability";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull } from "@/lib/security/request";

export const runtime = "nodejs";

const schema = z.object({ account: z.string().min(1).max(100) });

/**
 * POST /api/account/logout-all — a signed-in member logs out of every device (Settings):
 * every website and app sign-in of their account ends, this browser's too, and its
 * preference cookies are cleared, as Log out does. The Origin check is the middleware's
 * (member writes).
 *
 * `account` is the member whose Settings page asks. A page left open while another member
 * logged in here must not log that one out everywhere: it is refused (409).
 *
 * A browser that is no longer logged in is refused (401), with `ended` when it still
 * carries a login the server has ended. That is what a member meets who tries again
 * because the answer to their first try got lost, and it tells the page the first try worked.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  const user = await userForSession(session);
  if (!user) {
    const ended = session.role === "USER" && Boolean(session.userId);
    return jsonError("unauthorized", ended ? { message: "ended" } : {});
  }
  // Its own count, not the one password guesses share (account-security): someone guessing
  // in a browser left logged in must not use up the member's way to log that browser out.
  const limit = await rateLimit(`account-logout-all:${user.id}`, RATE_POLICIES.accountSecurity, {
    ipAddress: getClientIpOrNull(req),
    userId: user.id,
  });
  if (!limit.ok) return jsonError("rate_limited");

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid");
  if (parsed.data.account !== user.id) return jsonError("conflict");

  await endEverySignIn(user.id);
  logger.info("account.logged_out_everywhere", { userId: user.id });

  session.destroy();
  const jar = await cookies();
  jar.delete(THEME_COOKIE_NAME);
  jar.delete(RITE_COOKIE_NAME);
  jar.delete(COUNTRY_COOKIE_NAME);
  jar.delete(LOCALE_COOKIE_NAME);
  return jsonOk({ loggedOut: true });
}
