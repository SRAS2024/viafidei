import { type NextRequest } from "next/server";
import { z } from "zod";
import { deleteMember } from "@/lib/accounts/delete-member";
import { memberActor } from "@/lib/accounts/member-actions";
import { verifyAdminCredentials } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/audit";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { gateAdminApiCall } from "@/lib/security/admin-gate";

const deleteSchema = z.object({
  // The admin re-types their password in the confirmation dialog. This
  // is a deliberate friction point: deleting a user account wipes their
  // saved content irreversibly, so we require the admin to prove
  // they're still the principal that signed in (not a tab left open,
  // not someone walking up to an unlocked browser).
  password: z.string().min(1).max(256),
});

/**
 * DELETE /api/admin/users/:id
 *
 * Permanently removes a user account and every row that cascades from
 * it (Profile, Session, JournalEntry, Goal, Milestone, every
 * UserSaved*, PasswordResetToken, EmailVerificationToken). The Prisma
 * schema declares `onDelete: Cascade` on each child relation, and the
 * delete runs through `eraseAccountRecords` in one transaction, exactly as a
 * member's own deletion does (src/lib/accounts/delete-member.ts, which the console's
 * own form uses too).
 *
 * Guardrails:
 *   - Caller must already be a signed-in admin (`requireAdmin`).
 *   - Caller must re-type the admin password (`verifyAdminCredentials`)
 *     so a hijacked admin session cannot wipe accounts with a single
 *     click.
 *   - Admins cannot delete a User row with role=ADMIN through this
 *     endpoint — admin credentials live in env vars, not the User
 *     table, so any ADMIN-role row is a defensive safety check we
 *     refuse to honor here.
 *   - Writes an `admin.user_account.deleted` row to AdminAuditLog with the
 *     acting admin and the account id only: the Agreement promises that what
 *     remains of a deleted account carries no name or email address.
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await gateAdminApiCall(req, { permission: "accounts.delete" });
  if (!gate.ok) return gate.response;
  const { admin } = gate;

  const ip = getClientIp(req);
  const limit = await rateLimit(`admin-user-delete:${admin.username}`, RATE_POLICIES.adminWrite, {
    ipAddress: ip,
  });
  if (!limit.ok) return tooManyRequests(limit);

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError("invalid");
  const parsed = deleteSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  // Re-verify the admin password before wiping data. `requireAdmin`
  // alone only proves the session cookie is valid; this proves the
  // human is currently at the keyboard.
  const passwordOk = await verifyAdminCredentials(admin.username, parsed.data.password);
  if (!passwordOk) {
    logger.warn("admin.user_account.delete_password_invalid", {
      actor: admin.username,
      targetUserId: id,
    });
    return jsonError("unauthorized", { message: "password_invalid" });
  }

  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  let outcome: Awaited<ReturnType<typeof deleteMember>>;
  try {
    outcome = await deleteMember({ userId: id, by: memberActor(admin) });
  } catch (error) {
    logger.error("admin.user_account.delete_failed", {
      actor: admin.username,
      targetUserId: id,
      requestId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return jsonError("server_error");
  }
  if (outcome === "missing") return jsonError("not_found");
  if (outcome === "admin_role") {
    logger.warn("admin.user_account.delete_refused_admin_role", {
      actor: admin.username,
      targetUserId: id,
    });
    return jsonError("forbidden", { message: "cannot_delete_admin" });
  }

  await writeAudit({
    action: "admin.user_account.deleted",
    entityType: "User",
    entityId: id,
    actorUsername: admin.username,
    ipAddress: ip,
    userAgent: req.headers.get("user-agent"),
    requestId,
    // By id alone: what remains of a deleted account carries no name or email address
    // (Agreement section 38).
  });
  logger.info("admin.user_account.deleted", {
    actor: admin.username,
    targetUserId: id,
    requestId,
  });
  return jsonOk({ deleted: true, id });
}
