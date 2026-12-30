import type { NextRequest } from "next/server";

import { writeAudit } from "@/lib/audit";
import type { AdminPrincipal } from "@/lib/auth";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, getUserAgent, redirectTo } from "@/lib/security/request";
import type { AdminPermission } from "./permissions";

/**
 * What the console's own form routes share. Each is a plain form post answered with a
 * redirect to a page that says how it went, by a short code from a closed set, so the forms
 * work without JavaScript and no link can put its own words into the console.
 */

export type AdminFormCall = { admin: AdminPrincipal; form: FormData };

/** The gate, then the form. A signed-out or refused browser is sent to a page, not JSON. */
export async function openAdminForm(
  req: NextRequest,
  permission: AdminPermission,
): Promise<{ ok: true; call: AdminFormCall } | { ok: false; response: Response }> {
  const gate = await gateAdminApiCall(req, { permission });
  if (!gate.ok) {
    if (gate.response.status === 401) {
      return { ok: false, response: redirectTo(req, "/admin/login") };
    }
    return { ok: false, response: gate.response };
  }
  const limit = await rateLimit(`admin-form:${gate.admin.id}`, RATE_POLICIES.adminWrite, {
    ipAddress: getClientIpOrNull(req),
  });
  if (!limit.ok) {
    return {
      ok: false,
      response: new Response("Too many changes in a minute. Wait a moment and try again.", {
        status: 429,
        headers: { "content-type": "text/plain; charset=utf-8" },
      }),
    };
  }
  try {
    return { ok: true, call: { admin: gate.admin, form: await req.formData() } };
  } catch {
    return { ok: false, response: new Response("Bad request", { status: 400 }) };
  }
}

/** A text field, trimmed unless it is a password. Files and missing fields are "". */
export function field(form: FormData, name: string, options: { raw?: boolean } = {}): string {
  const value = form.get(name);
  if (typeof value !== "string") return "";
  return options.raw ? value : value.trim();
}

export async function auditAdminChange(
  req: NextRequest,
  admin: AdminPrincipal,
  event: { action: string; adminId: string; before?: unknown; after?: unknown },
): Promise<void> {
  await writeAudit({
    action: event.action,
    entityType: "AdminUser",
    entityId: event.adminId,
    actorUsername: admin.username,
    ipAddress: getClientIpOrNull(req) ?? undefined,
    userAgent: getUserAgent(req) ?? undefined,
    previousValue: event.before,
    newValue: event.after,
  });
}
