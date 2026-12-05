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

const queueSupportErasure = vi.fn();
const sendSupportErasure = vi.fn();
vi.mock("@/lib/auth/erase-hooks", () => ({
  queueSupportErasure: (...args: unknown[]) => queueSupportErasure(...args),
  sendSupportErasure: (...args: unknown[]) => sendSupportErasure(...args),
}));

import { deleteAccount } from "@/lib/auth/account";

beforeEach(() => {
  events.length = 0;
  queueSupportErasure.mockReset();
  sendSupportErasure.mockReset();
  queueSupportErasure.mockImplementation(async () => {
    events.push("support.queue");
    return "erase-9";
  });
  sendSupportErasure.mockImplementation(async () => {
    events.push("support.send");
    return "erased";
  });
});

describe("deleting one's own account", () => {
  it("queues the support erase in the deletion's transaction and sends it after the commit", async () => {
    await expect(deleteAccount({ userId: "u1", currentPassword: "right" })).resolves.toEqual({
      ok: true,
      support: "erased",
    });
    expect(queueSupportErasure).toHaveBeenCalledWith(tx, "u1");
    expect(sendSupportErasure).toHaveBeenCalledWith("erase-9", "u1");
    const at = (name: string) => events.indexOf(name);
    expect(at("support.queue")).toBeGreaterThan(at("user.delete"));
    expect(at("support.queue")).toBeLessThan(at("tx.commit"));
    expect(at("support.send")).toBeGreaterThan(at("tx.commit"));
  });

  it("is not reported done, and sends nothing, when the erase cannot be queued", async () => {
    queueSupportErasure.mockRejectedValue(new Error("SupportOutbox unavailable"));
    await expect(deleteAccount({ userId: "u1", currentPassword: "right" })).rejects.toThrow(
      "SupportOutbox unavailable",
    );
    expect(sendSupportErasure).not.toHaveBeenCalled();
    expect(events).not.toContain("tx.commit");
  });
});
