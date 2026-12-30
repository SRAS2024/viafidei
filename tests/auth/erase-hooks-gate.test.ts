import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";

import { eraseSupportConversations } from "@/lib/auth/erase-hooks";

/**
 * Settings, the public /account-deletion page (Google Play's deletion URL) and docs/api-v1.md
 * §7.4 tell members that deleting their account erases their Via Fidei support conversations,
 * so the account-deletion hook must erase them, in the deletion's own transaction.
 */
describe("account deletion erases support conversations", () => {
  it("takes the member's tickets and the requests still waiting to be filed", async () => {
    const tx = {
      supportOutbox: { deleteMany: vi.fn(async () => ({ count: 1 })) },
      supportTicket: { deleteMany: vi.fn(async () => ({ count: 2 })) },
    };
    const erased = await eraseSupportConversations(
      tx as unknown as Prisma.TransactionClient,
      "user-42",
    );
    expect(erased).toBe(2);
    expect(tx.supportOutbox.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-42" } });
    expect(tx.supportTicket.deleteMany).toHaveBeenCalledWith({ where: { memberId: "user-42" } });
  });
});
