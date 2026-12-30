/**
 * A member's own deletion (website Settings, the apps' DELETE /api/v1/me) queues the erase
 * of their support conversations INSIDE the deletion's transaction and sends it after the
 * commit. Before 2026-12-05 the erase was written after the commit: a restart in between,
 * or a failed insert, lost it while the member was told their conversations were gone.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const { events, tx, prismaStub } = vi.hoisted(() => {
  const events: string[] = [];
  const op = (name: string, value: unknown = { count: 1 }) =>
    vi.fn(async () => {
      events.push(name);
      return value;
    });
  const tx = {
    adminAuditLog: { updateMany: op("audit.scrub"), create: op("audit.deleted", {}) },
    user: { delete: op("user.delete", {}) },
    memberAction: { updateMany: op("notes.clear") },
    agreementAcceptance: { updateMany: op("agreement.mark") },
    legalOptOut: { updateMany: op("optOut.mark") },
    profile: { count: op("profile.count", 0) },
    entityMediaLink: { count: op("link.count", 0) },
    mediaAsset: { deleteMany: op("media.delete") },
  };
  const prismaStub = {
    user: {
      findUnique: vi.fn(async () => ({
        id: "u1",
        role: "USER",
        email: "emma@example.com",
        passwordHash: "argon2-hash",
        profile: { avatarMediaId: null },
      })),
    },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => {
      events.push("tx.begin");
      const result = await fn(tx);
      events.push("tx.commit");
      return result;
    }),
  };
  return { events, tx, prismaStub };
});

vi.mock("@/lib/db/client", () => ({ prisma: prismaStub }));
vi.mock("@/lib/db", () => ({ prisma: prismaStub }));
vi.mock("@/lib/auth/password", () => ({
  verifyPassword: vi.fn(async () => true),
  hashPassword: vi.fn(),
}));

const eraseSupportConversations = vi.fn();
vi.mock("@/lib/auth/erase-hooks", () => ({
  eraseSupportConversations: (...args: unknown[]) => eraseSupportConversations(...args),
}));

import { deleteAccount } from "@/lib/auth/account";

beforeEach(() => {
  events.length = 0;
  eraseSupportConversations.mockReset().mockImplementation(async () => {
    events.push("support.erase");
    return 2;
  });
});

describe("deleting one's own account", () => {
  it("erases the member's support tickets in the deletion's transaction, after the account", async () => {
    await expect(deleteAccount({ userId: "u1", currentPassword: "right" })).resolves.toEqual({
      ok: true,
    });
    expect(eraseSupportConversations).toHaveBeenCalledWith(tx, "u1");
    const at = (name: string) => events.indexOf(name);
    expect(at("support.erase")).toBeGreaterThan(at("user.delete"));
    expect(at("support.erase")).toBeLessThan(at("tx.commit"));
  });

  it("is not done when the tickets cannot be erased", async () => {
    eraseSupportConversations.mockRejectedValue(new Error("SupportTicket unavailable"));
    await expect(deleteAccount({ userId: "u1", currentPassword: "right" })).rejects.toThrow(
      "SupportTicket unavailable",
    );
    expect(events).not.toContain("tx.commit");
  });
});
