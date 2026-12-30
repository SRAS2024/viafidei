import { type NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { verifyAdminCredentials } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/audit";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { sendQueuedSupportErase } from "@/lib/support/outbox";
import { eraseAccountRecords } from "@/lib/auth/account";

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
 * member's own deletion does.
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
  const target = await prisma.user.findUnique({
    where: { id: id },
    select: {
      id: true,
      email: true,
      role: true,
      profile: { select: { avatarMediaId: true } },
    },
  });
  if (!target) return jsonError("not_found");
  if (target.role === "ADMIN") {
    // Defense-in-depth. There should be no ADMIN-role rows because
    // admin auth uses env vars; if one exists it's likely a seed or
    // misconfiguration and deleting it through the user-management UI
    // would be confusing.
    logger.warn("admin.user_account.delete_refused_admin_role", {
      actor: admin.username,
      targetUserId: target.id,
    });
    return jsonError("forbidden", { message: "cannot_delete_admin" });
  }

  let supportEraseId: string | null = null;
  try {
    // The same erase as a member's own deletion (src/lib/auth/account.ts): cascading
    // deletes wipe Profile, Session, JournalEntry, Goal, Milestone, every UserSaved*,
    // PasswordResetToken and EmailVerificationToken (`onDelete: Cascade`); the audit
    // log loses the member's name, address and connection details; the Agreement
    // records and opt-outs are marked deleted for the 5-year clock (section 37); and
    // the support erase is queued, committing with the deletion.
    const erased = await prisma.$transaction(async (tx) =>
      eraseAccountRecords(tx, {
        id: target.id,
        email: target.email,
        avatarMediaId: target.profile?.avatarMediaId ?? null,
      }),
    );
    supportEraseId = erased?.supportEraseId ?? null;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      // Concurrent delete — already gone. Treat as success so the
      // admin UI doesn't show a misleading error.
      return jsonOk({ deleted: true, id: target.id });
    }
    const message = error instanceof Error ? error.message : "unknown_error";
    logger.error("admin.user_account.delete_failed", {
      actor: admin.username,
      targetUserId: target.id,
      requestId,
      message,
    });
    return jsonError("server_error");
  }

  // Their support conversations at Averentium's desk go too (their requests still waiting
  // to be sent were withdrawn in the transaction). Never throws; when the desk cannot be
  // reached the erase waits in the support outbox and is retried until it is delivered.
  const support = supportEraseId
    ? await sendQueuedSupportErase(supportEraseId, target.id)
    : { outcome: "queued" as const };
  if (support.outcome !== "erased") {
    logger.warn("admin.user_account.support_erase_pending", {
      targetUserId: target.id,
      requestId,
      outcome: support.outcome,
    });
  }

  await writeAudit({
    action: "admin.user_account.deleted",
    entityType: "User",
    entityId: target.id,
    actorUsername: admin.username,
    ipAddress: ip,
    userAgent: req.headers.get("user-agent"),
    requestId,
    // By id alone: what remains of a deleted account carries no name or email address
    // (Agreement section 38).
  });
  logger.info("admin.user_account.deleted", {
    actor: admin.username,
    targetUserId: target.id,
    requestId,
  });
  return jsonOk({ deleted: true, id: target.id });
}
