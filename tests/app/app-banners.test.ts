import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

let requested: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(requested) }));
vi.mock("@/app/_fonts", () => ({ fontVariables: "" }));
vi.mock("@/components/layout", () => ({ Header: () => null, Footer: () => null }));
vi.mock("@/lib/auth/user", () => ({ requireUser: async () => null }));
vi.mock("@/lib/db/client", () => ({ prisma: {} }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: vi.fn(), getTranslator: vi.fn() }));
vi.mock("@/lib/i18n/theme-cookie", () => ({ getThemeCookieValue: vi.fn() }));

import { generateMetadata } from "@/app/layout";

const bannerOn = async (pathname: string, extra: Record<string, string> = {}) => {
  requested = { "x-pathname": pathname, ...extra };
  return (await generateMetadata()).itunes;
};

describe("the browsers' own offers of the app", () => {
  it("Safari's banner is on the website's pages", async () => {
    for (const page of ["/", "/prayers/our-father", "/profile", "/administration"]) {
      expect(await bannerOn(page), page).toEqual({ appId: "6843226456" });
    }
  });

  it("and not in the admin console, on /download, or in a page the app opened", async () => {
    for (const page of ["/admin", "/admin/login", "/download", "/download/ios"]) {
      expect(await bannerOn(page), page).toBeUndefined();
    }
    expect(await bannerOn("/agreement", { "x-vf-app": "1" })).toBeUndefined();
  });

  it("Android's is the web manifest's Google Play app", () => {
    const manifest = JSON.parse(readFileSync("public/site.webmanifest", "utf8"));
    expect(manifest.prefer_related_applications).toBe(true);
    expect(manifest.related_applications).toEqual([
      {
        platform: "play",
        id: "com.averentium.viafidei",
        url: "https://play.google.com/store/apps/details?id=com.averentium.viafidei",
      },
    ]);
  });
});
