/**
 * The count that holds guesses of a member's password (10 in 15 minutes, shared by the
 * website and the apps) counts the guesses, and nothing else. Every request used to be
 * counted, so ten new passwords that the rules refused kept the member from changing it,
 * and from deleting the account, for a quarter of an hour.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  endEverySignIn: vi.fn(),
}));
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
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/auth/session", () => ({ recordUserSignIn: vi.fn() }));
vi.mock("@/lib/auth/app-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/app-session")>()),
  authenticateAccessToken: async () => ({
    user: { id: "u1", email: "emma@example.com" },
    session: { id: "s1", platform: "ios" },
  }),
}));
const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: (...args: unknown[]) => rateLimit(...args),
}));

import { NextRequest } from "next/server";

import { POST as siteDelete } from "@/app/api/account/delete/route";
import { POST as sitePassword } from "@/app/api/account/password/route";
import { POST as appPassword } from "@/app/api/v1/me/password/route";
import { DELETE as appDelete } from "@/app/api/v1/me/route";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const CURRENT = "Dilexit-nos-24";
const NEW = "Fides-et-ratio-98";

const send = (route: (req: NextRequest) => Promise<Response>, body: unknown, method = "POST") =>
  route(
    new NextRequest("http://localhost/api/account", {
      method,
      headers: { "content-type": "application/json", authorization: "Bearer vfa_emma" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const ROUTES = [
  {
    name: "the website's change password form",
    route: sitePassword,
    guess: { currentPassword: CURRENT, newPassword: NEW, newPasswordConfirm: NEW },
    noGuess: [
      { currentPassword: CURRENT, newPassword: "weak", newPasswordConfirm: "weak" },
      { currentPassword: CURRENT, newPassword: NEW, newPasswordConfirm: `${NEW}x` },
      { currentPassword: "", newPassword: NEW, newPasswordConfirm: NEW },
    ],
    act: account.changePassword,
  },
  {
    name: "the website's delete account form",
    route: siteDelete,
    guess: { currentPassword: CURRENT },
    noGuess: [{ currentPassword: "" }],
    act: account.deleteAccount,
  },
  {
    name: "the apps' change password page",
    route: appPassword,
    guess: { currentPassword: CURRENT, newPassword: NEW },
    noGuess: [
      { currentPassword: CURRENT, newPassword: "weak" },
      { currentPassword: "", newPassword: NEW },
    ],
    act: account.changePassword,
  },
  {
    name: "the apps' delete account page",
    route: appDelete,
    method: "DELETE",
    guess: { currentPassword: CURRENT },
    noGuess: [{ currentPassword: "" }],
    act: account.deleteAccount,
  },
];

beforeEach(() => {
  rateLimit.mockReset().mockResolvedValue({ ok: true, remaining: 9, resetAt: 0 });
  for (const act of Object.values(account)) act.mockReset().mockResolvedValue({ ok: true });
});

describe.each(ROUTES)("$name", ({ route, guess, noGuess, act, method }) => {
  it("counts a try of the password, before it is looked at", async () => {
    expect((await send(route, guess, method)).ok).toBe(true);
    expect(rateLimit).toHaveBeenCalledTimes(1);
    expect(rateLimit.mock.lastCall!.slice(0, 2)).toEqual([
      "account-security:u1",
      RATE_POLICIES.accountSecurity,
    ]);
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    act.mockClear();
    expect((await send(route, guess, method)).status).toBe(429);
    expect(act).not.toHaveBeenCalled();
  });

  it("does not count a request in which no password is tried", async () => {
    for (const body of [...noGuess, {}, "not json"]) {
      const { status } = await send(route, body, method);
      expect([400, 422], JSON.stringify(body)).toContain(status);
    }
    expect(rateLimit).not.toHaveBeenCalled();
    expect(act).not.toHaveBeenCalled();
  });
});
