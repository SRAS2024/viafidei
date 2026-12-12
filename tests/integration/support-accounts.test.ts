// Integration: Via Fidei support meets accounts, against a real Postgres and a stand-in
// for Averentium's desk on 127.0.0.1 (docs/support.md). A signed-in app user's request
// files as that member; a bad or missing bearer files as a visitor; deleting the
// account (the apps' DELETE /api/v1/me and the website's deleteAccount) withdraws the
// member's waiting requests and erases their conversations at the desk, and an erase
// the desk cannot take yet waits in the outbox and goes on the next drain.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts). Nothing leaves this machine.

import { createHmac, randomBytes } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { createAppSession } from "@/lib/auth/app-session";
import { deleteAccount } from "@/lib/auth/account";
import { hashPassword } from "@/lib/auth/password";
import { drainSupportOutbox } from "@/lib/support/outbox";
import { POST as appSupportPost } from "@/app/api/v1/support/route";
import { DELETE as meDelete } from "@/app/api/v1/me/route";

const PREFIX = `int-support-${randomBytes(3).toString("hex")}`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;
const KEY = randomBytes(32);
const SECRET = `whsec_${KEY.toString("base64")}`;

type Delivery = { path: string; id: string; body: Record<string, unknown>; signed: boolean };
const deliveries: Delivery[] = [];
let deskDown = false;
let server: http.Server;
/** Every member this file made: their outbox rows outlive the accounts by design. */
const madeUserIds: string[] = [];

function verify(id: string, timestamp: string, raw: string, signature: string): boolean {
  const expected = `v1,${createHmac("sha256", KEY).update(`${id}.${timestamp}.${raw}`).digest("base64")}`;
  return signature.split(" ").includes(expected);
}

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
  madeUserIds.push(user.id);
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

async function cleanup() {
  await prisma.supportOutbox.deleteMany({
    where: { OR: [{ userId: { in: madeUserIds } }, { userId: null }] },
  });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.rateLimitBucket.deleteMany({ where: { bucketKey: { startsWith: "support" } } });
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const id = String(req.headers["webhook-id"] ?? "");
      const signed = verify(
        id,
        String(req.headers["webhook-timestamp"] ?? ""),
        raw,
        String(req.headers["webhook-signature"] ?? ""),
      );
      if (deskDown) {
        res.writeHead(503, { "content-type": "application/json" }).end('{"error":"down"}');
        return;
      }
      deliveries.push({ path: req.url ?? "", id, body: JSON.parse(raw), signed });
      if (req.url?.endsWith("/erase")) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, deleted: 1 }));
      } else {
        res.writeHead(201, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, number: `VF-${deliveries.length}` }));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.VIAFIDEI_SUPPORT_SECRET = SECRET;
  process.env.HELP_SUPPORT_URL = `http://127.0.0.1:${port}/api/support/viafidei`;
  await cleanup();
});

afterAll(async () => {
  await cleanup();
  delete process.env.VIAFIDEI_SUPPORT_SECRET;
  delete process.env.HELP_SUPPORT_URL;
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  deliveries.length = 0;
  deskDown = false;
});

describe("support and accounts (real DB, local desk)", () => {
  it("files a signed-in app user's request as that member, from their account", async () => {
    const { user, access } = await member("app");
    const res = await appSupportPost(
      appCall("/api/v1/support", { method: "POST", body: request("Member"), token: access }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ ok: true, outcome: "filed", number: "VF-1" });
    expect(deliveries).toHaveLength(1);
    const [ticket] = deliveries;
    expect(ticket!.signed).toBe(true);
    expect(ticket!.body).toMatchObject({
      v: 1,
      channel: "ios",
      member: { id: user.id },
      // A member's name and address come from the account, never from the form.
      name: "Emma Dawson",
      email: user.email,
    });
    expect(await prisma.supportOutbox.count({ where: { userId: user.id } })).toBe(0);
  });

  it("takes the same request, sent again after a lost answer, as one", async () => {
    const { user, access } = await member("again");
    const clientId = `c${randomBytes(16).toString("hex")}`;
    const send = (body: Record<string, unknown>) =>
      appSupportPost(appCall("/api/v1/support", { method: "POST", body, token: access }));
    const rows = () => prisma.supportOutbox.findMany({ where: { userId: user.id } });

    // The desk is down: kept here, once, however often and however close together it comes.
    deskDown = true;
    const first = await send({ ...request("Again"), clientId });
    expect(first.status).toBe(202);
    const [kept] = await rows();
    const more = await Promise.all([1, 2, 3].map(() => send({ ...request("Again"), clientId })));
    expect(more.map((res) => res.status)).toEqual([202, 202, 202]);
    expect((await rows()).map((row) => row.id)).toEqual([kept!.id]);

    // The desk is back: it goes once, under its id. Sent again after that, it goes under the
    // same id, which is how the desk knows it and answers with the number it gave.
    deskDown = false;
    await prisma.supportOutbox.updateMany({
      where: { userId: user.id },
      data: { nextAttemptAt: new Date(Date.now() - 1000), lockedUntil: null },
    });
    await drainSupportOutbox();
    expect((await send({ ...request("Again"), clientId })).status).toBe(201);
    const mine = () =>
      deliveries.filter((d) => (d.body.member as { id?: string } | null)?.id === user.id);
    expect(mine().map((d) => d.id)).toEqual([kept!.id, kept!.id]);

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
    expect(deliveries).toHaveLength(2);
    for (const ticket of deliveries) {
      expect(ticket.body).toMatchObject({ member: null, name: "Typed Name" });
    }
  });

  it("DELETE /api/v1/me withdraws waiting requests and erases the member at the desk", async () => {
    const { user, access } = await member("delete-app");
    deskDown = true;
    const waiting = await appSupportPost(
      appCall("/api/v1/support", { method: "POST", body: request("Waiting"), token: access }),
    );
    expect(waiting.status).toBe(202);
    expect(await prisma.supportOutbox.count({ where: { userId: user.id, kind: "ticket" } })).toBe(
      1,
    );

    deskDown = false;
    const res = await meDelete(
      appCall("/api/v1/me", {
        method: "DELETE",
        body: { currentPassword: PASSWORD },
        token: access,
      }),
    );
    expect(res.status).toBe(204);
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
    // The waiting request never reaches the desk; the erase does, for this member.
    expect(deliveries.map((d) => d.path)).toEqual(["/api/support/viafidei/erase"]);
    expect(deliveries[0]!.body).toEqual({ v: 1, member: { id: user.id } });
    expect(deliveries[0]!.signed).toBe(true);
    // What stays is only the second erase, queued with the deletion and due ten minutes
    // later, for a request that was already on its way to the desk.
    const left = await prisma.supportOutbox.findMany({ where: { userId: user.id } });
    expect(left.map((r) => r.kind)).toEqual(["erase"]);
    expect(left[0]!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 5 * 60_000);
  });

  it("the website's deleteAccount erases too, and an erase the desk refuses waits and is retried", async () => {
    const { user } = await member("delete-web");
    deskDown = true;
    const outcome = await deleteAccount({ userId: user.id, currentPassword: PASSWORD });
    expect(outcome).toEqual({ ok: true, support: "queued" });
    const queued = await prisma.supportOutbox.findMany({
      where: { userId: user.id },
      orderBy: { nextAttemptAt: "asc" },
    });
    // Queued in the deletion's own transaction: the erase, and its follow-up ten minutes on.
    expect(queued.map((r) => r.kind)).toEqual(["erase", "erase"]);
    // The erase must outlive the account it erases (no foreign key).
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);

    deskDown = false;
    await prisma.supportOutbox.updateMany({
      where: { userId: user.id },
      data: { nextAttemptAt: new Date(Date.now() - 1000), lockedUntil: null },
    });
    await drainSupportOutbox();
    // Other files' rows may be due in this shared test database too; this member's
    // erase goes once, signed, with the id it was queued under.
    const mine = deliveries.filter(
      (d) => (d.body.member as { id?: string } | null)?.id === user.id,
    );
    // Both rows were made in one transaction (the same createdAt), so in either order.
    expect(mine.map((d) => [d.path, d.signed])).toEqual([
      ["/api/support/viafidei/erase", true],
      ["/api/support/viafidei/erase", true],
    ]);
    expect(mine.map((d) => d.id).sort()).toEqual(queued.map((r) => r.id).sort());
    expect(await prisma.supportOutbox.count({ where: { userId: user.id } })).toBe(0);
  });
});
