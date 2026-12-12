/**
 * Members' profile photos (MediaAsset rows marked "User upload", each the whole image as
 * a data URL). Before 2026-12-05 replacing or removing a photo only re-pointed the
 * profile, so the old image stayed in the database for good, and survived the account's
 * deletion too (deletion removed only the photo shown at the time); the admin media page
 * printed members' photos as text; and a member could show another member's photo by its
 * id, keeping it alive after its owner removed it. The Agreement keeps a profile photo
 * only until the member deletes it or the account (section 37).
 *
 * A photo is a member's only with both marks: the attribution and an image written out
 * as a data URL. POST /api/admin/media takes any attribution, so the words alone could
 * mark a library image (a link to an image elsewhere) as a member's photo.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// A small in-memory store with the parts of Prisma these functions use. Hoisted, because
// the module mocks below hand it out before the test's own statements run.
const { state, prismaStub } = vi.hoisted(() => {
  type Row = { id: string; attribution: string | null; url: string; checksum?: string | null };
  const state = {
    avatarByUser: new Map<string, string | null>(),
    assets: new Map<string, Row>(),
    links: new Map<string, number>(),
    deleted: [] as string[],
  };
  const profileCount = (assetId: string) =>
    [...state.avatarByUser.values()].filter((id) => id === assetId).length;
  const tx = {
    // The member's row, taken before their profile is changed (src/lib/db/member.ts).
    $queryRaw: vi.fn(async (_sql: TemplateStringsArray, id: string) => [{ id }]),
    profile: {
      findUnique: vi.fn(async ({ where }: { where: { userId: string } }) =>
        state.avatarByUser.has(where.userId)
          ? { userId: where.userId, avatarMediaId: state.avatarByUser.get(where.userId) ?? null }
          : null,
      ),
      create: vi.fn(async ({ data }: { data: { userId: string } }) => {
        state.avatarByUser.set(data.userId, null);
        return { userId: data.userId, avatarMediaId: null };
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { userId: string };
          data: { avatarMediaId: string | null };
        }) => {
          state.avatarByUser.set(where.userId, data.avatarMediaId);
          const avatarMedia = data.avatarMediaId ? state.assets.get(data.avatarMediaId) : null;
          return { userId: where.userId, avatarMediaId: data.avatarMediaId, avatarMedia };
        },
      ),
      count: vi.fn(async ({ where }: { where: { avatarMediaId: string } }) =>
        profileCount(where.avatarMediaId),
      ),
    },
    entityMediaLink: {
      count: vi.fn(
        async ({ where }: { where: { mediaAssetId: string } }) =>
          state.links.get(where.mediaAssetId) ?? 0,
      ),
    },
    mediaAsset: {
      findFirst: vi.fn(
        async ({ where }: { where: { checksum: string } }) =>
          [...state.assets.values()].find((a) => a.checksum === where.checksum) ?? null,
      ),
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) => state.assets.get(where.id) ?? null,
      ),
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: { data: { attribution: string; checksum: string } }) => {
        const row = { id: `m${state.assets.size + 1}`, ...data };
        state.assets.set(row.id, row);
        return row;
      }),
      deleteMany: vi.fn(
        async ({
          where,
        }: {
          where: { id: string; attribution: string; url: { startsWith: string } };
        }) => {
          const row = state.assets.get(where.id);
          if (!row || row.attribution !== where.attribution) return { count: 0 };
          if (!row.url.startsWith(where.url.startsWith)) return { count: 0 };
          state.assets.delete(where.id);
          state.deleted.push(where.id);
          return { count: 1 };
        },
      ),
    },
  };
  const prismaStub = {
    ...tx,
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { state, prismaStub };
});

vi.mock("@/lib/db/client", () => ({ prisma: prismaStub }));
vi.mock("@/lib/db", () => ({ prisma: prismaStub }));

const requireUserMock = vi.fn();
vi.mock("@/lib/auth", () => ({ requireUser: () => requireUserMock() }));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    rateLimit: vi.fn().mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 }),
  };
});
vi.mock("@/lib/legal/web-gate", () => ({ agreementWriteRefusal: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/audit", () => ({ writeAudit: vi.fn().mockResolvedValue(undefined) }));

import { setProfileAvatar, setProfileAvatarFromDataUrl } from "@/lib/data/profile";
import { listRecentMedia } from "@/lib/data/media";
import { pruneUnusedMemberPhotos } from "@/lib/data/retention";
import {
  isMemberPhoto,
  LIBRARY_MEDIA_ONLY,
  MEMBER_PHOTO_ATTRIBUTION,
  MEMBER_PHOTO_URL_PREFIX,
} from "@/lib/media/member-photo";

const PHOTO = "User upload";
const DATA_URL = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ";
const LINK = "https://upload.wikimedia.org/wikipedia/commons/a/a1/Saint.jpg";

function upload(id: string, attribution: string | null = PHOTO, url = DATA_URL) {
  state.assets.set(id, { id, attribution, url });
}

function dataUrl(fill: string) {
  const url = `data:image/jpeg;base64,${fill.repeat(64)}`;
  return { ok: true as const, mimeType: "image/jpeg", dataUrl: url, byteLength: url.length };
}

beforeEach(() => {
  state.avatarByUser = new Map();
  state.assets = new Map();
  state.links = new Map();
  state.deleted = [];
  requireUserMock.mockReset();
});

describe("a replaced or removed profile photo", () => {
  it("is the attribution every member upload carries", () => {
    expect(MEMBER_PHOTO_ATTRIBUTION).toBe(PHOTO);
  });

  it("is deleted when the member removes it", async () => {
    upload("a");
    state.avatarByUser.set("u1", "a");
    await setProfileAvatar("u1", null);
    expect(state.deleted).toEqual(["a"]);
    expect(state.avatarByUser.get("u1")).toBeNull();
  });

  it("is deleted when a new upload replaces it, and the new one is kept", async () => {
    upload("a");
    state.avatarByUser.set("u1", "a");
    const { profile } = await setProfileAvatarFromDataUrl("u1", dataUrl("B"));
    expect(state.deleted).toEqual(["a"]);
    expect(profile.avatarMediaId).not.toBe("a");
    expect(state.assets.has(profile.avatarMediaId!)).toBe(true);
    expect(state.assets.get(profile.avatarMediaId!)!.attribution).toBe(PHOTO);
  });

  it("is kept while another member shows the very same image", async () => {
    upload("a");
    state.avatarByUser.set("u1", "a");
    state.avatarByUser.set("u2", "a");
    await setProfileAvatar("u1", null);
    expect(state.deleted).toEqual([]);
    expect(state.assets.has("a")).toBe(true);
  });

  it("is kept while a page links it", async () => {
    upload("a");
    state.links.set("a", 1);
    state.avatarByUser.set("u1", "a");
    await setProfileAvatar("u1", null);
    expect(state.deleted).toEqual([]);
  });

  it("is never a library image, whatever happens to the profile", async () => {
    upload("lib", "Wikimedia Commons");
    state.avatarByUser.set("u1", "lib");
    await setProfileAvatar("u1", null);
    expect(state.assets.has("lib")).toBe(true);
  });

  it("is untouched when the same image is uploaded again", async () => {
    const first = await setProfileAvatarFromDataUrl("u1", dataUrl("A"));
    const again = await setProfileAvatarFromDataUrl("u1", dataUrl("A"));
    expect(again.profile.avatarMediaId).toBe(first.profile.avatarMediaId);
    expect(state.deleted).toEqual([]);
  });
});

describe("photos left behind before this fix", () => {
  it("are swept daily once nothing shows them, a day after upload", async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 3 });
    const original = prismaStub.mediaAsset.deleteMany;
    prismaStub.mediaAsset.deleteMany = deleteMany as unknown as typeof original;
    const now = new Date("2026-12-05T12:00:00Z");
    try {
      expect(await pruneUnusedMemberPhotos(now)).toBe(3);
    } finally {
      prismaStub.mediaAsset.deleteMany = original;
    }
    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        attribution: PHOTO,
        url: { startsWith: "data:image/" },
        profiles: { none: {} },
        entityLinks: { none: {} },
        createdAt: { lt: new Date("2026-12-04T12:00:00Z") },
      },
    });
  });
});

describe("the admin media list", () => {
  it("lists the site's library only, never a member's photo", async () => {
    await listRecentMedia(10);
    expect(prismaStub.mediaAsset.findMany).toHaveBeenCalledWith({
      where: LIBRARY_MEDIA_ONLY,
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    // Library rows with no attribution at all still show (SQL `<>` alone would drop NULLs),
    // and so does a linked image whatever its attribution.
    expect(LIBRARY_MEDIA_ONLY).toEqual({
      OR: [
        { attribution: null },
        { attribution: { not: PHOTO } },
        { NOT: { url: { startsWith: "data:image/" } } },
      ],
    });
  });
});

describe("what makes a photo a member's", () => {
  it("is both marks: the attribution and an image written out as a data URL", () => {
    expect(MEMBER_PHOTO_URL_PREFIX).toBe("data:image/");
    expect(isMemberPhoto({ attribution: PHOTO, url: DATA_URL })).toBe(true);
    // An admin may attribute a library image "User upload" (POST /api/admin/media).
    expect(isMemberPhoto({ attribution: PHOTO, url: LINK })).toBe(false);
    expect(isMemberPhoto({ attribution: "Wikimedia Commons", url: DATA_URL })).toBe(false);
    expect(isMemberPhoto({ attribution: null, url: DATA_URL })).toBe(false);
  });

  it("keeps a library image an admin attributed 'User upload' when a profile lets it go", async () => {
    upload("lib", PHOTO, LINK);
    state.avatarByUser.set("u1", "lib");
    await setProfileAvatar("u1", null);
    expect(state.deleted).toEqual([]);
    expect(state.assets.has("lib")).toBe(true);
  });
});

describe("choosing a photo by id (POST /api/profile/avatar)", () => {
  async function choose(mediaAssetId: string): Promise<Response> {
    const { POST } = await import("@/app/api/profile/avatar/route");
    const req = new Request("http://localhost/api/profile/avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mediaAssetId }),
    });
    return POST(req as unknown as NextRequest);
  }

  beforeEach(() => {
    requireUserMock.mockResolvedValue({ id: "u1", email: "maria@example.test" });
  });

  it("refuses another member's photo, which then still goes when its owner removes it", async () => {
    upload("theirs");
    state.avatarByUser.set("u2", "theirs");
    state.avatarByUser.set("u1", null);
    const res = await choose("theirs");
    expect(res.status).toBe(400);
    expect(state.avatarByUser.get("u1")).toBeNull();
    await setProfileAvatar("u2", null);
    expect(state.deleted).toEqual(["theirs"]);
  });

  it("answers 404 for an image that does not exist", async () => {
    state.avatarByUser.set("u1", null);
    const res = await choose("missing");
    expect(res.status).toBe(404);
  });

  it("accepts a library image whatever its attribution says", async () => {
    upload("lib", PHOTO, LINK);
    state.avatarByUser.set("u1", null);
    expect((await choose("lib")).status).toBe(200);
    expect(state.avatarByUser.get("u1")).toBe("lib");
  });

  it("accepts an image from the site's library, and the member's own current photo", async () => {
    upload("lib", "Wikimedia Commons");
    upload("mine");
    state.avatarByUser.set("u1", "mine");
    expect((await choose("mine")).status).toBe(200);
    expect((await choose("lib")).status).toBe(200);
    expect(state.avatarByUser.get("u1")).toBe("lib");
    // Leaving their own upload for a library image deletes the upload.
    expect(state.deleted).toEqual(["mine"]);
  });
});
