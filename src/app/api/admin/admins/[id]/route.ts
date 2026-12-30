import { type NextRequest } from "next/server";

import {
  changeAdminRole,
  deleteAdmin,
  findAdmin,
  issueAdminLink,
  setAdminDisabled,
  updateAdmin,
  type DirectoryRefusal,
} from "@/lib/admin/directory";
import { sendLinkEmail } from "@/lib/admin/emails";
import { auditAdminChange, field, openAdminForm } from "@/lib/admin/form-routes";
import { revokeAdminSessionsFor } from "@/lib/auth/admin-session";
import { logger } from "@/lib/observability/logger";
import { redirectTo } from "@/lib/security/request";
import { rerouteTicketsOf } from "@/lib/support/routing";

export const runtime = "nodejs";

/**
 * The open tickets of somebody who can no longer sign in go to whoever is available, or back
 * to the Queue. The change to the admin stands whether or not this could be done.
 */
async function handOnTickets(adminId: string): Promise<void> {
  try {
    await rerouteTicketsOf(adminId);
  } catch (error) {
    logger.error("admin.user.tickets_not_handed_on", {
      adminId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Everything the Super Admin does to one admin, by the form's `action`: details, role, link
 * (resend the invitation, or send a reset link), disable, enable, sign_out, delete.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const opened = await openAdminForm(req, "admins.manage");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { id } = await params;
  const page = `/admin/admins/${encodeURIComponent(id)}`;
  const refused = (code: DirectoryRefusal) =>
    redirectTo(
      req,
      code === "missing" ? "/admin/admins?problem=missing" : `${page}?problem=${code}`,
    );
  const done = (code: string) => redirectTo(req, `${page}?done=${code}`);
  const audit = (action: string, before?: unknown, after?: unknown) =>
    auditAdminChange(req, admin, { action, adminId: id, before, after });

  switch (field(form, "action")) {
    case "details": {
      const result = await updateAdmin(id, {
        firstName: field(form, "firstName"),
        lastName: field(form, "lastName"),
        email: field(form, "email"),
      });
      if (!result.ok) return refused(result.code);
      const { before, user, link } = result.value;
      const moved = before.email !== user.email;
      await audit(
        "admin.user.updated",
        { name: `${before.firstName} ${before.lastName}`, email: before.email },
        { name: `${user.firstName} ${user.lastName}`, email: user.email },
      );
      if (!link) return done(moved ? "email" : "details");
      return done((await sendLinkEmail(link, "added")) === "sent" ? "invited" : "unsent");
    }
    case "role": {
      const result = await changeAdminRole(id, field(form, "role"));
      if (!result.ok) return refused(result.code);
      await audit(
        "admin.user.role_changed",
        { role: result.value.before.role },
        { role: result.value.user.role },
      );
      return done("role");
    }
    case "link": {
      const result = await issueAdminLink(id);
      if (!result.ok) return refused(result.code);
      const delivery = await sendLinkEmail(result.value, "sent");
      const invite = result.value.kind === "INVITE";
      await audit(invite ? "admin.user.invited_again" : "admin.user.reset_sent", undefined, {
        delivery,
      });
      return done(delivery !== "sent" ? "unsent" : invite ? "invited" : "reset");
    }
    case "disable":
    case "enable": {
      const disable = field(form, "action") === "disable";
      const result = await setAdminDisabled(id, disable);
      if (!result.ok) return refused(result.code);
      if (disable) await handOnTickets(id);
      await audit(disable ? "admin.user.disabled" : "admin.user.enabled");
      return done(disable ? "disabled" : "enabled");
    }
    case "sign_out": {
      if (!(await findAdmin(id))) return refused("missing");
      const ended = await revokeAdminSessionsFor(id, "ended_by_super_admin");
      await audit("admin.user.sessions_ended", undefined, { ended });
      return done("signed_out");
    }
    case "delete": {
      const result = await deleteAdmin(id);
      if (!result.ok) return refused(result.code);
      await handOnTickets(id);
      await audit("admin.user.deleted", {
        name: `${result.value.firstName} ${result.value.lastName}`,
        role: result.value.role,
      });
      return redirectTo(req, "/admin/admins?done=deleted");
    }
    default:
      return refused("form");
  }
}
