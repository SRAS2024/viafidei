import { type NextRequest } from "next/server";

import { deleteMember } from "@/lib/accounts/delete-member";
import {
  answerProblem,
  auditMemberAction,
  type MemberRouteContext,
} from "@/lib/accounts/form-answers";
import { isDeleteReason, memberActor } from "@/lib/accounts/member-actions";
import { field, openAdminForm } from "@/lib/admin/form-routes";
import { verifyAdminCredentials } from "@/lib/auth/admin";
import { logger } from "@/lib/observability/logger";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/**
 * Deletes a member's account for good, from the form on its page. The guards are those of
 * DELETE /api/admin/users/:id, which stays: the admin's password again, so that a console
 * left open on a desk deletes nobody, and the same limit on trying it.
 */
export async function POST(req: NextRequest, { params }: MemberRouteContext) {
  const opened = await openAdminForm(req, "accounts.delete");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { userId } = await params;

  const reason = field(form, "reason");
  if (!isDeleteReason(reason)) return answerProblem(req, userId, "reason", "delete");
  const limit = await rateLimit(`admin-user-delete:${admin.username}`, RATE_POLICIES.adminWrite, {
    ipAddress: getClientIpOrNull(req),
  });
  if (!limit.ok) return answerProblem(req, userId, "attempts", "delete");
  const password = field(form, "password", { raw: true });
  if (!password || !(await verifyAdminCredentials(admin.username, password))) {
    logger.warn("admin.user_account.delete_password_invalid", {
      actor: admin.username,
      targetUserId: userId,
    });
    return answerProblem(req, userId, "password", "delete");
  }

  let outcome: Awaited<ReturnType<typeof deleteMember>>;
  try {
    outcome = await deleteMember({ userId, by: memberActor(admin), reason });
  } catch (error) {
    logger.error("admin.user_account.delete_failed", {
      actor: admin.username,
      targetUserId: userId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return answerProblem(req, userId, "failed", "delete");
  }
  if (outcome === "missing") return answerProblem(req, userId, outcome);
  if (outcome === "admin_role") return redirectTo(req, "/admin/accounts?problem=admin_role");
  await auditMemberAction(req, admin, {
    action: "admin.user_account.deleted",
    userId,
    details: { reason },
  });
  return redirectTo(req, "/admin/accounts?done=deleted");
}
