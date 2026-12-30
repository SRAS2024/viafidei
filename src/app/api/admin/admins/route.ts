import { type NextRequest } from "next/server";

import { addAdmin } from "@/lib/admin/directory";
import { sendLinkEmail } from "@/lib/admin/emails";
import { auditAdminChange, field, openAdminForm } from "@/lib/admin/form-routes";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/** Add an admin and email the invitation. The Super Admin only. */
export async function POST(req: NextRequest) {
  const opened = await openAdminForm(req, "admins.manage");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;

  const added = await addAdmin({
    firstName: field(form, "firstName"),
    lastName: field(form, "lastName"),
    email: field(form, "email"),
    role: field(form, "role"),
    createdBy: admin.id,
  });
  if (!added.ok) return redirectTo(req, `/admin/admins?problem=${added.code}`);

  const { user } = added.value;
  const delivery = await sendLinkEmail(added.value, "added");
  await auditAdminChange(req, admin, {
    action: "admin.user.added",
    adminId: user.id,
    after: { name: `${user.firstName} ${user.lastName}`, role: user.role, invitation: delivery },
  });
  return redirectTo(
    req,
    `/admin/admins/${user.id}?done=${delivery === "sent" ? "added" : "added_unsent"}`,
  );
}
