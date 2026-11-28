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

import { gateDetailRoute } from "@/lib/data/detail-gate";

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
