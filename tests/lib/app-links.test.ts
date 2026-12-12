import { describe, expect, it } from "vitest";

import {
  androidAssetLinks,
  appleAppSiteAssociation,
  APP_LINK_PATHS,
  APP_LINK_VERIFY_EMAIL,
  DEFAULT_ANDROID_FINGERPRINTS,
  verifyEmailLinkOpensApp,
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
    for (const env of [{}, { APP_LINKS_VERIFY_EMAIL: "" }, { APP_LINKS_VERIFY_EMAIL: "1" }]) {
      expect(verifyEmailLinkOpensApp(env)).toBe(true);
      const detail = appleAppSiteAssociation(env).applinks.details[0]!;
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
    }
  });

  it("leaves that link to the website's page with APP_LINKS_VERIFY_EMAIL=0, and nothing else", () => {
    const env = { APP_LINKS_VERIFY_EMAIL: " 0 " };
    expect(verifyEmailLinkOpensApp(env)).toBe(false);
    const detail = appleAppSiteAssociation(env).applinks.details[0]!;
    expect(detail.paths).not.toContain("/verify-email");
    expect(detail.components.filter((c) => !("exclude" in c)).map((c) => c["/"])).toEqual([
      ...APP_LINK_PATHS,
    ]);
  });

  it("serves the AASA as JSON at its path, with no redirect", async () => {
    const res = aasaGet();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect((await res.json()).applinks.details[0].appIDs[0]).toBe(
      "9PS2WKDYU3.com.averentium.viafidei",
    );
  });

  it("names the Android app and the certificates it is signed with, with nothing set", async () => {
    const res = assetLinksGet();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    const links = (await res.json()) as ReturnType<typeof androidAssetLinks>;
    expect(links).toHaveLength(1);
    expect(links[0]!.relation).toContain("delegate_permission/common.handle_all_urls");
    expect(links[0]!.target).toEqual({
      namespace: "android_app",
      package_name: "com.averentium.viafidei",
      sha256_cert_fingerprints: [...DEFAULT_ANDROID_FINGERPRINTS],
    });
  });

  it("holds each certificate in the form Android reads, none twice", () => {
    expect(DEFAULT_ANDROID_FINGERPRINTS).toHaveLength(4);
    expect(new Set(DEFAULT_ANDROID_FINGERPRINTS).size).toBe(4);
    for (const fingerprint of DEFAULT_ANDROID_FINGERPRINTS) {
      expect(fingerprint).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    }
  });

  it("takes the package and the certificates from the settings instead, where they are usable", () => {
    const [link] = androidAssetLinks({
      ANDROID_APP_PACKAGE: "org.example.app",
      ANDROID_APP_SHA256_FINGERPRINTS: `${FP.toLowerCase()}, not-a-fingerprint`,
    });
    expect(link!.target).toEqual({
      namespace: "android_app",
      package_name: "org.example.app",
      sha256_cert_fingerprints: [FP],
    });
    // A slip in the setting does not take the links away from the app.
    const [slip] = androidAssetLinks({ ANDROID_APP_SHA256_FINGERPRINTS: "not-a-fingerprint" });
    expect(slip!.target.sha256_cert_fingerprints).toEqual([...DEFAULT_ANDROID_FINGERPRINTS]);
  });
});
