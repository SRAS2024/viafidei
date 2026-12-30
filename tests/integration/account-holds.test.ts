// Integration: an account on hold, end to end against a real Postgres. An admin holds it in
// the console; the website's session and the app's end at once; neither the website, the app,
// a refresh nor a password reset lets the member back in, and each says one sentence with
// support's address; everything they saved is still there when the hold is lifted.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

// The admin session store writes times as the server's clock has them, which production's
// Postgres keeps in UTC. A test database on a desk may not, so this connection says so.
vi.hoisted(() => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", "-c timezone=UTC");
  process.env.DATABASE_URL = url.toString();
});

let jar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers() }));

const mail: Mail[] = [];
let emailWorks = true;
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  isEmailConfigured: () => true,
  sendTransactionalEmail: async (message: Mail) => {
    if (!emailWorks) return { ok: false, reason: "send_failed" };
    mail.push(message);
    return { ok: true, delivery: "sent" };
  },
}));
vi.mock("@/lib/admin-worker/request-defender", () => ({
  defendFailedAdminLogin: async () => undefined,
  defendConfirmedBruteForce: async () => undefined,
  defendUnauthorizedMutation: async () => undefined,
}));

import { DELETE as oldDelete } from "@/app/api/admin/users/[id]/route";
import { POST as deleteForm } from "@/app/api/admin/accounts/[userId]/delete/route";
import { POST as holdForm } from "@/app/api/admin/accounts/[userId]/hold/route";
import { POST as liftForm } from "@/app/api/admin/accounts/[userId]/lift/route";
import { POST as noteForm } from "@/app/api/admin/accounts/[userId]/notes/route";
import { POST as resetForm } from "@/app/api/admin/accounts/[userId]/reset-link/route";
import { POST as sessionsForm } from "@/app/api/admin/accounts/[userId]/sessions/route";
import { POST as searchForm } from "@/app/api/admin/accounts/search/route";
import { POST as webLogin } from "@/app/api/auth/login/route";
import { POST as webReset } from "@/app/api/auth/reset-password/route";
import { POST as appLogin } from "@/app/api/v1/auth/login/route";
import { POST as appRefresh } from "@/app/api/v1/auth/refresh/route";
import { GET as appMe } from "@/app/api/v1/me/route";
import { listMemberActions } from "@/lib/accounts/member-actions";
import { openSessionsOf } from "@/lib/accounts/members";
import { getSession, issuePasswordResetToken } from "@/lib/auth";
import { hashPassword } from "@/lib/auth/password";
import { createWebSession, userForSession } from "@/lib/auth/web-session";
import { runRetentionSweep } from "@/lib/data/retention";
import { prisma } from "@/lib/db/client";
import {
  addAdmin,
  ADMIN_PASSWORD,
  clearAdmins,
  nextConnection,
  OWNER,
  ORIGIN,
  place,
  post,
  signInToConsole,
  stubOwner,
  type Mail,
} from "./console-helpers";

const DOMAIN = `holds-${randomBytes(3).toString("hex")}.integration.example`;
const PASSWORD = "Correct-horse-battery-9";
const HELD_EN = "This account is on hold: for help, write to support@averentium.com.";
const WHY = "Wrote to me from another address.";

const newBrowser = () => {
  jar = createCookieJar();
  return jar;
};

async function member(name = "emma") {
  return prisma.user.create({
    data: {
      email: `${name}-${randomBytes(3).toString("hex")}@${DOMAIN}`,
      passwordHash: await hashPassword(PASSWORD),
      firstName: name === "emma" ? "Emma" : "Marcus",
      lastName: name === "emma" ? "Dawson" : "Bryan",
    },
  });
}

/* ---- the member, on the website and in an app ---- */

const logInOnWebsite = async (email: string, password = PASSWORD) =>
  place(await webLogin(post("/api/auth/login", { email, password })));
const whoIsIn = async (browser: FakeCookieJar) => {
  const admins = jar;
  jar = browser;
  const user = await userForSession(await getSession());
  jar = admins;
  return user?.id ?? null;
};

const v1 = (path: string, init: { body?: unknown; token?: string; language?: string } = {}) =>
  new NextRequest(`https://etviafidei.com/api/v1/${path}`, {
    method: init.body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...(init.language ? { "accept-language": init.language } : {}),
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
const noParams = { params: Promise.resolve({}) } as never;
const logInWithApp = (email: string, password = PASSWORD, language?: string) =>
  appLogin(
    v1("auth/login", {
      body: {
        email,
        password,
        device: {
          name: "Emma's iPhone",
          platform: "ios",
          appVersion: "1.5.1",
          installId: `install-${randomBytes(8).toString("hex")}`,
        },
      },
      language,
    }),
    noParams,
  );
const refreshWith = (refreshToken: string) =>
  appRefresh(v1("auth/refresh", { body: { refreshToken } }), noParams);
const callWith = (token: string) => appMe(v1("me", { token }), noParams);

/* ---- the console's forms ---- */

type Form = (req: NextRequest, ctx: { params: Promise<{ userId: string }> }) => Promise<Response>;
const press = async (form: Form, userId: string, fields: Record<string, string> = {}) =>
  place(
    await form(post(`/api/admin/accounts/${userId}/x`, fields), {
      params: Promise.resolve({ userId }),
    }),
  );
const HOLD = { reason: "harassment", note: "Wrote threats to a priest.", confirm: "yes" };

const logOf = async (userId: string) =>
  (await listMemberActions({ userId })).rows.map((row) => [row.what, row.reason, row.note]);

async function cleanUp() {
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } });
}
beforeEach(async () => {
  stubOwner();
  nextConnection();
  emailWorks = true;
  await clearAdmins();
  newBrowser();
  await signInToConsole(mail);
});
afterAll(async () => {
  await cleanUp();
  await clearAdmins();
  vi.unstubAllEnvs();
});

describe("holding an account and lifting the hold", () => {
  it("ends every session at once, lets nobody back in, and loses nothing", async () => {
    const emma = await member();
    const marcus = await member("marcus");
    await prisma.journalEntry.create({
      data: { userId: emma.id, title: "Advent", body: "Prayed the Rosary." },
    });
    const admins = jar;

    // Signed in on the website and in an app.
    const browser = newBrowser();
    expect(await logInOnWebsite(emma.email)).not.toContain("error");
    const first = await logInWithApp(emma.email);
    expect(first.status).toBe(200);
    const { tokens } = (await first.json()) as {
      tokens: { accessToken: string; refreshToken: string };
    };
    expect((await callWith(tokens.accessToken)).status).toBe(200);
    const hers = newBrowser();
    await logInOnWebsite(marcus.email);
    const marcusBrowser = hers;
    expect(await whoIsIn(browser)).toBe(emma.id);

    jar = admins;
    expect(await press(holdForm, emma.id, HOLD)).toBe(`/admin/accounts/${emma.id}?done=held`);

    // At once: the website's session, the app's token, and its refresh.
    expect(await whoIsIn(browser)).toBeNull();
    expect((await callWith(tokens.accessToken)).status).toBe(401);
    const renewed = await refreshWith(tokens.refreshToken);
    expect(renewed.status).toBe(401);
    expect((await renewed.json()).error.reason).toBe("invalid_token");
    expect(await openSessionsOf(emma.id)).toEqual([]);
    // And nobody else's.
    expect(await whoIsIn(marcusBrowser)).toBe(marcus.id);

    // The website says the sentence after the right password, and only then.
    newBrowser();
    expect(await logInOnWebsite(emma.email)).toBe("/login?error=account_held");
    expect(jar.__entries.get("vf_session")).toBeFalsy();
    expect(await logInOnWebsite(emma.email, "wrong")).toBe("/login?error=invalid");

    // So does the app's answer, by a reason the installed apps know, in the reader's language.
    const refused = await logInWithApp(emma.email);
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toMatchObject({
      code: "forbidden",
      reason: "account_locked",
      held: true,
      message: HELD_EN,
    });
    const spanish = await logInWithApp(emma.email, PASSWORD, "es-MX");
    expect((await spanish.json()).error.message).toBe(
      "Esta cuenta está suspendida: para recibir ayuda, escribe a support@averentium.com.",
    );
    const wrong = await logInWithApp(emma.email, "wrong");
    expect(wrong.status).toBe(401);
    expect((await wrong.json()).error).not.toHaveProperty("held");
    expect(await openSessionsOf(emma.id)).toEqual([]);

    // Held once is held: the first reason stays.
    jar = admins;
    expect(await press(holdForm, emma.id, { ...HOLD, reason: "spam" })).toBe(
      `/admin/accounts/${emma.id}?problem=already`,
    );
    expect(await press(liftForm, emma.id, { note: WHY })).toBe(
      `/admin/accounts/${emma.id}?done=lifted`,
    );

    // The old sessions do not come alive again; a new sign-in works, and all is there.
    expect(await whoIsIn(browser)).toBeNull();
    expect((await refreshWith(tokens.refreshToken)).status).toBe(401);
    newBrowser();
    expect(await logInOnWebsite(emma.email)).not.toContain("error");
    expect((await logInWithApp(emma.email)).status).toBe(200);
    expect(await prisma.journalEntry.count({ where: { userId: emma.id } })).toBe(1);

    expect(await logOf(emma.id)).toEqual([
      ["Hold lifted", null, WHY],
      ["Put on hold", "Harassment or threats", "Wrote threats to a priest."],
    ]);
    const { rows } = await listMemberActions({ userId: emma.id });
    expect(rows.map((row) => row.adminName)).toEqual(["Super Admin", "Super Admin"]);
    const audit = await prisma.adminAuditLog.findMany({
      where: { entityType: "User", entityId: emma.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audit.map((row) => row.action)).toEqual([
      "admin.member.held",
      "admin.member.hold_lifted",
    ]);
    // The note is in one place, which a deletion clears.
    expect(JSON.stringify(audit)).not.toContain("threats to a priest");
  });

  it("refuses a sign-in made in the same moment as the hold, and one still open at the lift", async () => {
    const emma = await member();
    const admins = jar;
    /** A log in that had passed its check already writes its session, and hands out its cookie. */
    const lateLogIn = async () => {
      const id = await createWebSession(emma.id, { userAgent: null, deviceCredential: null });
      const browser = newBrowser();
      const session = await getSession();
      Object.assign(session, { userId: emma.id, role: "USER", webSessionId: id });
      await session.save();
      jar = admins;
      return browser;
    };
    const before = await lateLogIn();
    expect(await whoIsIn(before)).toBe(emma.id);
    await press(holdForm, emma.id, HOLD);
    const after = await lateLogIn();
    expect(await openSessionsOf(emma.id)).toHaveLength(1);
    expect(await whoIsIn(after)).toBeNull();
    await press(liftForm, emma.id, { note: WHY });
    expect(await whoIsIn(before)).toBeNull();
    expect(await whoIsIn(after)).toBeNull();
    expect(await openSessionsOf(emma.id)).toEqual([]);
  });

  it("ends a password reset on the same sentence, and keeps the new password for later", async () => {
    const emma = await member();
    const admins = jar;
    await press(holdForm, emma.id, HOLD);
    const next = "Another-horse-battery-8";
    const reset = async (json: boolean) => {
      const { token } = await issuePasswordResetToken(emma.id);
      const fields = { token, password: next, passwordConfirm: next };
      return webReset(
        json
          ? new NextRequest(`${ORIGIN}/api/auth/reset-password`, {
              method: "POST",
              headers: { "content-type": "application/json", origin: ORIGIN },
              body: JSON.stringify(fields),
            })
          : post("/api/auth/reset-password", fields),
      );
    };
    expect(await (await reset(true)).json()).toEqual({ ok: true, reset: true, held: true });
    expect(place(await reset(false))).toBe("/login?error=account_held");
    newBrowser();
    expect(await logInOnWebsite(emma.email, next)).toBe("/login?error=account_held");
    jar = admins;
    await press(liftForm, emma.id, { note: WHY });
    newBrowser();
    expect(await logInOnWebsite(emma.email, next)).not.toContain("error");
  });

  it("asks for a reason, a note and a yes, and holds nobody without them", async () => {
    const emma = await member();
    const at = `/admin/accounts/${emma.id}?problem=`;
    expect(await press(holdForm, emma.id)).toBe(`${at}reason&at=hold`);
    expect(await press(holdForm, emma.id, { ...HOLD, reason: "constructor" })).toBe(
      `${at}reason&at=hold`,
    );
    expect(await press(holdForm, emma.id, { ...HOLD, note: "because" })).toBe(`${at}note&at=hold`);
    expect(await press(holdForm, emma.id, { ...HOLD, confirm: "" })).toBe(`${at}confirm&at=hold`);
    expect(await press(liftForm, emma.id, { note: "" })).toBe(`${at}note&at=lift`);
    expect(await press(liftForm, emma.id, { note: "", from: "held" })).toBe(
      `/admin/accounts/held?problem=note&account=${emma.id}`,
    );
    expect(await press(liftForm, emma.id, { note: WHY })).toBe(`${at}not_held`);
    expect(await press(holdForm, "nobody", HOLD)).toBe("/admin/accounts?problem=missing");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: emma.id } })).heldAt).toBeNull();
    expect(await logOf(emma.id)).toEqual([]);
  });

  it("is one hold, however many press it at once", async () => {
    const emma = await member();
    const answers = await Promise.all([1, 2, 3, 4].map(() => press(holdForm, emma.id, HOLD)));
    expect(answers.filter((answer) => answer.endsWith("done=held"))).toHaveLength(1);
    expect(answers.filter((answer) => answer.endsWith("problem=already"))).toHaveLength(3);
    expect(await logOf(emma.id)).toHaveLength(1);
  });
});

describe("ending sessions", () => {
  it("ends the one that was picked and keeps the others, or ends them all", async () => {
    const emma = await member();
    const admins = jar;
    const browser = newBrowser();
    await logInOnWebsite(emma.email);
    const { tokens } = await (await logInWithApp(emma.email)).json();
    jar = admins;

    const open = await openSessionsOf(emma.id);
    expect(open.map((session) => session.door).sort()).toEqual(["Website", "iPhone or iPad app"]);
    const app = open.find((session) => session.ref.place === "app")!;
    const at = `/admin/accounts/${emma.id}`;
    const end = (session: string, note = WHY) => press(sessionsForm, emma.id, { session, note });

    expect(await end(`app:${app.ref.id}`, "no")).toBe(`${at}?problem=note&at=sessions`);
    expect(await end("phone:1")).toBe(`${at}?problem=form&at=sessions`);
    expect((await callWith(tokens.accessToken)).status).toBe(200);
    expect(await end(`app:${app.ref.id}`)).toBe(`${at}?done=session_ended`);
    expect((await callWith(tokens.accessToken)).status).toBe(401);
    expect(await whoIsIn(browser)).toBe(emma.id);
    expect(await end(`app:${app.ref.id}`)).toBe(`${at}?problem=gone`);

    expect(await end("all")).toBe(`${at}?done=signed_out`);
    expect(await whoIsIn(browser)).toBeNull();
    expect(await end("all")).toBe(`${at}?problem=none`);
    // Signed out is not held: the member can come straight back.
    newBrowser();
    expect(await logInOnWebsite(emma.email)).not.toContain("error");
    expect(await logOf(emma.id)).toEqual([
      ["Signed out everywhere", null, WHY],
      ["One session ended", null, `Emma's iPhone. ${WHY}`],
    ]);
  });

  it("never ends somebody else's session by its id", async () => {
    const emma = await member();
    const marcus = await member("marcus");
    const admins = jar;
    const browser = newBrowser();
    await logInOnWebsite(marcus.email);
    jar = admins;
    const [his] = await openSessionsOf(marcus.id);
    expect(
      await press(sessionsForm, emma.id, { session: `website:${his!.ref.id}`, note: WHY }),
    ).toBe(`/admin/accounts/${emma.id}?problem=gone`);
    expect(await whoIsIn(browser)).toBe(marcus.id);
  });
});

describe("a password reset link", () => {
  it("goes to the member's own address, three in a quarter of an hour, and not while held", async () => {
    const emma = await member();
    const at = `/admin/accounts/${emma.id}`;
    mail.length = 0;
    emailWorks = false;
    expect(await press(resetForm, emma.id)).toBe(`${at}?problem=unsent&at=reset`);
    // The link nobody was sent is gone.
    expect(await prisma.passwordResetToken.count({ where: { userId: emma.id } })).toBe(0);
    emailWorks = true;
    expect(await press(resetForm, emma.id)).toBe(`${at}?done=reset`);
    expect(mail.map((message) => message.to)).toEqual([emma.email]);
    expect(mail[0]!.textBody).toContain("/reset-password?token=");
    expect(await press(resetForm, emma.id)).toBe(`${at}?done=reset`);
    expect(await press(resetForm, emma.id)).toBe(`${at}?problem=waiting&at=reset`);
    await press(holdForm, emma.id, HOLD);
    expect(await press(resetForm, emma.id)).toBe(`${at}?problem=on_hold&at=reset`);
    expect(mail).toHaveLength(2);
    expect((await logOf(emma.id)).map(([what]) => what)).toEqual([
      "Put on hold",
      "Password reset link sent",
      "Password reset link sent",
    ]);
  });
});

describe("the record of it all", () => {
  it("cannot be changed or taken away; a note is cleared with the account, and nothing else", async () => {
    const emma = await member();
    await press(noteForm, emma.id, { note: "Asked about the Rosary by telephone." });
    await press(holdForm, emma.id, HOLD);
    const [row] = await prisma.memberAction.findMany({ where: { userId: emma.id } });
    await expect(prisma.memberAction.delete({ where: { id: row!.id } })).rejects.toThrow(
      /MemberAction rows are kept/,
    );
    await expect(
      prisma.memberAction.update({ where: { id: row!.id }, data: { note: "Something else." } }),
    ).rejects.toThrow(/cannot be changed/);
    await expect(
      prisma.memberAction.update({ where: { id: row!.id }, data: { adminName: "Nobody" } }),
    ).rejects.toThrow(/cannot be changed/);

    // Deleted by the member, by an admin or by a script: what is left names nobody.
    await prisma.user.delete({ where: { id: emma.id } });
    expect((await runRetentionSweep()).clearedAdminNotes).toBeGreaterThanOrEqual(2);
    expect(await logOf(emma.id)).toEqual([
      ["Put on hold", "Harassment or threats", null],
      ["Note", null, null],
    ]);
  });
});

describe("deleting an account from its page", () => {
  it("asks for a reason and the admin's own password, then leaves one line without a name", async () => {
    const emma = await member();
    const admins = jar;
    const browser = newBrowser();
    await logInOnWebsite(emma.email);
    jar = admins;
    await press(noteForm, emma.id, { note: "Emma asked for this by email." });
    const at = `/admin/accounts/${emma.id}?problem=`;
    const go = (fields: Record<string, string>) => press(deleteForm, emma.id, fields);
    expect(await go({ password: OWNER.password })).toBe(`${at}reason&at=delete`);
    expect(await go({ reason: "asked" })).toBe(`${at}password&at=delete`);
    expect(await go({ reason: "asked", password: "wrong" })).toBe(`${at}password&at=delete`);
    expect(await prisma.user.count({ where: { id: emma.id } })).toBe(1);

    expect(await go({ reason: "asked", password: OWNER.password })).toBe(
      "/admin/accounts?done=deleted",
    );
    expect(await prisma.user.count({ where: { id: emma.id } })).toBe(0);
    expect(await whoIsIn(browser)).toBeNull();
    const { rows } = await listMemberActions({ userId: emma.id });
    expect(rows.map((row) => [row.what, row.reason, row.note, row.member.name])).toEqual([
      ["Account deleted", "The member asked for it", null, null],
      ["Note", null, null, null],
    ]);
    expect(await go({ reason: "asked", password: OWNER.password })).toBe(
      "/admin/accounts?problem=missing",
    );
  });

  it("is written down the same way when it comes through the older address", async () => {
    const emma = await member();
    const answer = await oldDelete(
      new NextRequest(`${ORIGIN}/api/admin/users/${emma.id}`, {
        method: "DELETE",
        headers: { "content-type": "application/json", origin: ORIGIN, host: "localhost:3000" },
        body: JSON.stringify({ password: OWNER.password }),
      }),
      { params: Promise.resolve({ id: emma.id }) },
    );
    expect(answer.status).toBe(200);
    expect(await logOf(emma.id)).toEqual([["Account deleted", null, null]]);
  });

  it("never deletes a row that is no member", async () => {
    const admin = await prisma.user.create({
      data: {
        email: `admin-${randomBytes(3).toString("hex")}@${DOMAIN}`,
        passwordHash: "x",
        firstName: "Old",
        lastName: "Admin",
        role: "ADMIN",
      },
    });
    expect(await press(deleteForm, admin.id, { reason: "other", password: OWNER.password })).toBe(
      "/admin/accounts?problem=admin_role",
    );
    expect(await press(holdForm, admin.id, HOLD)).toBe("/admin/accounts?problem=missing");
    expect(await prisma.user.count({ where: { id: admin.id } })).toBe(1);
  });
});

describe("who may do what", () => {
  const forms: [string, Form, Record<string, string>][] = [
    ["hold", holdForm, HOLD],
    ["lift", liftForm, { note: WHY }],
    ["sessions", sessionsForm, { session: "all", note: WHY }],
    ["notes", noteForm, { note: WHY }],
    ["reset-link", resetForm, {}],
    ["delete", deleteForm, { reason: "other", password: ADMIN_PASSWORD }],
  ];
  const raw = (form: Form, userId: string, fields = {}, headers = {}) =>
    form(post(`/api/admin/accounts/${userId}/x`, fields, headers), {
      params: Promise.resolve({ userId }),
    });

  it("a Support Admin does everything but delete; an Admin deletes too", async () => {
    const support = await addAdmin(mail, "SUPPORT");
    newBrowser();
    await signInToConsole(mail, support, ADMIN_PASSWORD);
    const emma = await member();
    const status: Record<string, number> = {};
    for (const [name, form, fields] of forms) {
      status[name] = (await raw(form, emma.id, fields)).status;
    }
    expect(status).toEqual({
      hold: 303,
      lift: 303,
      sessions: 303,
      notes: 303,
      "reset-link": 303,
      delete: 403,
    });
    expect(await prisma.user.count({ where: { id: emma.id } })).toBe(1);
    const { rows } = await listMemberActions({ userId: emma.id });
    expect(new Set(rows.map((row) => row.adminName))).toEqual(new Set(["Marcus Bryan"]));

    newBrowser();
    await signInToConsole(mail);
    const admin = await addAdmin(mail, "ADMIN");
    newBrowser();
    await signInToConsole(mail, admin, ADMIN_PASSWORD);
    // Their own password, not the Super Admin's.
    expect(await press(deleteForm, emma.id, { reason: "other", password: OWNER.password })).toBe(
      `/admin/accounts/${emma.id}?problem=password&at=delete`,
    );
    expect(await press(deleteForm, emma.id, { reason: "other", password: ADMIN_PASSWORD })).toBe(
      "/admin/accounts?done=deleted",
    );
  });

  it("nobody signed out, and no other site's page, does anything", async () => {
    const emma = await member();
    for (const [name, form, fields] of forms) {
      const foreign = await raw(form, emma.id, fields, { origin: "https://evil.example" });
      expect(foreign.status, name).toBe(403);
    }
    newBrowser();
    for (const [name, form, fields] of forms) {
      expect(await press(form, emma.id, fields), name).toBe("/admin/login");
    }
    expect(place(await searchForm(post("/api/admin/accounts/search", { q: "emma" })))).toBe(
      "/admin/login",
    );
    expect(await logOf(emma.id)).toEqual([]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: emma.id } })).heldAt).toBeNull();
  });
});
