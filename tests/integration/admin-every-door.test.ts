// Integration: every page and every /api/admin route of the console, found on disk, against
// every kind of person who must not get in: nobody, somebody with only the password, a session
// that expired or was signed out, an admin disabled or deleted since, a changed ADMIN_PASSWORD,
// another site's form, and a role that does not include it. A route added later is held to it
// without being named here; one that names no permission is closed to a Support Admin.
//
// Runs under VITEST_INTEGRATION=1 (see tests/setup.integration.ts).

import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import type { ReactNode } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

// Production's Postgres keeps its clock in UTC; a test database on a desk may not.
vi.hoisted(() => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", "-c timezone=UTC");
  process.env.DATABASE_URL = url.toString();
});

let jar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers() }));
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  isEmailConfigured: () => false,
  sendTransactionalEmail: async () => ({ ok: true, delivery: "skipped" }),
}));
vi.mock("@/lib/admin-worker/request-defender", () => ({
  defendFailedAdminLogin: async () => undefined,
  defendConfirmedBruteForce: async () => undefined,
  defendUnauthorizedMutation: async () => undefined,
}));

import { identityOf, superAdminIdentity } from "@/lib/admin/identity";
import { allows, PAGE_PERMISSIONS, type AdminPermission } from "@/lib/admin/permissions";
import {
  beginAdminSession,
  completeAdminTwoFactor,
  revokeCurrentAdminSession,
} from "@/lib/auth/admin-session";
import { prisma } from "@/lib/db/client";
import { middleware } from "@/middleware";
import { clearAdmins, openPage, ORIGIN } from "./console-helpers";

type Handler = (req: NextRequest, context: { params: Promise<object> }) => Promise<Response>;
type Door = { method: string; route: string; handler: Handler };

const APP = path.join(process.cwd(), "src", "app");
const PARAMS = { id: "none", userId: "none", number: "V1", itemId: "none", token: "none" };

/** The way in and out: open to somebody not signed in, and nothing else may be. */
const SIGNED_OUT = ["/login", "/logout", "/password/forgot", "/password/set"];
/** What each route asks for, read off by hand. A route that is not here asks for no permission by name. */
const NEEDS: Array<[RegExp, AdminPermission]> = [
  [/^\w+ \/accounts\/\[userId\]\/delete$/, "accounts.delete"],
  [/^\w+ \/accounts\/\[userId\]\/(hold|notes|sessions)$/, "accounts.suspend"],
  [/^\w+ \/accounts\/\[userId\]\/lift$/, "moderation.lift"],
  [/^\w+ \/accounts\/\[userId\]\/reset-link$/, "accounts.reset_link.send"],
  [/^\w+ \/accounts\/search$/, "search.use"],
  [/^DELETE \/users\/\[id\]$/, "accounts.delete"],
  [/^GET \/users$/, "accounts.read"],
  [/^\w+ \/admins(\/|$)/, "admins.manage"],
  [/^\w+ \/audit$/, "audit.read"],
  [/^POST \/finance\/donations\/\[id\]\/(code|refund)$/, "finance.refund"],
  [/^\w+ \/finance\//, "finance.report"],
  [/^\w+ \/me\//, "me.manage"],
  [/^(GET \/support\/attachments\/\[id\]|POST \/support\/search)$/, "support.read"],
  [/^\w+ \/support\//, "support.write"],
];

function find(dir: string, name: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name === name)
    .map((entry) => path.join(entry.parentPath, entry.name));
}

const doors: Door[] = [];
const pages: Array<{ route: string; open: () => Promise<ReactNode> }> = [];

function request(door: Door, headers: Record<string, string> = {}): NextRequest {
  const sends = door.method !== "GET";
  return new NextRequest(`${ORIGIN}/api/admin${door.route}`, {
    method: door.method,
    headers: {
      host: "localhost:3000",
      ...(sends ? { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded" } : {}),
      ...headers,
    },
    ...(sends ? { body: "" } : {}),
  });
}
const knock = (door: Door, headers?: Record<string, string>) =>
  door.handler(request(door, headers), { params: Promise.resolve(PARAMS) });

/** Refused with 403, or sent to the sign-in page, as a page's own form is. */
const isRefusal = (answer: Response) =>
  answer.status === 403 || (answer.headers.get("location")?.endsWith("/admin/login") ?? false);

async function signIn(role: "SUPER_ADMIN" | "ADMIN" | "SUPPORT", whole = true): Promise<string> {
  jar = createCookieJar();
  const identity =
    role === "SUPER_ADMIN"
      ? superAdminIdentity()
      : identityOf(
          await prisma.adminUser.create({
            data: {
              firstName: "Marcus",
              lastName: "Bryan",
              email: `marcus-${role.toLowerCase()}@example.com`,
              role,
              passwordHash: "a hash no password has",
              acceptedAt: new Date(),
              createdBy: "super",
            },
          }),
        )!;
  await beginAdminSession({
    username: identity.username,
    adminId: identity.id,
    credentialTag: identity.credentialTag,
  });
  if (whole && !(await completeAdminTwoFactor()).ok) throw new Error("not signed in");
  return identity.id;
}

beforeAll(async () => {
  for (const file of find(path.join(APP, "api", "admin"), "route.ts")) {
    const route = path.dirname(file).slice(path.join(APP, "api", "admin").length);
    const handlers = (await import(/* @vite-ignore */ file)) as Record<string, Handler>;
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
      if (handlers[method]) doors.push({ method, route, handler: handlers[method] });
    }
  }
  for (const file of find(path.join(APP, "admin"), "page.tsx")) {
    const route = path.dirname(file).slice(APP.length);
    const { default: Page } = (await import(/* @vite-ignore */ file)) as {
      default: (props: object) => Promise<ReactNode>;
    };
    const props = () => ({ params: Promise.resolve(PARAMS), searchParams: Promise.resolve({}) });
    pages.push({ route, open: async () => Page(props()) });
  }
}, 120_000);
beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("ADMIN_USERNAME", "owner");
  vi.stubEnv("ADMIN_PASSWORD", "a local password of the owner");
  jar = createCookieJar();
  await clearAdmins();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await clearAdmins();
});

const guarded = () => doors.filter((door) => !SIGNED_OUT.includes(door.route));
const guardedPages = () =>
  pages.filter(
    ({ route }) => !/^\/admin\/(login|forgot-password|set-password\/\[token\])$/.test(route),
  );

const STRANGERS: Array<[string, () => Promise<unknown>]> = [
  ["nobody signed in", async () => undefined],
  ["the password alone, before the code", () => signIn("SUPER_ADMIN", false)],
  [
    "a session past its eight hours",
    async () => {
      await signIn("SUPER_ADMIN");
      await prisma.$executeRaw`UPDATE "AdminSession" SET "absoluteExpiresAt" = '2020-01-01'`;
    },
  ],
  [
    "a session left idle",
    async () => {
      await signIn("SUPER_ADMIN");
      await prisma.$executeRaw`UPDATE "AdminSession" SET "idleExpiresAt" = '2020-01-01'`;
    },
  ],
  [
    "a cookie kept from before signing out",
    async () => {
      await signIn("SUPER_ADMIN");
      await revokeCurrentAdminSession("logout");
    },
  ],
  [
    "an admin disabled since",
    async () => {
      const id = await signIn("ADMIN");
      await prisma.adminUser.update({ where: { id }, data: { disabledAt: new Date() } });
    },
  ],
  [
    "an admin deleted since",
    async () => {
      const id = await signIn("ADMIN");
      await prisma.adminUser.update({
        where: { id },
        data: { deletedAt: new Date(), email: null, passwordHash: null },
      });
    },
  ],
  [
    "the Super Admin of an ADMIN_PASSWORD since changed",
    async () => {
      await signIn("SUPER_ADMIN");
      vi.stubEnv("ADMIN_PASSWORD", "another password of the owner");
    },
  ],
];

describe("every door of the console", () => {
  it("was found", () => {
    expect(guarded().length).toBeGreaterThan(50);
    expect(guardedPages().length).toBeGreaterThan(45);
  });

  it.each(STRANGERS)(
    "is shut to %s",
    async (_who, arrive) => {
      await arrive();
      const open: string[] = [];
      for (const door of guarded()) {
        const answer = await knock(door);
        if (answer.status !== 401 && !isRefusal(answer)) {
          open.push(`${door.method} ${door.route} answered ${answer.status}`);
        }
      }
      for (const page of guardedPages()) {
        const { to } = await openPage(page.open);
        if (to !== "/admin/login") open.push(`${page.route} went to ${to ?? "the page itself"}`);
      }
      expect(open).toEqual([]);
    },
    60_000,
  );

  it("is shut to another site's form, and to one that does not say where it is from", async () => {
    await signIn("SUPER_ADMIN");
    const open: string[] = [];
    for (const door of doors.filter(({ method }) => method !== "GET")) {
      // Signing out changes nothing but the visitor's own cookie, which no other site sends.
      if (door.route === "/logout") continue;
      for (const origin of ["https://evil.example", "null", ""]) {
        const from = request(door, { origin });
        if (origin === "") from.headers.delete("origin");
        // The middleware answers for the sign-in form, the route itself for the rest.
        const answer =
          door.route === "/login"
            ? middleware(from)
            : await door.handler(from, { params: Promise.resolve(PARAMS) });
        if (!isRefusal(answer)) {
          open.push(`${door.method} ${door.route} from "${origin}" answered ${answer.status}`);
        }
      }
    }
    expect(open).toEqual([]);
  }, 60_000);

  it.each(["ADMIN", "SUPPORT"] as const)(
    "is shut to the %s role where the role does not include it",
    async (role) => {
      await signIn(role);
      const open: string[] = [];
      let refused = 0;
      for (const door of guarded()) {
        const name = `${door.method} ${door.route}`;
        const need = NEEDS.find(([pattern]) => pattern.test(name))?.[1];
        if (allows(role, need)) continue;
        const answer = await knock(door);
        if (isRefusal(answer)) refused += 1;
        else open.push(`${name} answered ${answer.status}`);
      }
      for (const page of guardedPages()) {
        if (allows(role, PAGE_PERMISSIONS[page.route])) continue;
        const { to } = await openPage(page.open);
        if (to?.startsWith("/admin/forbidden")) refused += 1;
        else open.push(`${page.route} went to ${to ?? "the page itself"}`);
      }
      expect(open).toEqual([]);
      expect(refused).toBeGreaterThan(role === "ADMIN" ? 3 : 45);
    },
    60_000,
  );
});
