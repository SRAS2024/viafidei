import { type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { revokeCurrentAdminSession } from "@/lib/auth/admin-session";
import { revokeWebSession } from "@/lib/auth/web-session";
import { redirectTo } from "@/lib/security/request";
import { clearPreferenceCookies } from "@/lib/i18n/preference-cookies";

// iron-session uses node:crypto under the hood; pin Node runtime.
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Sign-out must invalidate SERVER-side state, not just the cookie. If the
  // browser copy is merely deleted, any earlier copy of the same encrypted
  // cookie keeps working until it expires. Revoking the AdminSession row
  // first means the session is dead the instant this returns — revoked rows
  // stop passing requireAdmin() and the admin trust rule. No-op for ordinary
  // users, who carry no admin session id.
  await revokeCurrentAdminSession("logout");

  const session = await getSession();
  // A reader's sign-in is a server-side row too: deleting it ends every copy of the
  // cookie, not just this browser's.
  await revokeWebSession(session).catch(() => undefined);
  session.destroy();
  await clearPreferenceCookies();
  return redirectTo(req, "/");
}
