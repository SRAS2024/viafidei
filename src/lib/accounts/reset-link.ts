import { recordMemberAction, type MemberActor } from "@/lib/accounts/member-actions";
import { issuePasswordResetToken, withdrawPasswordResetToken } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { sendPasswordResetEmail } from "@/lib/email";
import { logger } from "@/lib/observability/logger";
import { privateKeyPart, rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";

/**
 * "Send a password reset link" on an account's page: the same email as "Forgot password", to
 * the account's own address and nowhere else. The admin never sees the link.
 *
 * As many as a member may ask for (three in 15 minutes, a link's life), and counted apart
 * from the member's own, which an admin's must not use up. The account's name is what the
 * email greets; nothing in it says who asked.
 */
export async function sendMemberResetLink(input: {
  userId: string;
  by: MemberActor;
}): Promise<"sent" | "unsent" | "on_hold" | "waiting" | "missing"> {
  const user = await prisma.user.findFirst({ where: { id: input.userId, role: "USER" } });
  if (!user) return "missing";
  if (user.heldAt) return "on_hold";
  const allowance = await rateLimit(
    `admin-reset-address:${privateKeyPart(user.email)}`,
    RATE_POLICIES.passwordResetAddress,
    { userId: user.id },
  );
  if (!allowance.ok) return "waiting";

  let token: string | null = null;
  try {
    const issued = await issuePasswordResetToken(user.id);
    token = issued.token;
    const sent = await sendPasswordResetEmail({ user, token, expiresAt: issued.expiresAt });
    if (!sent.ok || sent.delivery === "skipped") {
      await withdrawPasswordResetToken(token);
      logger.error("admin.member.reset_link_unsent", {
        userId: user.id,
        reason: sent.ok ? "not_configured" : sent.reason,
      });
      return "unsent";
    }
  } catch (error) {
    // A link nobody was sent must not wait in the database as if somebody had been.
    if (token) await withdrawPasswordResetToken(token);
    logger.error("admin.member.reset_link_failed", {
      userId: user.id,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return "unsent";
  }
  await recordMemberAction(prisma, { userId: user.id, kind: "reset-link", by: input.by });
  return "sent";
}
