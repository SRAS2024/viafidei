// Integration: a console page left open past its session. Pressing its button, or its draft
// saving itself, asks the person to sign in again; it never bans the browser they work in,
// which would shut the sign-in page to them too, with nothing in the console to undo it.
//
// Runs under VITEST_INTEGRATION=1 (see tests/setup.integration.ts).

import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

vi.hoisted(() => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", "-c timezone=UTC");
  process.env.DATABASE_URL = url.toString();
});

let jar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers() }));
const { mail } = vi.hoisted(() => ({
  mail: [] as Array<{ to: string; subject: string; textBody: string }>,
}));
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  isEmailConfigured: () => true,
  sendTransactionalEmail: async (message: (typeof mail)[number]) => {
    mail.push(message);
    return { ok: true, delivery: "sent" };
  },
}));

import { POST as login } from "@/app/api/admin/login/route";
import { POST as logout } from "@/app/api/admin/logout/route";
import { POST as mySessions } from "@/app/api/admin/me/sessions/route";
import { POST as verify } from "@/app/api/auth/admin-2fa/verify/route";
import { prisma } from "@/lib/db/client";
import { isDeviceBanned } from "@/lib/security/security-event-store";
import { DEVICE_CREDENTIAL_COOKIE } from "@/middleware";
import { clearAdmins, nextConnection, OWNER, place, post, stubOwner } from "./console-helpers";

const from = (device: string) => ({ cookie: `${DEVICE_CREDENTIAL_COOKIE}=${device}` });
const press = (device: string) => mySessions(post("/api/admin/me/sessions", {}, from(device)));
/** The defender answers after the response is gone. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 400));

async function signIn(device: string): Promise<string> {
  jar = createCookieJar();
  mail.length = 0;
  await login(
    post("/api/admin/login", { email: OWNER.email, password: OWNER.password }, from(device)),
  );
  const sent = mail.find((message) => message.subject === "Admin sign-in code")!;
  const code = /\b(\d{6})\b/.exec(sent.textBody)![1]!;
  return place(await verify(post("/api/auth/admin-2fa/verify", { code }, from(device))));
}

beforeEach(async () => {
  stubOwner();
  nextConnection();
  jar = createCookieJar();
  await clearAdmins();
  await prisma.bannedDevice.deleteMany();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await clearAdmins();
  await prisma.bannedDevice.deleteMany();
});

it.each([
  [
    "left idle",
    async () => {
      await prisma.$executeRaw`UPDATE "AdminSession" SET "idleExpiresAt" = '2020-01-01'`;
    },
  ],
  [
    "signed out of in another tab",
    async (device: string) => {
      await logout(post("/api/admin/logout", {}, from(device)));
      jar = createCookieJar();
    },
  ],
])("a page %s sends its admin to sign in, and they can", async (_how, end) => {
  const device = randomUUID();
  expect(await signIn(device)).toBe("/admin?welcome=1");
  await end(device);

  expect(place(await press(device))).toBe("/admin/login");
  await settled();
  expect(await isDeviceBanned(device)).toBe(false);

  expect(await signIn(device)).toBe("/admin?welcome=1");
  expect(place(await press(device))).toMatch(/^\/admin\/me\?done=/);
});

it("a browser no admin ever signed in from is still banned for it", async () => {
  const device = randomUUID();
  expect(place(await press(device))).toBe("/admin/login");
  await settled();
  expect(await isDeviceBanned(device)).toBe(true);
});
