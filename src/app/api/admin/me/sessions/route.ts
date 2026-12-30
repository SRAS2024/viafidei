import { type NextRequest } from "next/server";

import { auditAdminChange, field, openAdminForm } from "@/lib/admin/form-routes";
import { revokeAdminSessionsFor, storedAdminSessionId } from "@/lib/auth/admin-session";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/** Sign out one other browser (`session`), or every other one. Only ever one's own. */
export async function POST(req: NextRequest) {
  const opened = await openAdminForm(req, "me.manage");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const only = field(form, "session");
  const mine = admin.adminSessionId ? storedAdminSessionId(admin.adminSessionId) : undefined;
  if (only && only === mine) return redirectTo(req, "/admin/me");

  const ended = await revokeAdminSessionsFor(
    admin.id,
    "ended_by_owner",
    only ? { only } : { except: mine },
  );
  await auditAdminChange(req, admin, {
    action: "admin.user.sessions_ended",
    adminId: admin.id,
    after: { ended },
  });
  return redirectTo(req, `/admin/me?done=${ended > 0 ? (only ? "session" : "sessions") : "none"}`);
}
