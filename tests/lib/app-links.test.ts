import { describe, expect, it } from "vitest";

import {
  androidAssetLinks,
  appleAppSiteAssociation,
  APP_LINK_PATHS,
  APP_LINK_VERIFY_EMAIL,
} from "@/lib/app-links";
import { GET as aasaGet } from "@/app/.well-known/apple-app-site-association/route";
import { GET as assetLinksGet } from "@/app/.well-known/assetlinks.json/route";

const FP = Array.from({ length: 32 }, (_, i) => (i + 16).toString(16).toUpperCase()).join(":");

describe("universal links", () => {
  it("names the iOS app and every detail route, and keeps /download, /api and /admin out", () => {
    const aasa = appleAppSiteAssociation({});
    const detail = aasa.applinks.details[0]!;
    expect(detail.appIDs).toEqual(["9PS2WKDYU3.com.averentium.viafidei"]);
    const excluded = detail.components.filter((c) => "exclude" in c).map((c) => c["/"]);
    expect(excluded).toEqual(expect.arrayContaining(["/download*", "/api/*", "/admin*"]));
    const included = detail.components.filter((c) => !("exclude" in c)).map((c) => c["/"]);
    expect(included).toEqual([...APP_LINK_PATHS, "/verify-email"]);
    for (const route of [
      "/prayers/*",
      "/saints/*",
      "/our-lady/*",
      "/guides/*",
      "/liturgy-history/*",
      "/parishes/*",
      "/i/*",
    ]) {
      expect(included).toContain(route);
    }
    // Exclusions come first: the first matching component wins.
    expect(detail.components.findIndex((c) => !("exclude" in c))).toBe(excluded.length);
  });

  it("opens the verification email's link in the app, only with its token", () => {
    const detail = appleAppSiteAssociation({}).applinks.details[0]!;
    const verify = detail.components.find((c) => c["/"] === "/verify-email");
    // The link carries ?token=…: that opens the app (which verifies it through
    // POST /api/v1/auth/verify-email-link). The website's own code page has no token and
    // stays in the browser.
    expect(verify).toEqual({ "/": "/verify-email", "?": { token: "?*" } });
    expect(APP_LINK_VERIFY_EMAIL.path).toBe("/verify-email");
    // iOS 12 and earlier match paths only.
    expect(detail.paths).toContain("/verify-email");
    // Not excluded by anything before it (the first matching component wins).
    const excluded = detail.components.filter((c) => "exclude" in c).map((c) => c["/"]);
    expect(excluded.some((p) => "/verify-email".startsWith(p.replace(/\*$/, "")))).toBe(false);
  });

  it("serves the AASA as JSON at its path, with no redirect", async () => {
    const res = aasaGet();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect((await res.json()).applinks.details[0].appIDs[0]).toBe(
      "9PS2WKDYU3.com.averentium.viafidei",
    );
  });

  it("serves an empty assetlinks.json until the signing fingerprints are set", async () => {
    expect(androidAssetLinks({})).toEqual([]);
    expect(androidAssetLinks({ ANDROID_APP_SHA256_FINGERPRINTS: "not-a-fingerprint" })).toEqual([]);
    const res = assetLinksGet();
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual([]);
  });

  it("names the Android package and fingerprints once configured", () => {
    const [link] = androidAssetLinks({
      ANDROID_APP_SHA256_FINGERPRINTS: `${FP.toLowerCase()}, ${FP}`,
    });
    expect(link!.target).toEqual({
      namespace: "android_app",
      package_name: "com.averentium.viafidei",
      sha256_cert_fingerprints: [FP, FP],
    });
    expect(link!.relation).toContain("delegate_permission/common.handle_all_urls");
  });
});
