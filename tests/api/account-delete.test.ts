/**
 * POST /api/account/delete, Settings' Delete my account. The member lands on the page that
 * says the account is gone, so the language they were reading in has to last until then; the
 * rest of what this browser kept for them goes with the account.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

let cookieJar: FakeCookieJar;
const { destroy, deleteAccount } = vi.hoisted(() => ({
  destroy: vi.fn(),
  deleteAccount: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: () => cookieJar }));
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/db/client", () => ({ prisma: {} }));
vi.mock("@/lib/auth", () => ({ getSession: async () => ({ destroy }) }));
vi.mock("@/lib/auth/web-session", () => ({ userForSession: async () => ({ id: "u1" }) }));
vi.mock("@/lib/auth/account", () => ({ deleteAccount }));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 9, resetAt: 0 }),
}));

import { POST } from "@/app/api/account/delete/route";

const press = () =>
  POST(
    new NextRequest("http://localhost/api/account/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: "Dilexit-nos-24" }),
    }),
  );
const holds = (name: string) => cookieJar.__entries.get(name);

beforeEach(() => {
  cookieJar = createCookieJar({ vf_theme: "dark", vf_rite: "ukrainian", vf_locale: "ko" });
  destroy.mockReset();
  deleteAccount.mockReset().mockResolvedValue({ ok: true });
});

describe("POST /api/account/delete", () => {
  // /account-deletion?deleted=1 said it in the browser's language, not the member's.
  it("keeps the member's language for the page that says it was done, and no longer", async () => {
    expect((await press()).status).toBe(200);
    expect(holds("vf_locale")).toBe("ko");
    const kept = cookieJar.set.mock.calls.filter(([name]) => name === "vf_locale");
    expect(kept).toEqual([["vf_locale", "ko", expect.objectContaining({ path: "/", maxAge: 60 })]]);
  });

  it("logs this browser out and forgets the rest of what the member chose in it", async () => {
    await press();
    expect(destroy).toHaveBeenCalledTimes(1);
    for (const name of ["vf_theme", "vf_rite", "vf_country"]) {
      expect(holds(name), name).toBeFalsy();
    }
  });

  it("changes nothing in the browser when the password was wrong", async () => {
    deleteAccount.mockResolvedValue({ ok: false, reason: "wrong_password" });
    const res = await press();
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ message: "wrong_password" });
    expect(destroy).not.toHaveBeenCalled();
    expect(holds("vf_theme")).toBe("dark");
    expect(holds("vf_locale")).toBe("ko");
  });
});
