/**
 * Arbitration opt-outs (Agreement sections 21(l), 31(k), 37): recorded from the support
 * ticket, kept by a keyed fingerprint of the address, judged against the first
 * acceptance, append-only, and purged only 5 years after the account is deleted.
 */
import { randomBytes } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import {
  markOptOutsAccountDeleted,
  optOutEmailHmac,
  optOutsForEmail,
  purgeExpiredOptOuts,
  recordArbitrationOptOut,
} from "@/lib/legal/opt-out";

const TAG = `int-optout-${randomBytes(3).toString("hex")}`;
const DAY = 24 * 60 * 60 * 1000;
const userIds: string[] = [];

async function member(acceptedAt: Date) {
  const user = await prisma.user.create({
    data: {
      email: `${TAG}-${userIds.length}@example.test`,
      passwordHash: "x",
      firstName: "Test",
      lastName: "Member",
    },
  });
  userIds.push(user.id);
  await prisma.agreementAcceptance.create({
    data: {
      userId: user.id,
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      shownLocale: "en",
      shownSha256: englishAgreement().sha256,
      locale: "en",
      consents: { agreement: true, faith: true },
      method: "web-signup",
      platform: "web",
      acceptedAt,
    },
  });
  return user;
}

afterAll(async () => {
  // Test rows only: the guard is lifted for this table while they are removed.
  await prisma.$executeRawUnsafe(`ALTER TABLE "LegalOptOut" DISABLE TRIGGER "LegalOptOut_guard"`);
  await prisma.legalOptOut.deleteMany({ where: { recordedBy: TAG } });
  await prisma.$executeRawUnsafe(`ALTER TABLE "LegalOptOut" ENABLE TRIGGER "LegalOptOut_guard"`);
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "AgreementAcceptance" DISABLE TRIGGER "AgreementAcceptance_guard"`,
  );
  await prisma.agreementAcceptance.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "AgreementAcceptance" ENABLE TRIGGER "AgreementAcceptance_guard"`,
  );
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("arbitration opt-outs", () => {
  it("records an opt-out in time, by account and fingerprint, never the address", async () => {
    const now = new Date();
    const user = await member(new Date(now.getTime() - 10 * DAY));
    const got = await recordArbitrationOptOut({
      email: ` ${user.email.toUpperCase()} `,
      receivedAt: now,
      ticketRef: "Via Fidei #7",
      recordedBy: TAG,
    });
    expect(got.userId).toBe(user.id);
    expect(got.inTime).toBe(true);
    const row = await prisma.legalOptOut.findUniqueOrThrow({ where: { id: got.id } });
    expect(row.emailHmac).toBe(optOutEmailHmac(user.email));
    expect(JSON.stringify(row)).not.toContain(user.email);
    expect((await optOutsForEmail(user.email)).map((r) => r.id)).toContain(got.id);
  });

  it("marks one that came after 30 days as late, and keeps one with no account", async () => {
    const now = new Date();
    const user = await member(new Date(now.getTime() - 31 * DAY));
    const late = await recordArbitrationOptOut({
      email: user.email,
      receivedAt: now,
      recordedBy: TAG,
    });
    expect(late.inTime).toBe(false);
    const stranger = await recordArbitrationOptOut({
      email: `${TAG}-nobody@example.test`,
      receivedAt: now,
      recordedBy: TAG,
    });
    expect(stranger.userId).toBeNull();
    expect(stranger.inTime).toBeNull();
  });

  it("is append-only, survives the account, and goes 5 years after deletion", async () => {
    const now = new Date();
    const user = await member(new Date(now.getTime() - 5 * DAY));
    const got = await recordArbitrationOptOut({
      email: user.email,
      receivedAt: now,
      recordedBy: TAG,
    });
    await expect(
      prisma.legalOptOut.update({ where: { id: got.id }, data: { ticketRef: "changed" } }),
    ).rejects.toThrow(/cannot be changed/);
    await expect(prisma.legalOptOut.delete({ where: { id: got.id } })).rejects.toThrow(
      /kept until 5 years/,
    );

    expect(await markOptOutsAccountDeleted(user.id, prisma, now)).toBe(1);
    // Not yet: deleted today.
    await purgeExpiredOptOuts(now);
    expect(await prisma.legalOptOut.count({ where: { id: got.id } })).toBe(1);
    // Deleted over 5 years ago (the trigger lets accountDeletedAt alone change): purged.
    await prisma.legalOptOut.update({
      where: { id: got.id },
      data: { accountDeletedAt: new Date(now.getTime() - 1831 * DAY) },
    });
    expect(await purgeExpiredOptOuts(now)).toBeGreaterThanOrEqual(1);
    expect(await prisma.legalOptOut.count({ where: { id: got.id } })).toBe(0);
  });
});
