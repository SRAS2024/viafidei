import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isMemberWrite, memberOriginRefusal } from "@/lib/security/member-origin";
import { middleware } from "@/middleware";

function req(
  path: string,
  init: { method?: string; origin?: string; referer?: string; host?: string } = {},
) {
  const headers: Record<string, string> = { host: init.host ?? "etviafidei.com" };
  if (init.origin) headers.origin = init.origin;
  if (init.referer) headers.referer = init.referer;
  return new NextRequest(`https://${init.host ?? "etviafidei.com"}${path}`, {
    method: init.method ?? "POST",
    headers,
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("cookie-authenticated writes must come from the site's own pages", () => {
  it("covers the member and public write routes, not reads, the app API or machine routes", () => {
    for (const path of [
      "/api/auth/login",
      "/api/auth/logout",
      "/api/account/delete",
      "/api/account/logout-all",
      "/api/profile",
      "/api/saved/guides",
      "/api/journal/abc/delete",
      "/api/goals",
      "/api/milestones",
      "/api/settings/locale",
      "/api/internal/security-event",
      "/api/admin/login",
    ]) {
      expect(isMemberWrite("POST", path)).toBe(true);
    }
    expect(isMemberWrite("GET", "/api/profile")).toBe(false);
    expect(isMemberWrite("POST", "/api/v1/auth/login")).toBe(false);
    expect(isMemberWrite("POST", "/api/internal/revalidate")).toBe(false);
    expect(isMemberWrite("POST", "/api/internal/cleanup")).toBe(false);
  });

  it("in production, accepts the canonical origin and refuses any other, or none", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(
      memberOriginRefusal(req("/api/auth/login", { origin: "https://etviafidei.com" })),
    ).toBeNull();
    expect(
      memberOriginRefusal(req("/api/auth/login", { referer: "https://www.etviafidei.com/login" })),
    ).toBeNull();
    expect(memberOriginRefusal(req("/api/auth/login", { origin: "https://evil.example" }))).toBe(
      "cross_origin",
    );
    expect(memberOriginRefusal(req("/api/auth/login", { origin: "null" }))).toBe("cross_origin");
    expect(memberOriginRefusal(req("/api/journal"))).toBe("missing_origin");
  });

  it("lets a production server on a loopback address trust its own address (the browser tests)", () => {
    vi.stubEnv("NODE_ENV", "production");
    const local = { host: "127.0.0.1:3100" };
    expect(
      memberOriginRefusal(req("/api/auth/login", { ...local, origin: "http://127.0.0.1:3100" })),
    ).toBeNull();
    // A loopback origin never passes on the real host.
    expect(memberOriginRefusal(req("/api/auth/login", { origin: "http://127.0.0.1:3100" }))).toBe(
      "cross_origin",
    );
  });

  it("the middleware answers a refused write with 403 before any route runs", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = middleware(req("/api/saved/prayers", { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "csrf", reason: "cross_origin" });
    const ok = middleware(req("/api/saved/prayers", { origin: "https://etviafidei.com" }));
    expect(ok.status).toBe(200);
  });

  // It needs no password, so this check is what stands between a hostile page and every
  // device of a member who visits it.
  it("no other site can log a member out of every device", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const from of [{ origin: "https://evil.example" }, { origin: "null" }, {}]) {
      const res = middleware(req("/api/account/logout-all", from));
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ ok: false, error: "csrf" });
    }
    const own = middleware(req("/api/account/logout-all", { origin: "https://etviafidei.com" }));
    expect(own.status).toBe(200);
  });
});
