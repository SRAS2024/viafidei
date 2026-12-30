import type { Prisma } from "@prisma/client";

/**
 * Everything a member wrote to Support, erased with their account: their tickets, the whole
 * conversation of each (replies, notes, files and any block that stood on them), and requests
 * still waiting to be filed. Always inside the deletion's own transaction and after the User
 * row is deleted, so it commits with the deletion or not at all, and a request being filed at
 * that moment is either found here or never filed (./intake.ts holds the row).
 *
 * A ticket that came by email belongs to an address, not to an account: it stays, like any
 * other person's email, for as long as tickets are kept (./retention.ts).
 */
export async function eraseMemberSupport(
  tx: Prisma.TransactionClient,
  memberId: string,
): Promise<number> {
  await tx.supportOutbox.deleteMany({ where: { userId: memberId } });
  const { count } = await tx.supportTicket.deleteMany({ where: { memberId } });
  return count;
}
