// Integration: the Agreement's records against a real Postgres. A deleted account's
// acceptances are kept, marked, for 5 years and then purged by the daily retention sweep,
// which also ages out error logs (90 days) and security records (1 year), as the
// Agreement's section 37 says. The database's own guard agrees with the sweep.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database.

import { randomBytes } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { runRetentionSweep } from "@/lib/data/retention";
import {
  ensureAgreementVersionStored,
  markAgreementRecordsAccountDeleted,
  resetAgreementStoreForTests,
} from "@/lib/legal/acceptance";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

const PREFIX = `int-agreement-${randomBytes(3).toString("hex")}`;
const DAY = 24 * 60 * 60 * 1000;

function record(userId: string, accountDeletedAt: Date | null) {
  return prisma.agreementAcceptance.create({
    data: {
      userId,
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      shownLocale: "en",
      shownSha256: englishAgreement().sha256,
      locale: "en",
      consents: { agreement: true, faith: true },
      method: "web-signup",
      platform: "web",
      accountDeletedAt,
    },
  });
}

afterAll(async () => {
  await prisma.errorLog.deleteMany({ where: { kind: PREFIX } });
  await prisma.securityEvent.deleteMany({ where: { eventType: PREFIX } });
});

describe("Agreement records and the retention sweep", () => {
  it("stores the current version once, and finds it the same next time", async () => {
    resetAgreementStoreForTests();
    expect(await ensureAgreementVersionStored()).toBe(true);
    resetAgreementStoreForTests();
    expect(await ensureAgreementVersionStored()).toBe(true);
    expect(
      await prisma.agreementVersion.count({ where: { version: AGREEMENT_VERSION, locale: "en" } }),
    ).toBe(1);
  });

  it("marks a deleted account's records and purges them only after 5 years", async () => {
    const now = new Date();
    const old = await record(`${PREFIX}-old`, new Date(now.getTime() - 6 * 366 * DAY));
    const recent = await record(`${PREFIX}-recent`, new Date(now.getTime() - 4 * 365 * DAY));
    const live = await record(`${PREFIX}-live`, null);
    expect(await markAgreementRecordsAccountDeleted(`${PREFIX}-live`, prisma, now)).toBe(1);

    await prisma.errorLog.create({
      data: {
        source: "test",
        kind: PREFIX,
        message: "old",
        severity: "info",
        occurredAt: new Date(now.getTime() - 91 * DAY),
      },
    });
    await prisma.errorLog.create({
      data: { source: "test", kind: PREFIX, message: "new", severity: "info" },
    });
    await prisma.securityEvent.create({
      data: {
        eventType: PREFIX,
        classification: "Suspicious",
        severity: "warning",
        createdAt: new Date(now.getTime() - 366 * DAY),
      },
    });

    const report = await runRetentionSweep(now);
    expect(report.expiredAgreementRecords).toBeGreaterThanOrEqual(1);
    const ids = (
      await prisma.agreementAcceptance.findMany({
        where: { id: { in: [old.id, recent.id, live.id] } },
        select: { id: true, accountDeletedAt: true },
      })
    ).map((r) => r.id);
    expect(ids).not.toContain(old.id);
    expect(ids).toContain(recent.id);
    expect(ids).toContain(live.id);
    expect(
      await prisma.errorLog.findMany({ where: { kind: PREFIX }, select: { message: true } }),
    ).toEqual([{ message: "new" }]);
    expect(await prisma.securityEvent.count({ where: { eventType: PREFIX } })).toBe(0);

    // The database refuses to purge early, whatever asks.
    await expect(prisma.agreementAcceptance.delete({ where: { id: recent.id } })).rejects.toThrow(
      /kept until 5 years/,
    );
  });
  it("gives the records of an account deleted outside the app their 5-year clock", async () => {
    const now = new Date();
    // A member whose account row is gone, deleted by a script, never got accountDeletedAt.
    const orphan = await record(`${PREFIX}-gone`, null);
    // A member who still exists keeps an open record.
    const user = await prisma.user.create({
      data: {
        email: `${PREFIX}-kept@example.com`,
        passwordHash: "x",
        firstName: "Kept",
        lastName: "Member",
      },
    });
    const kept = await record(user.id, null);
    try {
      const report = await runRetentionSweep(now);
      expect(report.orphanedAgreementRecordsMarked).toBeGreaterThanOrEqual(1);
      const rows = await prisma.agreementAcceptance.findMany({
        where: { id: { in: [orphan.id, kept.id] } },
        select: { id: true, accountDeletedAt: true },
      });
      expect(rows.find((r) => r.id === orphan.id)?.accountDeletedAt).not.toBeNull();
      expect(rows.find((r) => r.id === kept.id)?.accountDeletedAt).toBeNull();
    } finally {
      await markAgreementRecordsAccountDeleted(user.id, prisma, now);
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
