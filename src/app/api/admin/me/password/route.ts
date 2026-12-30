import { type NextRequest } from "next/server";

import { changeOwnPassword } from "@/lib/admin/directory";
import { auditAdminChange, field, openAdminForm } from "@/lib/admin/form-routes";
import { identityOf, SUPER_ADMIN_ID } from "@/lib/admin/identity";
import {
  retagAdminSession,
  revokeAdminSessionsFor,
  storedAdminSessionId,
} from "@/lib/auth/admin-session";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

const PAGE = "/admin/me";

/** Change one's own password. Every other browser is signed out; this one stays. */
export async function POST(req: NextRequest) {
  const opened = await openAdminForm(req, "me.manage");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  // The Super Admin's password is ADMIN_PASSWORD, which no page can change.
  if (admin.id === SUPER_ADMIN_ID) return redirectTo(req, PAGE);

  const limit = await rateLimit(`admin-own-password:${admin.id}`, RATE_POLICIES.adminOwnPassword);
  if (!limit.ok) return redirectTo(req, `${PAGE}?problem=limit`);

  const next = field(form, "next", { raw: true });
  if (next !== field(form, "again", { raw: true })) {
    return redirectTo(req, `${PAGE}?problem=mismatch`);
  }
  const current = field(form, "current", { raw: true });
  const changed = await changeOwnPassword(admin.id, { current, next });
  if (!changed.ok) return redirectTo(req, `${PAGE}?problem=${changed.code}`);

  // The new password has a new tag, so every session is already over; give this browser's
  // the new one, and close the rest so the list says so.
  const tag = identityOf(changed.value)?.credentialTag;
  if (admin.adminSessionId && tag) await retagAdminSession(admin.adminSessionId, tag);
  await revokeAdminSessionsFor(admin.id, "admin_password_changed", {
    except: admin.adminSessionId ? storedAdminSessionId(admin.adminSessionId) : undefined,
  });
  await auditAdminChange(req, admin, { action: "admin.user.password_changed", adminId: admin.id });
  return redirectTo(req, `${PAGE}?done=password`);
}
