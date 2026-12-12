// Integration: Log out of every device, from the website's Settings (POST
// /api/account/logout-all) and from an app (POST /api/v1/auth/logout-all), against a real
// Postgres: every browser and every app of that member is out, at once and together, and
// nobody else is.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

let cookieJar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: () => cookieJar }));

import { POST as deletePost } from "@/app/api/account/delete/route";
import { POST as logoutAllPost } from "@/app/api/account/logout-all/route";
import { POST as appLogoutAllPost } from "@/app/api/v1/auth/logout-all/route";
import { getSession, hashPassword, recordUserSignIn } from "@/lib/auth";
import { endEverySignIn } from "@/lib/auth/account";
import {
  authenticateAccessToken,
  createAppSession,
  refreshAppSession,
} from "@/lib/auth/app-session";
import { createWebSession, userForSession } from "@/lib/auth/web-session";
import { prisma } from "@/lib/db/client";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const PREFIX = `int-logout-all-${randomBytes(3).toString("hex")}`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;

async function makeMember(name: string) {
  return prisma.user.create({
    data: {
      email: `${PREFIX}-${name}@integration.test`,
      passwordHash: await hashPassword(PASSWORD),
      firstName: "Emma",
      lastName: "Dawson",
      credentialVersion: `${PREFIX}-${name}`,
    },
  });
}
type Member = Awaited<ReturnType<typeof makeMember>>;

/** Runs `work` as a request from that browser: its cookies, and what it sets. */
async function inBrowser<T>(browser: FakeCookieJar, work: () => Promise<T>): Promise<T> {
  cookieJar = browser;
  return work();
}

/** A browser the member has logged in on. */
async function browserOf(member: Member): Promise<FakeCookieJar> {
  const browser = createCookieJar({ vf_locale: "es" });
  await inBrowser(browser, async () => {
    const session = await getSession();
    const raw = await createWebSession(member.id, { userAgent: null, deviceCredential: null });
    recordUserSignIn(session, member, raw);
    await session.save();
  });
  return browser;
}

/** A browser still holding a cookie from before sign-ins were rows in the database. */
async function browserFromBefore(member: Member): Promise<FakeCookieJar> {
  const browser = createCookieJar();
  await inBrowser(browser, async () => {
    const session = await getSession();
    session.userId = member.id;
    session.role = "USER";
    session.credentialVersion = member.credentialVersion ?? undefined;
    await session.save();
  });
  return browser;
}

const appOf = async (member: Member) =>
  (await createAppSession(member.id, { name: "Emma's iPhone", platform: "ios" })).tokens;

const whoIsIn = (browser: FakeCookieJar) =>
  inBrowser(browser, async () => (await userForSession(await getSession()))?.id ?? null);

const appIsIn = async (tokens: { accessToken: string }) =>
  (await authenticateAccessToken(tokens.accessToken))?.user.id ?? null;

const press = (browser: FakeCookieJar, account: string) =>
  inBrowser(browser, () =>
    logoutAllPost(
      new NextRequest("https://etviafidei.com/api/account/logout-all", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.18.7.7" },
        body: JSON.stringify({ account }),
      }),
    ),
  );

async function cleanup() {
  const ids = (
    await prisma.user.findMany({
      where: { email: { startsWith: PREFIX } },
      select: { id: true },
    })
  ).map((u) => u.id);
  await prisma.rateLimitBucket.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

let emma: Member;
let marcus: Member;

beforeAll(async () => {
  await cleanup();
  emma = await makeMember("emma");
  marcus = await makeMember("marcus");
});
beforeEach(async () => {
  await prisma.rateLimitBucket.deleteMany({ where: { userId: { in: [emma.id, marcus.id] } } });
  // As the tests before left it, so each starts from a version its own cookies carry.
  emma = await prisma.user.findUniqueOrThrow({ where: { id: emma.id } });
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(cleanup);

describe("Log out of every device (real DB)", () => {
  it("from the website: every browser and every app of the member is out, and nobody else is", async () => {
    const here = await browserOf(emma);
    const library = await browserOf(emma);
    const old = await browserFromBefore(emma);
    const phone = await appOf(emma);
    const tablet = await appOf(emma);
    const marcusBrowser = await browserOf(marcus);
    const marcusPhone = await appOf(marcus);
    for (const browser of [here, library, old]) expect(await whoIsIn(browser)).toBe(emma.id);

    const res = await press(here, emma.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, loggedOut: true });

    for (const browser of [here, library, old]) expect(await whoIsIn(browser)).toBeNull();
    for (const app of [phone, tablet]) {
      expect(await appIsIn(app)).toBeNull();
      // Nor can the app buy its way back in with what it kept.
      expect(await refreshAppSession(app.refreshToken)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await prisma.session.count({ where: { userId: emma.id } })).toBe(0);
    expect(await prisma.appSession.count({ where: { userId: emma.id } })).toBe(0);
    expect(here.__entries.get("vf_session")).toBeFalsy();
    expect(here.__entries.get("vf_locale")).toBeFalsy();

    expect(await whoIsIn(marcusBrowser)).toBe(marcus.id);
    expect(await appIsIn(marcusPhone)).toBe(marcus.id);

    // The account itself is as it was, and the member can come back.
    const back = await browserOf(await prisma.user.findUniqueOrThrow({ where: { id: emma.id } }));
    expect(await whoIsIn(back)).toBe(emma.id);
  });

  it("from an app: the same", async () => {
    const browser = await browserOf(emma);
    const old = await browserFromBefore(emma);
    const phone = await appOf(emma);
    const tablet = await appOf(emma);
    const marcusPhone = await appOf(marcus);
    const res = await appLogoutAllPost(
      new NextRequest("https://etviafidei.com/api/v1/auth/logout-all", {
        method: "POST",
        headers: { authorization: `Bearer ${phone.accessToken}` },
      }),
    );
    expect(res.status).toBe(204);
    expect(await whoIsIn(browser)).toBeNull();
    expect(await whoIsIn(old)).toBeNull();
    expect(await appIsIn(phone)).toBeNull();
    expect(await appIsIn(tablet)).toBeNull();
    expect(await appIsIn(marcusPhone)).toBe(marcus.id);
  });

  it("an answer that got lost: the same browser asks again and hears its login was ended", async () => {
    const here = await browserOf(emma);
    const cookie = here.__entries.get("vf_session")!;
    expect((await press(here, emma.id)).status).toBe(200);
    // The answer never came, so the browser never heard that its cookie is to go.
    here.__entries.set("vf_session", cookie);
    const again = await press(here, emma.id);
    expect(again.status).toBe(401);
    expect(await again.json()).toMatchObject({ ok: false, message: "ended" });
  });

  it("a page left open while another member logged in logs nobody out", async () => {
    const shared = await browserOf(marcus);
    const marcusPhone = await appOf(marcus);
    const emmaPhone = await appOf(emma);
    expect((await press(shared, emma.id)).status).toBe(409);
    expect(await whoIsIn(shared)).toBe(marcus.id);
    expect(await appIsIn(marcusPhone)).toBe(marcus.id);
    expect(await appIsIn(emmaPhone)).toBe(emma.id);
  });

  it("wrong passwords tried in a browser left logged in never use up the way to log it out", async () => {
    // rateLimit() clears out old counts after one call in 200, by chance; where Postgres keeps
    // another time zone than UTC (this Mac's is America/Denver) that takes the live ones too.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const library = await browserOf(emma);
    const guess = () =>
      inBrowser(library, () =>
        deletePost(
          new NextRequest("https://etviafidei.com/api/account/delete", {
            method: "POST",
            headers: { "content-type": "application/json", "x-forwarded-for": "198.18.7.8" },
            body: JSON.stringify({ currentPassword: "not-the-password" }),
          }),
        ),
      );
    for (let i = 0; i < RATE_POLICIES.accountSecurity.max; i++) {
      expect((await guess()).status).toBe(401);
    }
    expect((await guess()).status).toBe(429);
    const here = await browserOf(emma);
    expect((await press(here, emma.id)).status).toBe(200);
    expect(await whoIsIn(library)).toBeNull();
  });

  it("two devices asking at once, while a phone logs in and another renews its login", async () => {
    for (let round = 0; round < 10; round++) {
      const renewing = await appOf(emma);
      await Promise.all([
        endEverySignIn(emma.id),
        endEverySignIn(emma.id),
        appOf(emma),
        refreshAppSession(renewing.refreshToken),
      ]);
      // Whatever came in while they ran, the next one ends it all.
      await endEverySignIn(emma.id);
      expect(await prisma.appSession.count({ where: { userId: emma.id } })).toBe(0);
    }
  });

  it("an account deleted a moment before is no failure", async () => {
    await expect(endEverySignIn("no-such-account")).resolves.toBeUndefined();
  });
});
