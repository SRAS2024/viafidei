import crypto from "node:crypto";

import { Prisma } from "@prisma/client";

import { clearMemberActionNotes } from "../accounts/member-actions";
import { prisma } from "../db/client";
import { isRowGone } from "../db/errors";
import { accountGone, AccountGoneError } from "../db/member";
import { logger } from "../observability";
import { markAgreementRecordsAccountDeleted } from "../legal/acceptance";
import { markOptOutsAccountDeleted } from "../legal/opt-out";
import { removeUnusedMemberPhoto } from "../media/member-photo";
import { eraseSupportConversations } from "./erase-hooks";
import { hashPassword, verifyPassword } from "./password";

/**
 * What a member can do to their own account, from the website and the apps alike:
 * change the password, log out of every device, and delete the account (Apple App Review
 * 5.1.1(v); Google Play's account-deletion policy). Routes check the session and the
 * request; these functions do the work.
 */

export type ChangePasswordOutcome = { ok: true } | { ok: false; reason: "wrong_password" };

/**
 * Change a member's password after checking the current one. Every other sign-in ends
 * (all website sessions, every app except `keepAppSessionId`, and cookies from before
 * server-side sessions, through a new credential version); outstanding reset links are
 * spent. The website route signs the current browser in again on a fresh session. An
 * account deleted meanwhile is an AccountGoneError, never a wrong password.
 */
export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  keepAppSessionId?: string;
}): Promise<ChangePasswordOutcome> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { passwordHash: true },
  });
  if (!user) throw new AccountGoneError();
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    return { ok: false, reason: "wrong_password" };
  }
  const passwordHash = await hashPassword(input.newPassword);
  const now = new Date();
  await prisma
    .$transaction([
      prisma.user.update({
        where: { id: input.userId },
        data: { passwordHash, credentialVersion: crypto.randomBytes(32).toString("base64url") },
      }),
      prisma.session.deleteMany({ where: { userId: input.userId } }),
      prisma.appSession.deleteMany({
        where: {
          userId: input.userId,
          ...(input.keepAppSessionId ? { id: { not: input.keepAppSessionId } } : {}),
        },
      }),
      prisma.passwordResetToken.updateMany({
        where: { userId: input.userId, usedAt: null },
        data: { usedAt: now },
      }),
    ])
    .catch(accountGone);
  return { ok: true };
}

/**
 * Log out of every device: every website sign-in of the account ends (cookies from before
 * server-side sessions too, through a new credential version) and every app sign-in, the
 * one that asks included. All of them or none, so what the member is told is true of every
 * device. An account deleted a moment before has no sign-ins left, which is no failure.
 */
export async function endEverySignIn(userId: string): Promise<void> {
  await prisma.$transaction((tx) => endSignInsWithin(tx, userId));
}

/** The same inside a transaction of the caller's. Returns how many devices were signed in. */
export async function endSignInsWithin(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<number> {
  await tx.user.updateMany({
    where: { id: userId },
    data: { credentialVersion: crypto.randomBytes(32).toString("base64url") },
  });
  const website = await tx.session.deleteMany({ where: { userId } });
  const apps = await tx.appSession.deleteMany({ where: { userId } });
  return website.count + apps.count;
}

/**
 * The part of deleting an account that runs inside one transaction, shared by the
 * member's own deletion (deleteAccount) and an admin's (DELETE /api/admin/users/:id), so
 * both keep the Agreement's promise (sections 37-38): the audit log keeps that something
 * happened but not who (name, address, connection details and the values recorded with
 * it removed); the User row goes with everything that cascades from it; the admins' notes
 * on the account are cleared (src/lib/accounts/member-actions.ts); the account's
 * Agreement records and arbitration opt-outs are marked deleted, by id alone, so the
 * retention sweep purges them 5 years later; a profile photo nobody else uses is removed;
 * and their support conversations are erased. Returns how many of those there were.
 */
export async function eraseAccountRecords(
  tx: Prisma.TransactionClient,
  user: { id: string; email: string; avatarMediaId: string | null },
): Promise<{ supportTickets: number }> {
  // The audit log keeps that something happened, never who it was. The recorded values
  // go too: an admin's deletion wrote the member's name and email there until 2026-12-04.
  await tx.adminAuditLog.updateMany({
    where: {
      OR: [
        { actorUserId: user.id },
        { actorUsername: user.email },
        { entityType: { in: ["User", "Profile"] }, entityId: user.id },
      ],
    },
    data: {
      actorUsername: null,
      ipAddress: null,
      userAgent: null,
      previousValue: Prisma.DbNull,
      newValue: Prisma.DbNull,
    },
  });
  await tx.user.delete({ where: { id: user.id } });
  // What admins did to the account stays by its id alone; their notes may name somebody.
  await clearMemberActionNotes(tx, user.id);
  // Agreement records stay, by account id alone, for 5 years from now (section 37).
  await markAgreementRecordsAccountDeleted(user.id, tx);
  await markOptOutsAccountDeleted(user.id, tx);
  if (user.avatarMediaId) await removeUnusedMemberPhoto(tx, user.avatarMediaId);
  // After the User row: a request being filed at this moment waits for it, or is found here.
  return { supportTickets: await eraseSupportConversations(tx, user.id) };
}

export type DeleteAccountOutcome = { ok: true } | { ok: false; reason: "wrong_password" };

/**
 * Delete a member's account and everything that is theirs, at once: the profile and
 * its settings, journal entries, goals and their checklists, milestones, the days they
 * prayed (their prayer streak), favorites, saved readings, every website and app sign-in,
 * reset and verification links (all `onDelete: Cascade` from User), a profile photo nobody
 * else uses, the member's name, address and connection details in the audit log, and their
 * Via Fidei support conversations. A record that an account was deleted, by its id alone,
 * is kept, and so are the account's Agreement records, marked deleted so they are purged 5 years later (Agreement section 37).
 *
 * Asked twice at once (a double press, or an app asking again because the answer did not
 * come), the second finds the account gone and answers as the first: it is deleted.
 */
export async function deleteAccount(input: {
  userId: string;
  currentPassword: string;
}): Promise<DeleteAccountOutcome> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      role: true,
      email: true,
      passwordHash: true,
      profile: { select: { avatarMediaId: true } },
    },
  });
  if (!user || user.role !== "USER") throw new AccountGoneError();
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    return { ok: false, reason: "wrong_password" };
  }
  const avatarId = user.profile?.avatarMediaId ?? null;

  let supportTickets: number;
  try {
    ({ supportTickets } = await prisma.$transaction(async (tx) => {
      const erased = await eraseAccountRecords(tx, {
        id: user.id,
        email: user.email,
        avatarMediaId: avatarId,
      });
      await tx.adminAuditLog.create({
        data: { action: "member.account.deleted", entityType: "User", entityId: user.id },
      });
      return erased;
    }));
  } catch (error) {
    // The other one has recorded the deletion.
    if (isRowGone(error)) return { ok: true };
    throw error;
  }

  logger.info("account.deleted", { userId: user.id, supportTickets });
  return { ok: true };
}
