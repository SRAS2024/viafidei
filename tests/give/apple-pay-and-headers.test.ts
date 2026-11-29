import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as associationFile } from "@/app/.well-known/apple-developer-merchantid-domain-association/route";
import { APPLE_PAY_DOMAIN_ASSOCIATION } from "@/lib/give/apple-pay-domain-association";
import { middleware } from "@/middleware";

// Stripe is allowed on /give and its thank-you page alone; every other page, the admin
// pages among them, keeps the site's own policy. And Apple's domain file is Stripe's, byte for byte.

function headersOf(path: string, cookies = "") {
  const req = new NextRequest(
    new Request(`https://etviafidei.com${path}`, cookies ? { headers: { cookie: cookies } } : {}),
  );
  const res = middleware(req);
  return {
    csp: res.headers.get("Content-Security-Policy") ?? "",
    pp: res.headers.get("Permissions-Policy") ?? "",
    res,
  };
}

describe("security headers per route", () => {
  it.each(["/give", "/give/", "/give/thank-you"])("lets Stripe in on %s", (path) => {
    const { csp, pp } = headersOf(path);
    expect(csp).toMatch(
      /script-src 'self' 'nonce-[^']+' (?:'unsafe-eval' )?https:\/\/js\.stripe\.com https:\/\/\*\.js\.stripe\.com/,
    );
    expect(csp).toContain(
      "frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com",
    );
    expect(csp).toContain(
      "connect-src 'self' https://api.stripe.com https://m.stripe.network https://r.stripe.com",
    );
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-inline' https://js");
    expect(pp).toBe(
      'camera=(), microphone=(), geolocation=(self), payment=(self "https://js.stripe.com")',
    );
  });

  it.each(["/", "/support", "/admin/login", "/giveaway", "/api/give/intent", "/prayers"])(
    "keeps the site's own policy on %s",
    (path) => {
      const { csp, pp } = headersOf(path);
      expect(csp).not.toContain("stripe");
      expect(csp).toContain("connect-src 'self';");
      expect(csp).not.toContain("frame-src");
      expect(pp).toBe("camera=(), microphone=(), geolocation=(self), payment=()");
    },
  );

  it("marks a page the apps open, for the rest of that browser session", () => {
    const opened = headersOf("/sources?app=1");
    expect(opened.res.cookies.get("vf_app")?.value).toBe("1");
    const plain = headersOf("/");
    expect(plain.res.cookies.get("vf_app")).toBeUndefined();
  });
});

describe("Apple Pay on the web", () => {
  it("serves Stripe's domain-association file exactly", async () => {
    expect(crypto.createHash("sha256").update(APPLE_PAY_DOMAIN_ASSOCIATION).digest("hex")).toBe(
      "2de7b483319c713bf649352f7f158f1fedbda92f546bebfe576ae0a2d2c526c6",
    );
    const res = associationFile();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(APPLE_PAY_DOMAIN_ASSOCIATION);
    expect(res.headers.get("content-type")).toContain("text/plain");
  });
});
