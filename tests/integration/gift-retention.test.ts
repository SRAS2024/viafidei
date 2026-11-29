/**
 * Gift records and the retention sweep (Agreement section 37): an attempt that never
 * became a gift goes after 30 days with its keyed fingerprints; a gift and its refunds go
 * 7 years after the gift. Nothing younger is touched.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import {
  GIFT_RECORD_RETENTION_DAYS,
  pruneOldGiftRecords,
  pruneUnfinishedGifts,
} from "@/lib/data/retention";

const TAG = `int-gift-${randomBytes(3).toString("hex")}`;
const DAY = 24 * 60 * 60 * 1000;
const made: string[] = [];

async function gift(status: string, createdAt: Date, succeededAt: Date | null = null) {
  const id = randomUUID();
  made.push(id);
  await prisma.donation.create({
    data: {
      id,
      status,
      giftCents: 100,
      feeCents: 41,
      totalCents: 141,
      coverFee: true,
      locale: TAG,
      ipHash: "ip",
      networkHash: "net",
      deviceHash: "dev",
      emailHash: "mail",
      cardHash: "card",
      createdAt,
      succeededAt,
    },
  });
  return id;
}

async function remaining(): Promise<string[]> {
  const rows = await prisma.donation.findMany({ where: { locale: TAG }, select: { id: true } });
  return rows.map((r) => r.id);
}

afterAll(async () => {
  await prisma.donationRefund.deleteMany({ where: { donationId: { in: made } } });
  await prisma.donation.deleteMany({ where: { locale: TAG } });
});

describe("gift records and the retention sweep", () => {
  it("deletes attempts that never became a gift after 30 days, and only those", async () => {
    const now = new Date();
    const oldFailed = await gift("failed", new Date(now.getTime() - 31 * DAY));
    const oldCanceled = await gift("canceled", new Date(now.getTime() - 40 * DAY));
    const oldAbandoned = await gift("created", new Date(now.getTime() - 31 * DAY));
    const recentFailed = await gift("failed", new Date(now.getTime() - 29 * DAY));
    const oldGift = await gift(
      "succeeded",
      new Date(now.getTime() - 400 * DAY),
      new Date(now.getTime() - 400 * DAY),
    );

    expect(await pruneUnfinishedGifts(now)).toBeGreaterThanOrEqual(3);
    const left = await remaining();
    expect(left).not.toContain(oldFailed);
    expect(left).not.toContain(oldCanceled);
    expect(left).not.toContain(oldAbandoned);
    expect(left).toContain(recentFailed);
    expect(left).toContain(oldGift);
  });

  it("deletes a gift and its refunds 7 years after the gift, and keeps a younger one", async () => {
    const now = new Date();
    const past = new Date(now.getTime() - (GIFT_RECORD_RETENTION_DAYS + 1) * DAY);
    const within = new Date(now.getTime() - (GIFT_RECORD_RETENTION_DAYS - 1) * DAY);
    const expired = await gift("succeeded", past, past);
    const kept = await gift("succeeded", within, within);
    await prisma.donationRefund.create({
      data: {
        id: randomUUID(),
        donationId: expired,
        amountCents: 100,
        status: "succeeded",
        source: "console",
      },
    });

    expect(await pruneOldGiftRecords(now)).toBeGreaterThanOrEqual(1);
    const left = await remaining();
    expect(left).not.toContain(expired);
    expect(left).toContain(kept);
    expect(await prisma.donationRefund.count({ where: { donationId: expired } })).toBe(0);
  });
});
