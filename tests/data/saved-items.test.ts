/**
 * UserSavedContent — proves the consolidated saved-content data
 * layer respects the publish gate (cannot save unpublished or
 * non-existent content) and the (userId, contentType, contentSlug)
 * unique constraint (duplicate save is a no-op).
 *
 * Replaces the old 5-table UserSavedPrayer/Saint/Apparition/
 * Parish/Devotion tests (those tables were dropped in migration
 * 0025_drop_legacy_system).
 */

import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import {
  listSavedParishes,
  listSavedPrayers,
  saveItem,
  unsaveItem,
  isSaved,
} from "@/lib/data/saved";

beforeEach(() => {
  resetPrismaMock();
});

describe("saveItem — refuses to save unpublished content", () => {
  it("returns not_found when the slug isn't a published PublishedContent row", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    const result = await saveItem("prayer", "user-A", "ghost-slug");
    expect(result).toEqual({ ok: false, reason: "not_found" });
    expect(prismaMock.userSavedContent.create).not.toHaveBeenCalled();
  });

  it("rejects a saint slug that isn't published", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    expect(await saveItem("saint", "user-A", "ghost")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("rejects an apparition slug that isn't published", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    expect(await saveItem("apparition", "user-A", "ghost")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("rejects a devotion slug that isn't published", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    expect(await saveItem("devotion", "user-A", "ghost")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("an item saved and removed at the same moment", () => {
  const taken = () =>
    new Prisma.PrismaClientKnownRequestError("taken", { code: "P2002", clientVersion: "test" });

  beforeEach(() => {
    prismaMock.publishedContent.findFirst.mockResolvedValue({
      id: "p1",
      contentType: "PRAYER",
      slug: "memorare",
    });
  });

  it("is saved: the other press had it first, and has taken it away again since", async () => {
    prismaMock.userSavedContent.findFirst.mockResolvedValue(null);
    prismaMock.userSavedContent.create
      .mockRejectedValueOnce(taken())
      .mockResolvedValueOnce({ id: "s2", createdAt: new Date("2026-12-12T09:00:00Z") });
    expect(await saveItem("prayer", "user-A", "memorare")).toMatchObject({
      ok: true,
      created: true,
      favoriteId: "s2",
    });
  });

  it("is the one the other press saved, when that is still there", async () => {
    prismaMock.userSavedContent.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: "s1",
      contentId: "p1",
      contentSlug: "memorare",
      createdAt: new Date("2026-12-12T09:00:00Z"),
    });
    prismaMock.userSavedContent.create.mockRejectedValueOnce(taken());
    expect(await saveItem("prayer", "user-A", "memorare")).toMatchObject({
      ok: true,
      created: false,
      favoriteId: "s1",
    });
    expect(prismaMock.userSavedContent.create).toHaveBeenCalledTimes(1);
  });

  it("does not go on for ever, nor again after any other fault", async () => {
    prismaMock.userSavedContent.findFirst.mockResolvedValue(null);
    prismaMock.userSavedContent.create.mockRejectedValue(taken());
    await expect(saveItem("prayer", "user-A", "memorare")).rejects.toThrow("taken");
    expect(prismaMock.userSavedContent.create).toHaveBeenCalledTimes(3);
    prismaMock.userSavedContent.create.mockClear().mockRejectedValue(new Error("connection lost"));
    await expect(saveItem("prayer", "user-A", "memorare")).rejects.toThrow("connection lost");
    expect(prismaMock.userSavedContent.create).toHaveBeenCalledTimes(1);
  });
});

describe("a saved church", () => {
  it("reads as the directory shows it, with no raw semicolon", async () => {
    prismaMock.userSavedContent.findMany.mockResolvedValue([
      {
        id: "s1",
        contentSlug: "rose",
        contentType: "PARISH",
        contentId: "p1",
        createdAt: new Date(),
      },
    ]);
    prismaMock.publishedContent.findMany.mockResolvedValue([
      {
        id: "p1",
        contentType: "PARISH",
        slug: "rose",
        title: "St. Rose;Santa Rosa",
        payload: {},
        publishedAt: null,
        isPublished: true,
      },
    ]);
    const [saved] = await listSavedParishes("user-A");
    expect(saved!.title).toBe("St. Rose (Santa Rosa)");
  });
});

describe("a favorite follows its item's id", () => {
  it("still lists an item whose slug changed, under the new slug, and corrects the row", async () => {
    prismaMock.userSavedContent.findMany.mockResolvedValue([
      {
        id: "s1",
        contentSlug: "old-slug",
        contentType: "PRAYER",
        contentId: "p1",
        createdAt: new Date(),
      },
    ]);
    prismaMock.publishedContent.findMany.mockResolvedValue([
      {
        id: "p1",
        contentType: "PRAYER",
        slug: "new-slug",
        title: "Memorare",
        payload: {},
        publishedAt: null,
        isPublished: true,
      },
    ]);
    prismaMock.userSavedContent.update.mockResolvedValue({});
    const [saved] = await listSavedPrayers("user-A");
    expect(saved!.slug).toBe("new-slug");
    expect(prismaMock.userSavedContent.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { contentId: "p1", contentSlug: "new-slug" },
    });
  });

  it("finds an old favorite with no id through the slug's alias", async () => {
    prismaMock.userSavedContent.findMany.mockResolvedValue([
      {
        id: "s1",
        contentSlug: "gone",
        contentType: "PRAYER",
        contentId: null,
        createdAt: new Date(),
      },
    ]);
    prismaMock.publishedContent.findMany.mockResolvedValue([]);
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue({
      contentId: "p2",
      contentType: "PRAYER",
    });
    const row = {
      id: "p2",
      contentType: "PRAYER",
      slug: "kept",
      title: "Kept",
      payload: {},
      publishedAt: null,
      isPublished: true,
    };
    prismaMock.publishedContent.findUnique.mockResolvedValue(row);
    prismaMock.userSavedContent.update.mockResolvedValue({});
    const [saved] = await listSavedPrayers("user-A");
    expect(saved).toMatchObject({ slug: "kept", title: "Kept" });
  });
});

describe("saveItem — duplicate save protection", () => {
  it("is a no-op when the user already saved the same item", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue({
      id: "pc1",
      contentType: "PRAYER",
      slug: "our-father",
    });
    const savedAt = new Date();
    prismaMock.userSavedContent.findFirst.mockResolvedValue({
      id: "existing-save",
      contentId: "pc1",
      contentSlug: "our-father",
      createdAt: savedAt,
    });
    const result = await saveItem("prayer", "user-A", "our-father");
    expect(result).toEqual({ ok: true, created: false, favoriteId: "existing-save", savedAt });
    expect(prismaMock.userSavedContent.create).not.toHaveBeenCalled();
  });

  it("creates a save keyed by the item's id and slug", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue({
      id: "pc1",
      contentType: "PRAYER",
      slug: "our-father",
    });
    prismaMock.userSavedContent.findFirst.mockResolvedValue(null);
    const savedAt = new Date();
    prismaMock.userSavedContent.create.mockResolvedValue({ id: "new-save", createdAt: savedAt });
    const result = await saveItem("prayer", "user-A", "our-father");
    expect(result).toEqual({ ok: true, created: true, favoriteId: "new-save", savedAt });
    expect(prismaMock.userSavedContent.create).toHaveBeenCalledWith({
      data: {
        userId: "user-A",
        contentType: "PRAYER",
        contentSlug: "our-father",
        contentId: "pc1",
      },
    });
  });
});

describe("unsaveItem — only removes the user's own join row", () => {
  it("deletes the user's favorite of that type by slug (and by id when the slug is live)", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    prismaMock.userSavedContent.deleteMany.mockResolvedValue({ count: 1 });
    const result = await unsaveItem("saint", "user-A", "teresa");
    expect(result).toEqual({ ok: true, removed: true });
    const args = prismaMock.userSavedContent.deleteMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    expect(args.where).toEqual({
      userId: "user-A",
      contentType: "SAINT",
      OR: [{ contentSlug: "teresa" }],
    });
  });

  it("returns removed=false when no save row existed", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    prismaMock.userSavedContent.deleteMany.mockResolvedValue({ count: 0 });
    expect(await unsaveItem("prayer", "user-A", "missing")).toEqual({
      ok: true,
      removed: false,
    });
  });
});

describe("isSaved — checks the composite key", () => {
  it("returns true when a matching save exists", async () => {
    prismaMock.userSavedContent.findFirst.mockResolvedValue({ id: "s1" });
    expect(await isSaved("prayer", "user-A", "our-father")).toBe(true);
  });

  it("returns false when no matching save exists", async () => {
    prismaMock.userSavedContent.findFirst.mockResolvedValue(null);
    expect(await isSaved("prayer", "user-A", "ghost")).toBe(false);
  });
});
