/**
 * Erasures that belong to other parts of Via Fidei, called by deleteAccount
 * (./account.ts) after the account row itself is gone.
 */

export type SupportErasure = "erased" | "queued" | "failed" | "none";

/**
 * Erase the member's Via Fidei support conversations (kept on the Averentium support
 * desk). TODO(give-support lane): this is a no-op until that lane merges; it then
 * points this at its implementation, e.g.
 *   return (await import("@/lib/support/outbox")).eraseSupportConversations(userId);
 * which never throws and answers erased | queued | failed.
 */
export async function eraseSupportConversations(userId: string): Promise<SupportErasure> {
  void userId;
  return "none";
}
