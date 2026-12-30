/**
 * POST /api/account/logout-all, the website's Log out of every device (Settings). It takes
 * no password, so who may ask is the whole of its protection: a login that is alive on the
 * server, of the member whose page it was pressed on, from this site's own pages
 * (tests/security/member-origin.test.ts), a limited number of times.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";
import { prismaMock, resetPrismaMock, runMemberTransactions } from "../helpers/prisma-mock";

let cookieJar: FakeCookieJar;
const rateLimitMock = vi.fn();

vi.mock("next/headers", () => ({ cookies: () => cookieJar }));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: (...args: unknown[]) => rateLimitMock(...args),
}));

import { POST } from "@/app/api/account/logout-all/route";
import { getSession, recordUserSignIn } from "@/lib/auth";
import { hashOpaqueToken, issueOpaqueToken } from "@/lib/auth/opaque-token";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const member = {
  id: "u1",
  email: "emma@example.test",
  firstName: "Emma",
  lastName: "Dawson",
  role: "USER",
  credentialVersion: "v1",
};
const PREFERENCES = { vf_theme: "dark", vf_rite: "roman", vf_country: "US", vf_locale: "es" };

function press(body: unknown = { account: "u1" }, raw?: string): NextRequest {
  return new Request("https://etviafidei.com/api/account/logout-all", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: raw ?? JSON.stringify(body),
  }) as unknown as NextRequest;
}

/** A browser that logged in: the sealed cookie, and its row while the login is alive. */
async function loggedIn({ alive = true } = {}) {
  const webSessionId = issueOpaqueToken("webSession");
  const session = await getSession();
  recordUserSignIn(session, member, webSessionId);
  await session.save();
  prismaMock.session.findUnique.mockImplementation(async (args) =>
    alive && args.where.tokenHash === hashOpaqueToken(webSessionId)
      ? {
          id: "s1",
          userId: "u1",
          expiresAt: new Date(Date.now() + 60_000),
          lastSeenAt: new Date(),
          user: member,
        }
      : null,
  );
}

const stillHolds = (name: string) => Boolean(cookieJar.__entries.get(name));

beforeEach(() => {
  resetPrismaMock();
  cookieJar = createCookieJar(PREFERENCES);
  rateLimitMock.mockReset().mockResolvedValue({ ok: true, remaining: 9, resetAt: 0 });
  runMemberTransactions();
  prismaMock.session.deleteMany.mockResolvedValue({ count: 2 });
  prismaMock.appSession.deleteMany.mockResolvedValue({ count: 1 });
});

describe("POST /api/account/logout-all", () => {
  it("ends every website and app login of the member together, and forgets this browser", async () => {
    await loggedIn();
    expect(stillHolds("vf_session")).toBe(true);
    const res = await POST(press());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, loggedOut: true });

    // One transaction: never some of the devices only.
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(prismaMock.appSession.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    // Cookies from before server-side sessions end by a new credential version.
    const renewed = prismaMock.user.updateMany.mock.calls[0]![0];
    expect(renewed.where).toEqual({ id: "u1" });
    expect(renewed.data.credentialVersion).toMatch(/^[A-Za-z0-9_-]{43}$/);

    expect(stillHolds("vf_session")).toBe(false);
    // As Log out does: the next person here starts with the site's own settings.
    for (const name of ["vf_theme", "vf_rite", "vf_country"]) {
      expect(stillHolds(name), name).toBe(false);
    }
  });

  // The log-in page says "You logged out of every device." in the language of this cookie: it
  // used to go at once, and a member reading Spanish was told in the browser's English.
  it("keeps the member's language for the page that says it was done, and no longer", async () => {
    await loggedIn();
    await POST(press());
    expect(cookieJar.__entries.get("vf_locale")).toBe("es");
    const kept = cookieJar.set.mock.calls.filter(([name]) => name === "vf_locale");
    expect(kept).toEqual([["vf_locale", "es", expect.objectContaining({ path: "/", maxAge: 60 })]]);
  });

  it("keeps nothing of a language the site does not have", async () => {
    cookieJar.__entries.set("vf_locale", "xx");
    await loggedIn();
    await POST(press());
    expect(stillHolds("vf_locale")).toBe(false);
  });

  it("gives each account ten tries in 15 minutes, counted apart from password guesses", async () => {
    await loggedIn();
    await POST(press());
    expect(rateLimitMock).toHaveBeenCalledTimes(1);
    expect(rateLimitMock).toHaveBeenCalledWith(
      "account-logout-all:u1",
      RATE_POLICIES.accountSecurity,
      { ipAddress: "203.0.113.9", userId: "u1" },
    );
    rateLimitMock.mockResolvedValue({ ok: false, remaining: 0, resetAt: 0 });
    await loggedIn();
    const res = await POST(press());
    expect(res.status).toBe(429);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(stillHolds("vf_session")).toBe(true);
  });

  it("refuses a browser with no login, and changes nothing", async () => {
    const res = await POST(press());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: "unauthorized" });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(rateLimitMock).not.toHaveBeenCalled();
    expect(stillHolds("vf_locale")).toBe(true);
  });

  it("says so when the browser carries a login the server has ended", async () => {
    await loggedIn({ alive: false });
    const res = await POST(press());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: "unauthorized", message: "ended" });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("an administrator's login is not a member's", async () => {
    const session = await getSession();
    session.role = "ADMIN";
    session.userEmail = "admin";
    await session.save();
    const res = await POST(press());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: "unauthorized" });
  });

  it("never logs out the member logged in now from a page left open by another", async () => {
    await loggedIn();
    const res = await POST(press({ account: "someone-else" }));
    expect(res.status).toBe(409);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(stillHolds("vf_session")).toBe(true);
    expect(stillHolds("vf_locale")).toBe(true);
    // Not one of their ten tries: a page left open must not use them up.
    expect(rateLimitMock).not.toHaveBeenCalled();
  });

  it.each([
    ["no body", ""],
    ["not JSON", "account=u1"],
    ["no account", "{}"],
    ["an empty account", JSON.stringify({ account: "" })],
    ["an account that is not text", JSON.stringify({ account: { id: "u1" } })],
  ])("refuses a request with %s", async (_name, raw) => {
    await loggedIn();
    const res = await POST(press(undefined, raw));
    expect(res.status).toBe(400);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(rateLimitMock).not.toHaveBeenCalled();
    expect(stillHolds("vf_session")).toBe(true);
  });

  it("keeps this browser logged in when the database could not do it, so it can be tried again", async () => {
    await loggedIn();
    prismaMock.$transaction.mockRejectedValue(new Error("connection lost"));
    await expect(POST(press())).rejects.toThrow("connection lost");
    expect(stillHolds("vf_session")).toBe(true);
    expect(stillHolds("vf_locale")).toBe(true);
  });
});
