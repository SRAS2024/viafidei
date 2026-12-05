import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Object.assign(new Error("not found"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
  permanentRedirect: (to: string) => {
    throw Object.assign(new Error(`308 ${to}`), { digest: `NEXT_REDIRECT;replace;${to};308;` });
  },
  redirect: (to: string) => {
    throw Object.assign(new Error(`307 ${to}`), { digest: `NEXT_REDIRECT;replace;${to};307;` });
  },
}));

import { gateDetailRoute, tidySlug } from "@/lib/data/detail-gate";

beforeEach(() => resetPrismaMock());

describe("every detail route decides before anything streams", () => {
  it("lets a live item render", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue({
      id: "p1",
      contentType: "PRAYER",
      slug: "memorare",
    });
    await expect(gateDetailRoute(["PRAYER"], "memorare")).resolves.toBeUndefined();
  });

  it("answers an old slug with 308 to the item's current address", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue({
      contentId: "p1",
      contentType: "LITURGICAL",
    });
    prismaMock.publishedContent.findUnique.mockResolvedValue({
      id: "p1",
      contentType: "LITURGICAL",
      slug: "palm-sunday",
      isPublished: true,
    });
    await expect(
      gateDetailRoute(["LITURGICAL", "CHURCH_DOCUMENT"], "palm-sunday-old"),
    ).rejects.toThrow("308 /liturgy-history/palm-sunday");
  });

  it("answers a real 404 for a slug nothing means", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    await expect(gateDetailRoute(["SAINT"], "no-such-entry")).rejects.toThrow("not found");
  });

  it("sends an old /spiritual-life guide address on to /guides", async () => {
    prismaMock.publishedContent.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ slug: "lectio-divina" });
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    await expect(
      gateDetailRoute(["SPIRITUAL_PRACTICE"], "lectio-divina", {
        movedTo: [{ contentType: "GUIDE", base: "/guides" }],
      }),
    ).rejects.toThrow("307 /guides/lectio-divina");
  });

  it("leaves the page to answer when the database cannot", async () => {
    prismaMock.publishedContent.findFirst.mockRejectedValue(new Error("connection refused"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(gateDetailRoute(["POPE"], "leo-xiv")).resolves.toBeUndefined();
  });
});

describe("a link that is nearly right still arrives (owner's item 24)", () => {
  it("sends a slug typed in capitals on to its page, permanently", async () => {
    // Live (2026-12-04): /prayers/Our-Father answered 404.
    prismaMock.publishedContent.findFirst.mockImplementation(
      async (args: { where: { slug: string } }) =>
        args.where.slug === "our-father"
          ? { id: "p1", contentType: "PRAYER", slug: "our-father" }
          : null,
    );
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    await expect(gateDetailRoute(["PRAYER"], "Our-Father")).rejects.toThrow(
      "308 /prayers/our-father",
    );
  });

  it("drops what the end of a sentence left on a copied link", async () => {
    prismaMock.publishedContent.findFirst.mockImplementation(
      async (args: { where: { slug: string } }) =>
        args.where.slug === "memorare"
          ? { id: "p2", contentType: "PRAYER", slug: "memorare" }
          : null,
    );
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    await expect(gateDetailRoute(["PRAYER"], "memorare.")).rejects.toThrow("308 /prayers/memorare");
    await expect(gateDetailRoute(["PRAYER"], "memorare)")).rejects.toThrow("308 /prayers/memorare");
  });

  it("follows an old slug of the tidied name too", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    prismaMock.contentSlugAlias.findFirst.mockImplementation(
      async (args: { where: { slug: string } }) =>
        args.where.slug === "palm-sunday-old"
          ? { contentId: "l1", contentType: "LITURGICAL" }
          : null,
    );
    prismaMock.publishedContent.findUnique.mockResolvedValue({
      id: "l1",
      contentType: "LITURGICAL",
      slug: "palm-sunday",
      isPublished: true,
    });
    await expect(
      gateDetailRoute(["LITURGICAL", "CHURCH_DOCUMENT"], "Palm-Sunday-Old"),
    ).rejects.toThrow("308 /liturgy-history/palm-sunday");
  });

  it("sends an item filed under another kind on to where it is now, for now", async () => {
    // A devotion re-filed as a prayer keeps its slug and changes its address.
    prismaMock.publishedContent.findFirst.mockImplementation(
      async (args: { where: { contentType: { in: string[] }; slug: string } }) =>
        args.where.contentType.in.includes("PRAYER") && args.where.slug === "the-angelus"
          ? { id: "p3", contentType: "PRAYER", slug: "the-angelus" }
          : null,
    );
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    await expect(gateDetailRoute(["DEVOTION"], "the-angelus")).rejects.toThrow(
      "307 /prayers/the-angelus",
    );
  });

  it("still answers 404 when no kind has the slug", async () => {
    prismaMock.publishedContent.findFirst.mockResolvedValue(null);
    prismaMock.contentSlugAlias.findFirst.mockResolvedValue(null);
    await expect(gateDetailRoute(["DEVOTION"], "No-Such-Thing.")).rejects.toThrow("not found");
  });
});

describe("tidySlug", () => {
  it("lowers the case and drops the punctuation a sentence leaves at the end", () => {
    expect(tidySlug("Our-Father")).toBe("our-father");
    expect(tidySlug("memorare.")).toBe("memorare");
    expect(tidySlug("hail-mary),")).toBe("hail-mary");
    expect(tidySlug("saint-joseph”")).toBe("saint-joseph");
    expect(tidySlug("memorare")).toBe("memorare");
    // The hyphens inside a slug are its own.
    expect(tidySlug("st-john-of-the-cross")).toBe("st-john-of-the-cross");
  });
});
