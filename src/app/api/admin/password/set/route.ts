import { type NextRequest } from "next/server";

import { acceptLink } from "@/lib/admin/directory";
import { field } from "@/lib/admin/form-routes";
import { writeAudit } from "@/lib/audit";
import { assertCsrfOk } from "@/lib/security/csrf";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIp, getUserAgent, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/**
 * The password an invitation or reset link is for. The link is the proof; it is spent here,
 * and nobody is signed in by it: the sign-in that follows asks for the emailed code too.
 */
export async function POST(req: NextRequest) {
  const csrf = assertCsrfOk(req);
  if (csrf) return csrf;
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return redirectTo(req, "/admin/login");
  }
  const token = field(form, "token");
  const page = `/admin/set-password/${encodeURIComponent(token.slice(0, 100) || "missing")}`;

  const ip = getClientIp(req);
  const limit = await rateLimit(`admin-set-password:${ip}`, RATE_POLICIES.adminSetPassword, {
    ipAddress: ip,
  });
  if (!limit.ok) return redirectTo(req, `${page}?problem=failed`);

  const password = field(form, "password", { raw: true });
  if (password !== field(form, "again", { raw: true })) {
    return redirectTo(req, `${page}?problem=mismatch`);
  }
  const result = await acceptLink({ token, email: field(form, "email"), password });
  if (!result.ok) return redirectTo(req, `${page}?problem=${result.code}`);

  await writeAudit({
    action: result.value.first ? "admin.user.accepted" : "admin.user.password_reset",
    entityType: "AdminUser",
    entityId: result.value.user.id,
    actorUsername: result.value.user.email ?? undefined,
    ipAddress: ip,
    userAgent: getUserAgent(req),
  });
  return redirectTo(req, "/admin/login?set=1");
}
