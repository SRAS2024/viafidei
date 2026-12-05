// Integration: what is left of a member once they removed it or deleted their account,
// against a real Postgres (the relation filters and raw SQL these rely on). A replaced or
// removed profile photo is deleted at once; photos left behind before that, and audit rows
// about deleted accounts, are cleared by the daily sweep (Agreement sections 37-38).
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database.

import { randomBytes } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { pruneUnusedMemberPhotos, scrubAuditRowsOfDeletedAccounts } from "@/lib/data/retention";
import { setProfileAvatar, setProfileAvatarFromDataUrl } from "@/lib/data/profile";
import { LIBRARY_MEDIA_ONLY } from "@/lib/media/member-photo";

const PREFIX = `int-privacy-${randomBytes(3).toString("hex")}`;
const DAY = 24 * 60 * 60 * 1000;

function photo(label: string, createdAt = new Date(Date.now() - 2 * DAY)) {
  return prisma.mediaAsset.create({
    data: {
      url: `data:image/jpeg;base64,${Buffer.from(`${PREFIX}-${label}`).toString("base64")}`,
      kind: "PHOTO",
      altText: "Profile photo",
      attribution: "User upload",
      checksum: `${PREFIX}-${label}`,
      createdAt,
    },
  });
}

async function member(label: string) {
  return prisma.user.create({
    data: {
      email: `${PREFIX}-${label}@integration.test`,
      passwordHash: "not-a-real-hash",
      firstName: "Emma",
      lastName: "Dawson",
    },
  });
}

afterAll(async () => {
  await prisma.adminAuditLog.deleteMany({ where: { action: { contains: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.mediaAsset.deleteMany({ where: { checksum: { startsWith: PREFIX } } });
  await prisma.mediaAsset.deleteMany({ where: { url: { contains: PREFIX } } });
});

describe("a member's photos", () => {
  it("go when replaced or removed, unless another profile shows the same one", async () => {
    const emma = await member("emma");
    const marcus = await member("marcus");
    const first = await photo("first");
    await setProfileAvatar(emma.id, first.id);
    await setProfileAvatarFromDataUrl(emma.id, {
      ok: true,
      mimeType: "image/jpeg",
      dataUrl: `data:image/jpeg;base64,${Buffer.from(`${PREFIX}-second`).toString("base64")}`,
      byteLength: 64,
    });
    expect(await prisma.mediaAsset.count({ where: { id: first.id } })).toBe(0);

    const shared = await photo("shared");
    await setProfileAvatar(emma.id, shared.id);
    await setProfileAvatar(marcus.id, shared.id);
    await setProfileAvatar(emma.id, null);
    expect(await prisma.mediaAsset.count({ where: { id: shared.id } })).toBe(1);
    await setProfileAvatar(marcus.id, null);
    expect(await prisma.mediaAsset.count({ where: { id: shared.id } })).toBe(0);
  });

  it("left behind before are swept a day after upload; shown and library images stay", async () => {
    const shownBy = await member("shown");
    const orphan = await photo("orphan");
    const fresh = await photo("fresh", new Date());
    const shown = await photo("shown");
    await prisma.profile.create({ data: { userId: shownBy.id, avatarMediaId: shown.id } });
    const library = await prisma.mediaAsset.create({
      data: {
        url: `https://upload.wikimedia.org/${PREFIX}.jpg`,
        kind: "PAINTING",
        attribution: "Wikimedia Commons",
        createdAt: new Date(Date.now() - 2 * DAY),
      },
    });
    expect(await pruneUnusedMemberPhotos()).toBeGreaterThanOrEqual(1);
    const left = await prisma.mediaAsset.findMany({
      where: { id: { in: [orphan.id, fresh.id, shown.id, library.id] } },
      select: { id: true },
    });
    expect(left.map((a) => a.id).sort()).toEqual([fresh.id, shown.id, library.id].sort());
  });

  // POST /api/admin/media takes any attribution: the words alone must not make a library
  // image a member's photo, to be swept or hidden from the admin's list.
  it("are known by both marks, so a linked image an admin attributed 'User upload' stays", async () => {
    const linked = await prisma.mediaAsset.create({
      data: {
        url: `https://upload.wikimedia.org/${PREFIX}-attributed.jpg`,
        kind: "PHOTO",
        attribution: "User upload",
        createdAt: new Date(Date.now() - 2 * DAY),
      },
    });
    const unmarked = await prisma.mediaAsset.create({
      data: {
        url: `data:image/png;base64,${Buffer.from(`${PREFIX}-unmarked`).toString("base64")}`,
        kind: "ICON",
        // For the clean-up after the tests (the URL holds the prefix only base64-encoded).
        checksum: `${PREFIX}-unmarked`,
        createdAt: new Date(Date.now() - 2 * DAY),
      },
    });
    const orphan = await photo("orphan-2");
    await pruneUnusedMemberPhotos();
    const left = await prisma.mediaAsset.findMany({
      where: { id: { in: [linked.id, unmarked.id, orphan.id] } },
      select: { id: true },
    });
    expect(left.map((a) => a.id).sort()).toEqual([linked.id, unmarked.id].sort());

    // The admin's list shows both library rows, and no member's photo.
    const member = await photo("listed");
    const listed = await prisma.mediaAsset.findMany({
      where: { AND: [LIBRARY_MEDIA_ONLY, { id: { in: [linked.id, unmarked.id, member.id] } }] },
      select: { id: true },
    });
    expect(listed.map((a) => a.id).sort()).toEqual([linked.id, unmarked.id].sort());
  });
});

describe("audit rows about deleted accounts", () => {
  it("lose the values and the member's details; a live account's rows are untouched", async () => {
    const live = await member("live");
    const goneId = `${PREFIX}-gone`;
    const values = { email: "stranger@example.com", firstName: "Test", lastName: "User" };
    const adminRow = await prisma.adminAuditLog.create({
      data: {
        action: `admin.${PREFIX}.deleted`,
        entityType: "User",
        entityId: goneId,
        actorUsername: "admin",
        ipAddress: "203.0.113.1",
        previousValue: values,
      },
    });
    const memberRow = await prisma.adminAuditLog.create({
      data: {
        action: `${PREFIX}.profile.avatar.set`,
        entityType: "Profile",
        entityId: goneId,
        actorUsername: "stranger@example.com",
        ipAddress: "198.51.100.9",
        userAgent: "Safari",
        newValue: { mediaAssetId: "m1" },
      },
    });
    const liveRow = await prisma.adminAuditLog.create({
      data: {
        action: `${PREFIX}.profile.avatar.set`,
        entityType: "Profile",
        entityId: live.id,
        actorUsername: live.email,
        newValue: { mediaAssetId: "m2" },
      },
    });

    expect(await scrubAuditRowsOfDeletedAccounts()).toBeGreaterThanOrEqual(2);
    const [a, m, l] = await Promise.all(
      [adminRow, memberRow, liveRow].map((r) =>
        prisma.adminAuditLog.findUniqueOrThrow({ where: { id: r.id } }),
      ),
    );
    // The admin action keeps who did it; it no longer says who it was done to.
    expect(a).toMatchObject({ actorUsername: "admin", ipAddress: "203.0.113.1" });
    expect(a.previousValue).toBeNull();
    // The member's own action keeps only that it happened.
    expect(m).toMatchObject({ actorUsername: null, ipAddress: null, userAgent: null });
    expect(m.newValue).toBeNull();
    // A live account is not touched.
    expect(l.actorUsername).toBe(live.email);
    expect(l.newValue).toEqual({ mediaAssetId: "m2" });
    // A second run finds nothing left to clear among these rows.
    await scrubAuditRowsOfDeletedAccounts();
    expect(
      (await prisma.adminAuditLog.findUniqueOrThrow({ where: { id: adminRow.id } })).actorUsername,
    ).toBe("admin");
  });
});
