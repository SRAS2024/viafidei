// Integration: Via Fidei support meets accounts, against a real Postgres (docs/support.md). A
// signed-in app user's request files as that member; a bad or missing bearer files as a
// visitor; deleting the account (the apps' DELETE /api/v1/me and the website's deleteAccount)
// takes the member's tickets and waiting requests with it.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts). Nothing leaves this machine.

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { createAppSession } from "@/lib/auth/app-session";
import { deleteAccount } from "@/lib/auth/account";
import { hashPassword } from "@/lib/auth/password";
import { drainSupportOutbox } from "@/lib/support/outbox";
import { POST as appSupportPost } from "@/app/api/v1/support/route";
import { DELETE as meDelete } from "@/app/api/v1/me/route";
import { cleanDesk } from "./support-helpers";

const PREFIX = `int-support-${randomBytes(3).toString("hex")}`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;

/** A fresh client address per call, so the per-connection limits never meet. */
const address = () => `198.18.${randomBytes(1)[0]! % 250}.${(randomBytes(1)[0]! % 250) + 1}`;

function appCall(path: string, init: { method: string; body: unknown; token?: string }) {
  const headers: Record<string, string> = {
    "x-forwarded-for": address(),
    "content-type": "application/json",
    "user-agent": "ViaFidei/1.0 (iOS) integration",
  };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: init.method,
    headers,
    body: JSON.stringify(init.body),
  });
}

async function member(label: string) {
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}-${label}@integration.test`,
      passwordHash: await hashPassword(PASSWORD),
      firstName: "Emma",
      lastName: "Dawson",
      language: "en",
    },
  });
  const { tokens } = await createAppSession(user.id, { name: "Emma's iPhone", platform: "ios" });
  return { user, access: tokens.accessToken };
}

const request = (subject: string) => ({
  name: "Typed Name",
  email: `${PREFIX}-typed@integration.test`,
  subject,
  message: "Could you help me find the Divine Mercy novena?",
  channel: "ios",
});

const removeMembers = () => prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
const closeDesk = () => prisma.supportDesk.deleteMany();
const openDesk = () => prisma.supportDesk.create({ data: { id: "desk" } });

beforeAll(async () => {
  await removeMembers();
});
beforeEach(cleanDesk);
afterAll(async () => {
  await removeMembers();
  await cleanDesk();
});

describe("support and accounts (real DB)", () => {
  it("files a signed-in app user's request as that member, from their account", async () => {
    const { user, access } = await member("app");
    const res = await appSupportPost(
      appCall("/api/v1/support", { method: "POST", body: request("Member"), token: access }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ ok: true, outcome: "filed", label: "V1" });
    expect(await prisma.supportTicket.findMany()).toMatchObject([
      {
        channel: "ios",
        memberId: user.id,
        // A member's name and address come from the account, never from the form.
        requesterName: "Emma Dawson",
        requesterEmail: user.email,
      },
    ]);
    expect(await prisma.supportOutbox.count()).toBe(0);
  });

  it("takes the same request, sent again after a lost answer, as one", async () => {
    const { user, access } = await member("again");
    const clientId = `c${randomBytes(16).toString("hex")}`;
    const send = (body: Record<string, unknown>) =>
      appSupportPost(appCall("/api/v1/support", { method: "POST", body, token: access }));

    // The desk is not open: kept here, once, however often and however close together it comes.
    await closeDesk();
    expect((await send({ ...request("Again"), clientId })).status).toBe(202);
    const more = await Promise.all([1, 2, 3].map(() => send({ ...request("Again"), clientId })));
    expect(more.map((res) => res.status)).toEqual([202, 202, 202]);
    expect(await prisma.supportOutbox.count({ where: { userId: user.id } })).toBe(1);

    // It is: filed once. Sent again after that, it is known, and has the number it was given.
    await openDesk();
    await prisma.supportOutbox.updateMany({
      data: { nextAttemptAt: new Date(Date.now() - 1000), lockedUntil: null },
    });
    await drainSupportOutbox();
    const known = await send({ ...request("Again"), clientId });
    expect(known.status).toBe(201);
    expect(await known.json()).toMatchObject({ outcome: "filed", label: "V1" });
    expect(await prisma.supportTicket.count()).toBe(1);

    // Five tries of one request took one of the hour's five places, so four more fit.
    for (let n = 0; n < 4; n += 1) {
      expect((await send({ ...request(`Another ${n}`) })).status).toBe(201);
    }
    expect((await send({ ...request("One too many") })).status).toBe(429);
    // The request that was counted is still let through, and changed words are a new one.
    expect((await send({ ...request("Again"), clientId })).status).toBe(201);
    expect((await send({ ...request("Again, with more words"), clientId })).status).toBe(429);
  });

  it("files a bad or missing bearer as a visitor, never refusing it", async () => {
    for (const token of [undefined, `vfa_${randomBytes(32).toString("base64url")}`]) {
      const res = await appSupportPost(
        appCall("/api/v1/support", { method: "POST", body: request("Visitor"), token }),
      );
      expect(res.status).toBe(201);
    }
    const filed = await prisma.supportTicket.findMany();
    expect(filed).toHaveLength(2);
    for (const ticket of filed) {
      expect(ticket).toMatchObject({ memberId: null, requesterName: "Typed Name" });
    }
  });

  it("DELETE /api/v1/me takes the member's tickets and waiting requests with the account", async () => {
    const { user, access } = await member("delete-app");
    const send = (subject: string) =>
      appSupportPost(
        appCall("/api/v1/support", { method: "POST", body: request(subject), token: access }),
      );
    expect((await send("Filed")).status).toBe(201);
    await closeDesk();
    expect((await send("Waiting")).status).toBe(202);
    const res = await meDelete(
      appCall("/api/v1/me", {
        method: "DELETE",
        body: { currentPassword: PASSWORD },
        token: access,
      }),
    );
    expect(res.status).toBe(204);
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
    expect(await prisma.supportTicket.count()).toBe(0);
    expect(await prisma.supportItem.count()).toBe(0);
    expect(await prisma.supportOutbox.count()).toBe(0);
  });

  it("the website's deleteAccount takes them too", async () => {
    const { user, access } = await member("delete-web");
    await appSupportPost(
      appCall("/api/v1/support", { method: "POST", body: request("Filed"), token: access }),
    );
    expect(await deleteAccount({ userId: user.id, currentPassword: PASSWORD })).toEqual({
      ok: true,
    });
    expect(await prisma.supportTicket.count()).toBe(0);
  });
});
