import type { Prisma } from "@prisma/client";

import { eraseMemberSupport } from "@/lib/support/erase";

/**
 * Erasures that belong to other parts of Via Fidei, run inside every account deletion's own
 * transaction (eraseAccountRecords in ./account.ts), so they commit with it or not at all.
 */

/** The member's support tickets and requests still waiting to be filed; how many tickets went. */
export function eraseSupportConversations(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<number> {
  return eraseMemberSupport(tx, userId);
}
