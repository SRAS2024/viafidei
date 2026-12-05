import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";

import { prismaMock } from "../helpers/prisma-mock";
import { eraseAccountRecords } from "@/lib/auth/account";
import { markOrphanedLegalRecords } from "@/lib/data/retention";

vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

function fakeTx(counts: { profile?: number; linked?: number } = {}) {
  const calls: string[] = [];
  const fn = (name: string, value: unknown = { count: 1 }) =>
    vi.fn(async () => {
      calls.push(name);
      return value;
    });
  const tx = {
    adminAuditLog: { updateMany: fn("audit.scrub") },
    user: { delete: fn("user.delete", {}) },
    agreementAcceptance: { updateMany: fn("agreement.mark") },
    legalOptOut: { updateMany: fn("optOut.mark") },
    profile: { count: fn("profile.count", counts.profile ?? 0) },
    entityMediaLink: { count: fn("link.count", counts.linked ?? 0) },
    mediaAsset: { deleteMany: fn("media.delete") },
  };
  return { tx: tx as unknown as Prisma.TransactionClient, raw: tx, calls };
}

describe("eraseAccountRecords (shared by the member's and the admin's deletion)", () => {
  it("scrubs the audit log, deletes the user, then marks Agreement records and opt-outs", async () => {
    const { tx, raw, calls } = fakeTx();
    await eraseAccountRecords(tx, { id: "u1", email: "a@b.c", avatarMediaId: null });
    expect(calls).toEqual(["audit.scrub", "user.delete", "agreement.mark", "optOut.mark"]);
    expect(raw.adminAuditLog.updateMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { actorUserId: "u1" },
          { actorUsername: "a@b.c" },
          { entityType: { in: ["User", "Profile"] }, entityId: "u1" },
        ],
      },
      data: { actorUsername: null, ipAddress: null, userAgent: null },
    });
    expect(raw.agreementAcceptance.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", accountDeletedAt: null } }),
    );
    expect(raw.legalOptOut.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", accountDeletedAt: null } }),
    );
  });

  it("removes a profile photo nobody else uses, and keeps one still in use", async () => {
    const unused = fakeTx();
    await eraseAccountRecords(unused.tx, { id: "u1", email: "a@b.c", avatarMediaId: "m1" });
    expect(unused.raw.mediaAsset.deleteMany).toHaveBeenCalledWith({
      where: { id: "m1", attribution: "User upload" },
    });
    const used = fakeTx({ profile: 1 });
    await eraseAccountRecords(used.tx, { id: "u1", email: "a@b.c", avatarMediaId: "m1" });
    expect(used.raw.mediaAsset.deleteMany).not.toHaveBeenCalled();
  });
});

describe("markOrphanedLegalRecords", () => {
  it("gives records of accounts deleted elsewhere their 5-year clock, and only those", async () => {
    const executeRaw = vi.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    (prismaMock as unknown as { $executeRaw: typeof executeRaw }).$executeRaw = executeRaw;
    const now = new Date("2026-12-05T00:00:00Z");
    await expect(markOrphanedLegalRecords(now)).resolves.toEqual({
      agreementRecords: 2,
      optOuts: 1,
    });
    const [agreementSql, optOutSql] = executeRaw.mock.calls.map((c) =>
      (c[0] as string[]).join("?"),
    );
    expect(agreementSql).toContain('UPDATE "AgreementAcceptance"');
    expect(agreementSql).toContain('"accountDeletedAt" IS NULL');
    expect(agreementSql).toContain('NOT EXISTS (SELECT 1 FROM "User"');
    expect(optOutSql).toContain('UPDATE "LegalOptOut"');
    expect(optOutSql).toContain('"userId" IS NOT NULL');
    expect(executeRaw.mock.calls[0][1]).toBe(now);
  });
});
