import { eraseSupportConversations as eraseAtSupportDesk } from "@/lib/support/outbox";

/**
 * Erasures that belong to other parts of Via Fidei, called by deleteAccount
 * (./account.ts) after the account row itself is gone. Every self-service deletion
 * (website Settings, the apps' DELETE /api/v1/me) goes through deleteAccount; the
 * admin delete route (/api/admin/users/[id]) calls the support erase itself.
 */

export type SupportErasure = "erased" | "queued" | "failed";

/**
 * Erase the member's Via Fidei support conversations, kept on Averentium's support
 * desk (src/lib/support/outbox.ts): requests still waiting to be sent are withdrawn
 * and the desk is asked to erase the rest; when the desk cannot be reached the erase
 * waits in the support outbox and is retried. Never throws.
 */
export async function eraseSupportConversations(userId: string): Promise<SupportErasure> {
  const { outcome } = await eraseAtSupportDesk(userId);
  return outcome;
}
