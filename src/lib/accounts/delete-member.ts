import {
  recordMemberAction,
  type DeleteReason,
  type MemberActor,
} from "@/lib/accounts/member-actions";
import { eraseAccountRecords } from "@/lib/auth/account";
import { prisma } from "@/lib/db/client";
import { isRowGone } from "@/lib/db/errors";

/**
 * An admin's deletion of a member's account, for the console's form and for
 * DELETE /api/admin/users/:id. Both have asked for the admin's password again first.
 *
 * The same erase as a member's own deletion (src/lib/auth/account.ts): everything that hangs
 * from the account goes with it, the audit log loses the member's name, address and connection
 * details, the Agreement records are marked deleted for their 5 years (section 37), and the
 * support conversations are erased. One row stays in the moderation log, by the account's id
 * alone.
 *
 * "admin_role": a User row with the role ADMIN is no member, and is never deleted here. An
 * account that somebody else deleted in the same moment counts as deleted.
 */
export async function deleteMember(input: {
  userId: string;
  by: MemberActor;
  reason?: DeleteReason;
}): Promise<"deleted" | "missing" | "admin_role"> {
  const target = await prisma.user.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      email: true,
      role: true,
      profile: { select: { avatarMediaId: true } },
    },
  });
  if (!target) return "missing";
  if (target.role === "ADMIN") return "admin_role";
  try {
    await prisma.$transaction(async (tx) => {
      await eraseAccountRecords(tx, {
        id: target.id,
        email: target.email,
        avatarMediaId: target.profile?.avatarMediaId ?? null,
      });
      await recordMemberAction(tx, {
        userId: target.id,
        kind: "deleted",
        reason: input.reason,
        by: input.by,
      });
    });
  } catch (error) {
    if (!isRowGone(error)) throw error;
  }
  return "deleted";
}
