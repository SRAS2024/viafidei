import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { writeAudit } from "@/lib/audit";
import { requireAdmin, type AdminPrincipal } from "@/lib/auth";
import type { AdminPermission } from "./permissions";

/**
 * The first line of every console page. Somebody not signed in goes to /admin/login; an
 * admin whose role does not hold `permission` goes to /admin/forbidden, which says which
 * part of the console it was, and the refusal is written to the audit trail.
 *
 * `null` is for the pages that are open to the Super Admin and Admins with no permission of
 * their own: a Support Admin is refused.
 */
export async function requireAdminPage(
  permission: AdminPermission | null,
): Promise<AdminPrincipal> {
  const admin = await requireAdmin(permission ? { permission } : {});
  if (admin) return admin;

  const signedIn = await requireAdmin({ touch: false, permission: "me.manage" });
  if (!signedIn) redirect("/admin/login");

  await writeAudit({
    action: "admin.permission.denied",
    entityType: "Page",
    entityId: await currentPath(),
    actorUsername: signedIn.username,
    newValue: { permission, role: signedIn.role },
  });
  redirect(permission ? `/admin/forbidden?need=${permission}` : "/admin/forbidden");
}

async function currentPath(): Promise<string> {
  try {
    return (await headers()).get("x-pathname") ?? "/admin";
  } catch {
    return "/admin";
  }
}
