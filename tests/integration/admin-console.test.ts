// Integration: the admin console's own people, against a real Postgres. An invitation, the
// password it sets, both steps of the sign-in with the code read from the email, and every
// way that access ends: disabled, deleted, a new role, a new password.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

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

const mail: { to: string; subject: string; textBody: string }[] = [];
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  isEmailConfigured: () => true,
  sendTransactionalEmail: async (message: (typeof mail)[number]) => {
    mail.push(message);
    return { ok: true, delivery: "sent" };
  },
}));
const defend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/admin-worker/request-defender", () => ({
  defendFailedAdminLogin: async () => undefined,
  defendConfirmedBruteForce: async () => undefined,
  defendUnauthorizedMutation: (...args: unknown[]) => defend(...args),
}));

import { POST as changePerson } from "@/app/api/admin/admins/[id]/route";
import { POST as addPerson } from "@/app/api/admin/admins/route";
import { GET as readAudit } from "@/app/api/admin/audit/route";
import { POST as login } from "@/app/api/admin/login/route";
import { POST as myPassword } from "@/app/api/admin/me/password/route";
import { POST as mySessions } from "@/app/api/admin/me/sessions/route";
import { POST as forgot } from "@/app/api/admin/password/forgot/route";
import { POST as setPassword } from "@/app/api/admin/password/set/route";
import { GET as readAccounts } from "@/app/api/admin/users/route";
import { POST as verify } from "@/app/api/auth/admin-2fa/verify/route";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { activeSupportAdmins } from "@/lib/support/actor";
import { assignTicket, routeTicket, setAvailability } from "@/lib/support/routing";
import { cleanDesk, superAdmin, ticket } from "./support-helpers";

const ORIGIN = "http://localhost:3000";
const OWNER_EMAIL = "owner@example.com";
const OWNER_PASSWORD = randomBytes(18).toString("base64url");
const PASSWORD = `Quiet harbour ${randomBytes(6).toString("hex")}`;
let connection = 1;

function post(path: string, fields: Record<string, string> = {}): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      host: "localhost:3000",
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15",
      "x-forwarded-for": `198.51.100.${connection}`,
    },
    body: new URLSearchParams(fields).toString(),
  });
}
const get = (path: string) =>
  new NextRequest(`${ORIGIN}${path}`, { headers: { host: "localhost:3000" } });
const place = (response: Response) => {
  const url = new URL(response.headers.get("location") ?? "/none", ORIGIN);
  return url.pathname + url.search;
};
const newBrowser = () => {
  jar = createCookieJar();
  return jar;
};

/** Both steps, as a person does them: the code is read from the email sent to `to`. */
async function signIn(name: string, password: string, to: string): Promise<string> {
  mail.length = 0;
  const first = await login(post("/api/admin/login", { email: name, password }));
  if (place(first) !== "/admin/login?stage=code") return place(first);
  // Only the password so far: nothing is open yet.
  expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
  const sent = mail.filter((message) => message.subject === "Admin sign-in code");
  expect(sent.map((message) => message.to)).toEqual([to]);
  const code = /\b(\d{6})\b/.exec(sent[0]!.textBody)![1]!;
  return place(await verify(post("/api/auth/admin-2fa/verify", { code })));
}
const linkToken = () => /\/admin\/set-password\/([\w-]{43})/.exec(mail.at(-1)!.textBody)![1]!;

async function invite(first: string, role: string): Promise<{ id: string; email: string }> {
  const email = `${first.toLowerCase()}-${randomBytes(4).toString("hex")}@example.com`;
  const made = await addPerson(
    post("/api/admin/admins", { firstName: first, lastName: "Dawson", email, role }),
  );
  expect(place(made)).toMatch(/^\/admin\/admins\/[a-z0-9]+\?done=added$/);
  return { id: place(made).split("/")[3]!.split("?")[0]!, email };
}

async function accept(email: string, password = PASSWORD, token = linkToken()) {
  return place(
    await setPassword(post("/api/admin/password/set", { token, email, password, again: password })),
  );
}

const act = (id: string, fields: Record<string, string>) =>
  changePerson(post(`/api/admin/admins/${id}`, fields), { params: Promise.resolve({ id }) });

afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.$disconnect();
});
beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", OWNER_EMAIL);
  vi.stubEnv("ADMIN_USERNAME", "owner");
  vi.stubEnv("ADMIN_PASSWORD", OWNER_PASSWORD);
  connection += 1;
  defend.mockClear();
  newBrowser();
  await prisma.adminUser.deleteMany();
  await prisma.rateLimitBucket.deleteMany();
  await prisma.$executeRaw`DELETE FROM "AdminSession"`;
});

describe("the Super Admin", () => {
  it.each([["OWNER@example.com"], ["owner"]])(
    "signs in as %s with the emailed code",
    async (name) => {
      expect(await signIn(name, OWNER_PASSWORD, OWNER_EMAIL)).toBe("/admin?welcome=1");
      expect(await requireAdmin()).toMatchObject({
        id: "super",
        role: "SUPER_ADMIN",
        email: OWNER_EMAIL,
        username: "owner",
      });
    },
  );

  it("is signed out by a changed ADMIN_PASSWORD, and refused with a wrong one", async () => {
    expect(await signIn("owner", "wrong", OWNER_EMAIL)).toBe("/admin/login?error=invalid");
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    vi.stubEnv("ADMIN_PASSWORD", "something else entirely");
    expect(await requireAdmin()).toBeNull();
    vi.stubEnv("ADMIN_PASSWORD", OWNER_PASSWORD);
  });

  it("keeps a session opened by the release before, which wrote no owner", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    await prisma.$executeRaw`UPDATE "AdminSession" SET "adminId" = NULL, "credentialTag" = NULL`;
    expect(await requireAdmin()).toMatchObject({ id: "super" });
    // One that names somebody else is not the Super Admin's.
    await prisma.$executeRaw`UPDATE "AdminSession" SET "adminUsername" = 'emma@example.com'`;
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
  });
});

describe("an invited admin", () => {
  it("accepts, signs in with a code sent to their own address, and stops when disabled", async () => {
    const owner = newBrowser();
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "ADMIN");
    expect(mail.at(-1)!.to).toBe(emma.email);
    const token = linkToken();

    const theirs = newBrowser();
    expect(await signIn(emma.email, PASSWORD, emma.email)).toBe("/admin/login?error=invalid");
    expect(await accept("somebody@example.com", PASSWORD, token)).toMatch(/problem=confirm_email$/);
    expect(await accept(emma.email, "short", token)).toMatch(/problem=weak$/);
    expect(await accept(emma.email, PASSWORD, token)).toBe("/admin/login?set=1");
    expect(await accept(emma.email, PASSWORD, token)).toMatch(/problem=link$/);

    expect(await signIn(emma.email.toUpperCase(), PASSWORD, emma.email)).toBe("/admin?welcome=1");
    expect(await requireAdmin()).toMatchObject({ id: emma.id, role: "ADMIN", name: "Emma Dawson" });
    expect(await requireAdmin({ permission: "admins.manage" })).toBeNull();
    expect((await act(emma.id, { action: "role", role: "SUPPORT" })).status).toBe(403);

    jar = owner;
    expect(place(await act(emma.id, { action: "disable" }))).toMatch(/done=disabled$/);
    jar = theirs;
    expect(await requireAdmin()).toBeNull();
    expect(await signIn(emma.email, PASSWORD, emma.email)).toBe("/admin/login?error=invalid");
    jar = owner;
    await act(emma.id, { action: "enable" });
    jar = theirs;
    expect(await requireAdmin()).toBeNull();
    expect(await signIn(emma.email, PASSWORD, emma.email)).toBe("/admin?welcome=1");
  });

  it("is stopped between the password and the code when disabled", async () => {
    const owner = newBrowser();
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "ADMIN");
    const theirs = newBrowser();
    await accept(emma.email);
    await login(post("/api/admin/login", { email: emma.email, password: PASSWORD }));
    const code = /\b(\d{6})\b/.exec(mail.at(-1)!.textBody)![1]!;
    jar = owner;
    await act(emma.id, { action: "disable" });
    jar = theirs;
    expect(place(await verify(post("/api/auth/admin-2fa/verify", { code })))).toBe(
      "/admin/login?error=invalid",
    );
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
  });

  it("is signed out by a new role, a reset and a deletion, and keeps their name after it", async () => {
    const owner = newBrowser();
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "ADMIN");
    const theirs = newBrowser();
    await accept(emma.email);
    await signIn(emma.email, PASSWORD, emma.email);

    jar = owner;
    expect(place(await act(emma.id, { action: "role", role: "SUPPORT" }))).toMatch(/done=role$/);
    jar = theirs;
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
    await signIn(emma.email, PASSWORD, emma.email);
    expect(await requireAdmin({ permission: "me.manage" })).toMatchObject({ role: "SUPPORT" });

    jar = owner;
    expect(place(await act(emma.id, { action: "link" }))).toMatch(/done=reset$/);
    jar = theirs;
    const next = `${PASSWORD} again`;
    expect(await accept(emma.email, next)).toBe("/admin/login?set=1");
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
    await signIn(emma.email, next, emma.email);

    jar = owner;
    expect(place(await act(emma.id, { action: "delete" }))).toBe("/admin/admins?done=deleted");
    jar = theirs;
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
    expect(await prisma.adminUser.findUnique({ where: { id: emma.id } })).toMatchObject({
      firstName: "Emma",
      email: null,
      formerEmail: emma.email,
      passwordHash: null,
    });
    jar = owner;
    // The address is free again.
    expect(
      place(
        await addPerson(
          post("/api/admin/admins", {
            firstName: "Emma",
            lastName: "Dawson",
            email: emma.email,
            role: "ADMIN",
          }),
        ),
      ),
    ).toMatch(/done=added$/);
  });

  it("changes their own password, keeps this browser and loses the others", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "SUPPORT");
    const phone = newBrowser();
    await accept(emma.email);
    await signIn(emma.email, PASSWORD, emma.email);
    const laptop = newBrowser();
    await signIn(emma.email, PASSWORD, emma.email);

    const next = `${PASSWORD} two`;
    const change = (current: string) =>
      myPassword(post("/api/admin/me/password", { current, next, again: next }));
    expect(place(await change("wrong"))).toBe("/admin/me?problem=current");
    expect(place(await change(PASSWORD))).toBe("/admin/me?done=password");
    expect(await requireAdmin({ permission: "me.manage" })).toMatchObject({ id: emma.id });
    jar = phone;
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
    await signIn(emma.email, next, emma.email);
    expect(place(await mySessions(post("/api/admin/me/sessions")))).toBe("/admin/me?done=sessions");
    expect(await requireAdmin({ permission: "me.manage" })).not.toBeNull();
    jar = laptop;
    expect(await requireAdmin({ permission: "me.manage" })).toBeNull();
  });
});

describe("a Support Admin", () => {
  it("is refused everywhere no permission is named, without being treated as an intruder", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const marcus = await invite("Marcus", "SUPPORT");
    newBrowser();
    await accept(marcus.email);
    await signIn(marcus.email, PASSWORD, marcus.email);

    expect(await requireAdmin()).toBeNull();
    expect(await requireAdmin({ permission: "support.write" })).toMatchObject({ role: "SUPPORT" });
    expect((await readAudit(get("/api/admin/audit"))).status).toBe(403);
    expect((await readAccounts(get("/api/admin/users"))).status).toBe(200);
    const unnamed = await gateAdminApiCall(post("/api/admin/homepage"));
    expect(unnamed.ok ? 200 : unnamed.response.status).toBe(403);
    expect(defend).not.toHaveBeenCalled();
    expect(
      await prisma.adminAuditLog.count({
        where: { action: "admin.permission.denied", actorUsername: marcus.email },
      }),
    ).toBe(2);
    newBrowser();
    const stranger = await gateAdminApiCall(post("/api/admin/homepage"));
    expect(stranger.ok ? 200 : stranger.response.status).toBe(401);
  });
});

describe("adding admins", () => {
  const add = async (fields: Record<string, string>) =>
    place(
      await addPerson(
        post("/api/admin/admins", {
          firstName: "Emma",
          lastName: "Dawson",
          email: "emma@example.com",
          role: "ADMIN",
          ...fields,
        }),
      ),
    );

  it("refuses the Super Admin's address, a taken one, and any other role", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    expect(await add({ email: "Owner@Example.com" })).toBe("/admin/admins?problem=super_email");
    expect(await add({ email: "nonsense" })).toBe("/admin/admins?problem=email");
    expect(await add({ role: "SUPER_ADMIN" })).toBe("/admin/admins?problem=role");
    expect(await add({ firstName: " " })).toBe("/admin/admins?problem=first");
    expect(await add({})).toMatch(/done=added$/);
    expect(await add({ email: "EMMA@example.com" })).toBe("/admin/admins?problem=taken");
  });

  it("never lets four in, even all at once", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const answers = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => add({ email: `person${n}@example.com` })),
    );
    expect(answers.filter((answer) => answer.endsWith("done=added"))).toHaveLength(3);
    expect(answers.filter((answer) => answer === "/admin/admins?problem=full")).toHaveLength(2);
    expect(await prisma.adminUser.count({ where: { deletedAt: null } })).toBe(3);
  });

  it("moves an unused invitation to a corrected address", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "ADMIN");
    const old = linkToken();
    const moved = `new-${emma.email}`;
    expect(
      place(
        await act(emma.id, {
          action: "details",
          firstName: "Emma",
          lastName: "Dawson",
          email: moved,
        }),
      ),
    ).toMatch(/done=invited$/);
    expect(mail.at(-1)!.to).toBe(moved);
    expect(await accept(emma.email, PASSWORD, old)).toMatch(/problem=link$/);
    expect(await accept(moved)).toBe("/admin/login?set=1");
  });
});

describe("a forgotten password", () => {
  it("answers the same for every address and mails only a real admin", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "ADMIN");
    newBrowser();
    await accept(emma.email);
    mail.length = 0;
    const ask = async (email: string) =>
      place(await forgot(post("/api/admin/password/forgot", { email })));
    expect(await ask("nobody@example.com")).toBe("/admin/forgot-password?sent=1");
    expect(await ask(OWNER_EMAIL)).toBe("/admin/forgot-password?sent=1");
    expect(mail).toHaveLength(0);
    expect(await ask(emma.email)).toBe("/admin/forgot-password?sent=1");
    await vi.waitFor(() => expect(mail.map((message) => message.to)).toEqual([emma.email]));
    expect(await accept(emma.email, `${PASSWORD} new`)).toBe("/admin/login?set=1");
  });

  it("refuses an expired link", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "ADMIN");
    await prisma.adminAccessToken.updateMany({
      where: { adminId: emma.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await accept(emma.email)).toMatch(/problem=link$/);
  });
});

describe("guessing", () => {
  it("holds one connection after ten tries, and warns the Super Admin about many", async () => {
    mail.length = 0;
    for (let i = 0; i < 12; i += 1) {
      connection = 100 + i;
      await login(post("/api/admin/login", { email: "owner", password: `guess ${i}` }));
    }
    await vi.waitFor(() =>
      expect(
        mail.filter((message) => /Repeated sign-in attempts/.test(message.subject)),
      ).toHaveLength(1),
    );
    // Nobody is locked out by it: the right password from a new connection still works.
    connection = 150;
    expect(await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL)).toBe("/admin?welcome=1");

    connection = 151;
    newBrowser();
    for (let i = 0; i < 10; i += 1) {
      await login(post("/api/admin/login", { email: "x@example.com", password: "guess" }));
    }
    expect(await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL)).toBe("/admin/login?error=invalid");
  });
});

describe("support tickets", () => {
  const holder = async (id: string) =>
    (await prisma.supportTicket.findUniqueOrThrow({ where: { id } })).assigneeName;

  it("can be given to everybody who can sign in, and to nobody else", async () => {
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const names = async () => (await activeSupportAdmins(prisma)).map((admin) => admin.name);
    const emma = await invite("Emma", "SUPPORT");
    expect(await names()).toEqual(["Super Admin"]);
    await accept(emma.email);
    expect(await names()).toEqual(["Super Admin", "Emma Dawson"]);
    expect(place(await act(emma.id, { action: "disable" }))).toMatch(/done=disabled$/);
    expect(await names()).toEqual(["Super Admin"]);
  });

  it("are handed on when the admin who has them is disabled or deleted", async () => {
    await cleanDesk();
    await signIn("owner", OWNER_PASSWORD, OWNER_EMAIL);
    const emma = await invite("Emma", "SUPPORT");
    await accept(emma.email);
    await setAvailability(superAdmin, false);
    const row = await ticket();
    await routeTicket(row.id);
    expect(await holder(row.id)).toBe("Emma Dawson");
    // Nobody else is available: back to the Queue.
    await act(emma.id, { action: "disable" });
    expect(await holder(row.id)).toBeNull();
    await act(emma.id, { action: "enable" });
    await assignTicket(superAdmin, row.id, emma.id);
    expect(await holder(row.id)).toBe("Emma Dawson");
    await setAvailability(superAdmin, true);
    expect(place(await act(emma.id, { action: "delete" }))).toBe("/admin/admins?done=deleted");
    expect(await holder(row.id)).toBe("Super Admin");
  });
});
