/**
 * The change password and delete account forms of Settings, pressed before the page's script
 * has loaded. The browser then posts the form itself, and the member used to be left on a
 * page of raw JSON. Now they are back on Settings, which says that nothing was changed; and
 * nothing was: an account is never deleted before the question that asks if they are sure.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const account = vi.hoisted(() => ({ changePassword: vi.fn(), deleteAccount: vi.fn() }));
vi.mock("@/lib/auth/account", () => account);
vi.mock("@/lib/auth", () => ({ getSession: async () => ({ destroy: vi.fn(), save: vi.fn() }) }));
vi.mock("@/lib/auth/web-session", () => ({
  userForSession: async () => ({ id: "u1", role: "USER" }),
  createWebSession: async () => "fresh",
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: vi.fn(), delete: vi.fn() }) }));
vi.mock("@/lib/db/client", () => ({
  prisma: { user: { findUnique: async () => ({ credentialVersion: "v2" }) } },
}));
vi.mock("@/lib/auth/session", () => ({ recordUserSignIn: vi.fn() }));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 9, resetAt: 0 }),
}));

import { POST as deleteAccount } from "@/app/api/account/delete/route";
import { POST as changePassword } from "@/app/api/account/password/route";

const words = {
  currentPassword: "Dilexit-nos-24",
  newPassword: "Fides-et-ratio-98",
  newPasswordConfirm: "Fides-et-ratio-98",
};

function request(body: BodyInit, type?: string): NextRequest {
  return new Request("http://localhost/api/account/x", {
    method: "POST",
    headers: type ? { "content-type": type } : {},
    body,
  }) as unknown as NextRequest;
}

beforeEach(() => {
  account.changePassword.mockReset().mockResolvedValue({ ok: true });
  account.deleteAccount.mockReset().mockResolvedValue({ ok: true });
});

describe.each([
  ["change password", changePassword, account.changePassword],
  ["delete account", deleteAccount, account.deleteAccount],
])("the %s form", (_name, POST, act) => {
  it.each([
    ["as the browser sends it", new URLSearchParams(words)],
    [
      "with files allowed",
      (() => {
        const form = new FormData();
        for (const [name, value] of Object.entries(words)) form.set(name, value);
        return form;
      })(),
    ],
  ])("pressed before the page has loaded changes nothing and says so: %s", async (_how, body) => {
    const res = await POST(request(body));
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/profile/settings");
    expect(new URL(res.headers.get("location")!).search).toBe("?notice=not_ready");
    expect(act).not.toHaveBeenCalled();
  });

  it("does what it says once the page has loaded", async () => {
    const res = await POST(request(JSON.stringify(words), "application/json"));
    expect(res.status).toBe(200);
    expect(act).toHaveBeenCalledTimes(1);
  });
});
