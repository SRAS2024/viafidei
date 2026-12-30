import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

import { prismaMock } from "../helpers/prisma-mock";
import { eraseAccountRecords } from "@/lib/auth/account";
import { markOrphanedLegalRecords, scrubAuditRowsOfDeletedAccounts } from "@/lib/data/retention";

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
    memberAction: { updateMany: fn("notes.clear") },
    agreementAcceptance: { updateMany: fn("agreement.mark") },
    legalOptOut: { updateMany: fn("optOut.mark") },
    profile: { count: fn("profile.count", counts.profile ?? 0) },
    entityMediaLink: { count: fn("link.count", counts.linked ?? 0) },
    mediaAsset: { deleteMany: fn("media.delete") },
    supportOutbox: { deleteMany: fn("support.withdraw") },
    supportTicket: { deleteMany: fn("support.erase", { count: 3 }) },
  };
  return { tx: tx as unknown as Prisma.TransactionClient, raw: tx, calls };
}

describe("eraseAccountRecords (shared by the member's and the admin's deletion)", () => {
  it("scrubs the audit log, deletes the user, marks Agreement records and opt-outs, and erases the support tickets", async () => {
    const { tx, raw, calls } = fakeTx();
    const result = await eraseAccountRecords(tx, { id: "u1", email: "a@b.c", avatarMediaId: null });
    expect(calls).toEqual([
      "audit.scrub",
      "user.delete",
      "notes.clear",
      "agreement.mark",
      "optOut.mark",
      "support.withdraw",
      "support.erase",
    ]);
    expect(raw.adminAuditLog.updateMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { actorUserId: "u1" },
          { actorUsername: "a@b.c" },
          { entityType: { in: ["User", "Profile"] }, entityId: "u1" },
        ],
      },
      // The values recorded go too: an admin's deletion wrote the name and email there.
      data: {
        actorUsername: null,
        ipAddress: null,
        userAgent: null,
        previousValue: Prisma.DbNull,
        newValue: Prisma.DbNull,
      },
    });
    // What admins did to the account stays, by its id alone: their notes may name somebody.
    expect(raw.memberAction.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", note: { not: null } },
      data: { note: null },
    });
    // After the account, so a request being filed at that moment is either found or never filed.
    expect(raw.supportTicket.deleteMany).toHaveBeenCalledWith({ where: { memberId: "u1" } });
    expect(result.supportTickets).toBe(3);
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
    // A member's photo only: the attribution and an image written out as a data URL.
    expect(unused.raw.mediaAsset.deleteMany).toHaveBeenCalledWith({
      where: { id: "m1", attribution: "User upload", url: { startsWith: "data:image/" } },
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

// Until 2026-12-04 an admin's deletion wrote the member's name and email into the audit
// row's previousValue, and nothing ever cleared it (the 2026-11-14 clean-up of about 400
// accounts, made with real strangers' addresses, among them). Section 38 promises that
// what remains of a deleted account is "a record, without your name or email address".
describe("scrubAuditRowsOfDeletedAccounts", () => {
  it("clears the values (and a member's own details) on rows about accounts that are gone", async () => {
    const executeRaw = vi.fn().mockResolvedValueOnce(378);
    (prismaMock as unknown as { $executeRaw: typeof executeRaw }).$executeRaw = executeRaw;
    await expect(scrubAuditRowsOfDeletedAccounts()).resolves.toBe(378);
    const sql = (executeRaw.mock.calls[0]![0] as string[]).join("?");
    expect(sql).toContain('UPDATE "AdminAuditLog"');
    expect(sql).toContain('"previousValue" = NULL');
    expect(sql).toContain('"newValue" = NULL');
    // Only rows about accounts, and only accounts that no longer exist.
    expect(sql).toContain("\"entityType\" IN ('User', 'Profile')");
    expect(sql).toContain('NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = a."entityId")');
    // An administrator's own identity on an admin action is kept; a member's is not.
    expect(sql).toMatch(
      /"actorUsername" = CASE WHEN a\."action" LIKE 'admin\.%' THEN a\."actorUsername" END/,
    );
    // Rows already clear are left alone (the sweep runs every day).
    expect(sql).toContain('a."previousValue" IS NOT NULL');
    expect(executeRaw.mock.calls[0]!.length).toBe(1);
  });
});
