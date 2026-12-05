import type { Prisma } from "@prisma/client";

import {
  eraseSupportConversations as eraseAtSupportDesk,
  queueSupportErase,
  sendQueuedSupportErase,
} from "@/lib/support/outbox";

/**
 * Erasures that belong to other parts of Via Fidei. Every account deletion (website
 * Settings and the apps' DELETE /api/v1/me through deleteAccount, and the admin delete
 * route) queues the support erase inside its own transaction (queueSupportErasure, from
 * eraseAccountRecords in ./account.ts) and sends it once the account row is gone
 * (sendSupportErasure).
 */

export type SupportErasure = "erased" | "queued" | "failed";

/**
 * Inside the deletion's transaction: withdraw the member's support requests still waiting
 * to be sent, and queue the erase of their conversations on Averentium's support desk
 * (src/lib/support/outbox.ts), so it commits with the deletion or not at all. Returns the
 * id to hand to sendSupportErasure after the commit.
 */
export function queueSupportErasure(tx: Prisma.TransactionClient, userId: string): Promise<string> {
  return queueSupportErase(tx, userId);
}

/**
 * After the commit: ask the desk to erase now; when it cannot be reached the erase waits
 * in the support outbox and is retried until it is delivered. Never throws.
 */
export async function sendSupportErasure(eraseId: string, userId: string): Promise<SupportErasure> {
  const { outcome } = await sendQueuedSupportErase(eraseId, userId);
  return outcome;
}

/**
 * Erase the member's Via Fidei support conversations outside a deletion's transaction:
 * requests still waiting to be sent are withdrawn and the desk is asked to erase the
 * rest; when the desk cannot be reached the erase waits in the support outbox and is
 * retried. Never throws.
 */
export async function eraseSupportConversations(userId: string): Promise<SupportErasure> {
  const { outcome } = await eraseAtSupportDesk(userId);
  return outcome;
}
