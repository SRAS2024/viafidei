// Integration: Via Fidei's tickets are copied out of the Averentium Console's database
// (src/lib/support/import-console.ts), against a real Postgres. The console's tables are made
// in a schema of their own of the test database, as its migrations make them.

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db/client";
import { applyImport, askConsole, previewImport, readConsole } from "@/lib/support/import-console";
import { signingKeyFrom, verifyDelivery } from "@/lib/support/signatures";
import { fileRequest } from "@/lib/support/intake";
import { isDeskOpen } from "@/lib/support/desk";
import { listSpam, listTickets } from "@/lib/support/lists";
import { loadTicket } from "@/lib/support/thread";
import { cleanDesk, newMember, receive, superAdmin, ticket } from "./support-helpers";

vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email")>()),
  sendTransactionalEmail: vi.fn(async () => ({ ok: true, delivery: "sent", id: "re_1" })),
}));

const SCHEMA = "console_import";
const url = new URL(process.env.TEST_DATABASE_URL!);
url.searchParams.set("schema", SCHEMA);
url.searchParams.set("options", "-c timezone=UTC");
const source = new PrismaClient({ datasourceUrl: url.toString() });
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 12));
let memberId = "";

const TABLES = [
  `CREATE TABLE "support_tickets" ("id" TEXT PRIMARY KEY, "number" SERIAL, "product" VARCHAR(32) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'active', "channel" VARCHAR(16) NOT NULL, "subject" VARCHAR(200) NOT NULL,
    "requester_name" VARCHAR(120) NOT NULL, "requester_email" VARCHAR(254) NOT NULL, "locale" VARCHAR(8) NOT NULL DEFAULT 'en',
    "external_account_id" VARCHAR(64), "created_at" TIMESTAMP(3) NOT NULL, "updated_at" TIMESTAMP(3) NOT NULL,
    "last_customer_at" TIMESTAMP(3) NOT NULL, "last_reply_at" TIMESTAMP(3), "closed_at" TIMESTAMP(3),
    "spam_at" TIMESTAMP(3), "spam_number" INTEGER)`,
  `ALTER TABLE "support_tickets" ALTER COLUMN "number" DROP NOT NULL`,
  `CREATE TABLE "support_items" ("id" TEXT PRIMARY KEY, "ticket_id" TEXT NOT NULL, "kind" VARCHAR(16) NOT NULL,
    "event_kind" VARCHAR(32), "author_name" VARCHAR(120) NOT NULL, "body" TEXT NOT NULL, "message_id" VARCHAR(300),
    "references" TEXT, "sent_message_id" VARCHAR(300), "to_address" VARCHAR(254), "delivery" VARCHAR(16),
    "delivery_at" TIMESTAMP(3), "resend_id" VARCHAR(64), "created_at" TIMESTAMP(3) NOT NULL)`,
  `CREATE TABLE "freed_ticket_numbers" ("product" VARCHAR(32), "number" INTEGER, "freed_at" TIMESTAMP(3) NOT NULL DEFAULT now())`,
  `CREATE TABLE "blocked_contacts" ("ticket_id" TEXT, "kind" VARCHAR(16), "product" VARCHAR(32), "value" VARCHAR(254),
    "blocked_at" TIMESTAMP(3) NOT NULL DEFAULT now(), "blocked_by" VARCHAR(254) NOT NULL)`,
  `CREATE TABLE "webhook_claims" ("id" TEXT PRIMARY KEY, "type" TEXT NOT NULL, "received_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "claimed_at" TIMESTAMP(3), "processed_at" TIMESTAMP(3), "outcome" TEXT)`,
];

type T = { id: string; number: number | null; product?: string; status?: string } & Partial<{
  member: string;
  email: string;
  spam: number;
  at: Date;
}>;
async function consoleTicket(t: T) {
  const at = t.at ?? day(1);
  await source.$executeRaw`
    INSERT INTO "support_tickets" ("id", "number", "product", "status", "channel", "subject", "requester_name",
      "requester_email", "locale", "external_account_id", "created_at", "updated_at", "last_customer_at", "spam_at", "spam_number")
    VALUES (${t.id}, ${t.number}, ${t.product ?? "viafidei"}, ${t.status ?? "active"}, 'site', 'A question', 'Emma Dawson',
      ${t.email ?? "emma@example.com"}, 'es', ${t.member ?? null}, ${at}, ${at}, ${at},
      ${t.spam === undefined ? null : at}, ${t.spam ?? null})`;
  await consoleItem(t.id, `${t.id}-m`, "message", null, "Where is the Rosary?", at);
}
async function consoleItem(
  ticketId: string,
  id: string,
  kind: string,
  eventKind: string | null,
  body: string,
  at: Date,
  messageId: string | null = null,
) {
  await source.$executeRaw`
    INSERT INTO "support_items" ("id", "ticket_id", "kind", "event_kind", "author_name", "body", "message_id",
      "delivery", "created_at")
    VALUES (${id}, ${ticketId}, ${kind}, ${eventKind}, 'Super Admin', ${body}, ${messageId},
      ${messageId === null ? null : "delivered"}, ${at})`;
}

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  await prisma.$executeRawUnsafe(`CREATE SCHEMA "${SCHEMA}"`);
  for (const sql of TABLES) await source.$executeRawUnsafe(sql);
});

afterAll(async () => {
  await source.$disconnect();
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  await prisma.user.deleteMany({ where: { email: { startsWith: "int-desk-" } } });
  await cleanDesk();
});

beforeEach(async () => {
  await cleanDesk();
  await prisma.supportDesk.deleteMany();
  await source.$executeRawUnsafe(
    'TRUNCATE "support_tickets", "support_items", "freed_ticket_numbers", "blocked_contacts", "webhook_claims"',
  );
  memberId = (await newMember()).id;
  await consoleTicket({ id: "t3", number: 3, status: "closed", member: memberId });
  await consoleItem(
    "t3",
    "t3-c",
    "event",
    "confirmation",
    "sent the confirmation",
    new Date(day(1).getTime() + 1_000),
    "<console.abc@averentium.com>",
  );
  await consoleItem(
    "t3",
    "t3-r",
    "reply",
    null,
    "**Here**",
    day(2),
    "<console.def@averentium.com>",
  );
  await consoleItem("t3", "t3-s", "event", "status", "closed the request", day(2));
  await consoleTicket({ id: "t5", number: 5, at: day(3) });
  await consoleTicket({ id: "gone", number: 6, member: "deleted-member", at: day(4) });
  await consoleTicket({ id: "spam", number: null, spam: 2, email: "junk@example.com", at: day(4) });
  await consoleTicket({ id: "market", number: 1, product: "market-manager" });
  await source.$executeRaw`INSERT INTO "blocked_contacts" ("ticket_id", "kind", "product", "value", "blocked_by")
    VALUES ('spam', 'email', 'viafidei', 'junk@example.com', 'owner@example.com')`;
  await source.$executeRaw`INSERT INTO "freed_ticket_numbers" ("product", "number")
    VALUES ('viafidei', 4), ('market-manager', 2)`;
  await source.$executeRaw`INSERT INTO "webhook_claims" ("id", "type", "processed_at", "outcome")
    VALUES ('viafidei:req-1', 'ticket', now(), 'filed:3'), ('viafidei:req-2', 'ticket', NULL, NULL),
      ('resend:x', 'email.received', now(), 'filed')`;
  await source.$executeRaw`SELECT setval('support_tickets_number_seq', 7)`;
});

const everything = async () => ({
  tickets: await prisma.supportTicket.findMany({ orderBy: { id: "asc" } }),
  items: await prisma.supportItem.findMany({ orderBy: { id: "asc" } }),
  blocks: await prisma.supportBlockedContact.findMany(),
  freed: await prisma.supportFreedNumber.findMany(),
  claims: await prisma.supportClaim.findMany({ orderBy: { id: "asc" } }),
  open: await isDeskOpen(),
});

describe("asking the console's own server for them", () => {
  const SECRET = `whsec_${Buffer.alloc(32, 7).toString("base64")}`;
  const ADDRESS = "https://console.test/api/handover/v1";
  const answering =
    (status: number, body: unknown, seen: Request[] = []): typeof fetch =>
    async (input, init) => {
      seen.push(new Request(input as string, init));
      return new Response(JSON.stringify(body), { status });
    };

  it("gives exactly what its database gives, for one signed request that names Via Fidei", async () => {
    const direct = await readConsole(source);
    const seen: Request[] = [];
    const asked = await askConsole(ADDRESS, SECRET, {
      fetch: answering(200, { ok: true, v: 1, ...direct }, seen),
    });
    expect(asked).toEqual(direct);
    expect(asked.tickets.length).toBeGreaterThan(2);
    expect(seen).toHaveLength(1);
    const body = new Uint8Array(await seen[0]!.clone().arrayBuffer());
    expect(seen[0]!.method).toBe("POST");
    expect(Buffer.from(body).toString()).toBe('{"v":1,"op":"handover","product":"viafidei"}');
    expect(verifyDelivery([signingKeyFrom(SECRET)!], seen[0]!.headers, body).ok).toBe(true);
    // And a copy made from it is the copy made from the database.
    await applyImport(prisma, asked);
    const copied = await everything();
    expect(copied.tickets.map((row) => row.id).sort()).toEqual(["spam", "t3", "t5"]);
    expect(copied.open).toBe(true);
  });

  it("refuses an answer that is not whole, a refusal, plain http and a secret that is not one", async () => {
    const direct = await readConsole(source);
    const code = (promise: Promise<unknown>) =>
      promise.then(
        () => "copied",
        (error: { code?: string }) => error.code,
      );
    const { items: _items, ...half } = direct;
    expect(
      await code(
        askConsole(ADDRESS, SECRET, { fetch: answering(200, { ok: true, v: 1, ...half }) }),
      ),
    ).toBe("answer_not_as_agreed");
    expect(await code(askConsole(ADDRESS, SECRET, { fetch: answering(401, { ok: false }) }))).toBe(
      "status_401",
    );
    expect(await code(askConsole("http://console.test/api/handover/v1", SECRET))).toBe(
      "address_not_https",
    );
    expect(await code(askConsole(ADDRESS, "not a secret"))).toBe("secret_not_usable");
  });
});

describe("copying the console's Via Fidei tickets", () => {
  it("a dry run changes nothing, and says what a copy then does", async () => {
    const before = await everything();
    const dry = await previewImport(prisma, await readConsole(source));
    expect(await everything()).toEqual(before);
    expect(dry).toEqual({
      found: 4,
      copied: 3,
      copiedInSpam: 1,
      alreadyHere: 0,
      accountDeleted: 1,
      renumbered: 0,
      items: 6,
      lateItems: 0,
      blocks: 1,
      freedNumbers: 1,
      requestsRemembered: 1,
      deskOpened: true,
    });
    // Not even a number was used up.
    const { last, called } = (
      await prisma.$queryRaw<Array<{ last: number; called: boolean }>>`
        SELECT "last_value"::int AS "last", "is_called" AS "called" FROM "SupportTicket_number_seq"`
    )[0]!;
    expect([last, called]).toEqual([1, false]);
    expect(await applyImport(prisma, await readConsole(source))).toEqual(dry);
  });

  it("keeps ids, numbers, times and Message-IDs, and opens the desk", async () => {
    await applyImport(prisma, await readConsole(source));
    const closed = await loadTicket(superAdmin, "V3");
    expect(closed).toMatchObject({
      id: "t3",
      label: "#V3",
      statusLabel: "Closed",
      locale: "es",
      createdAt: day(1),
      customer: { memberId },
    });
    expect(closed!.items.map((item) => [item.kind, item.event, item.at])).toEqual([
      ["message", null, day(1)],
      [
        "event",
        { kind: "confirmation", from: null, to: "sent the confirmation" },
        new Date(day(1).getTime() + 1_000),
      ],
      ["reply", null, day(2)],
      ["event", { kind: "said", from: null, to: "closed the request" }, day(2)],
    ]);
    expect(await prisma.supportItem.findUnique({ where: { id: "t3-r" } })).toMatchObject({
      messageId: "<console.def@averentium.com>",
      delivery: "delivered",
    });
    expect((await listTickets("queue", superAdmin)).rows.map((row) => row.label)).toEqual(["#V5"]);
    expect((await listSpam()).rows.map((row) => row.label)).toEqual(["#S2"]);
    expect(await isDeskOpen()).toBe(true);
    // The count goes on: the number Spam set free first, then past the console's last.
    expect((await ticket()).number).toBe(4);
    expect((await ticket()).number).toBe(8);
  });

  it("an answer to an email of the old console joins its ticket; a blocked sender stays blocked", async () => {
    await applyImport(prisma, await readConsole(source));
    const answered = await receive({
      headers: { "in-reply-to": "<console.def@averentium.com>" },
      text: "Thank you!",
    });
    expect(answered).toBe("answer_added");
    expect(await prisma.supportTicket.findUnique({ where: { id: "t3" } })).toMatchObject({
      status: "active",
    });
    expect(await receive({ from: "junk@example.com" })).toBe("dropped_blocked");
    // And a request the console had filed is not filed again.
    expect(
      await fileRequest({
        id: "req-1",
        name: "Emma",
        email: "emma@example.com",
        subject: "s",
        message: "m",
        locale: "en",
        memberId: null,
        channel: "ios",
        sentAt: new Date(),
      }),
    ).toEqual({ outcome: "filed", number: "V3", ticket: null });
  });

  it("run twice, it copies nothing twice and undoes nothing done here since", async () => {
    await applyImport(prisma, await readConsole(source));
    await prisma.supportTicket.update({
      where: { id: "t5" },
      data: { status: "escalated", updatedAt: day(9) },
    });
    await ticket();
    const before = await everything();
    const again = await applyImport(prisma, await readConsole(source));
    expect(again).toMatchObject({
      copied: 0,
      alreadyHere: 3,
      items: 0,
      lateItems: 0,
      blocks: 0,
      freedNumbers: 0,
      requestsRemembered: 0,
      deskOpened: false,
    });
    expect(await everything()).toEqual(before);
  });

  it("run again after the switch, it brings what reached the console in between", async () => {
    await applyImport(prisma, await readConsole(source));
    await consoleItem("t3", "t3-late", "message", null, "One more thing.", day(10));
    await source.$executeRaw`UPDATE "support_tickets"
      SET "status" = 'active', "closed_at" = NULL, "last_customer_at" = ${day(10)}, "updated_at" = ${day(10)}
      WHERE "id" = 't3'`;
    expect(await applyImport(prisma, await readConsole(source))).toMatchObject({
      copied: 0,
      lateItems: 1,
    });
    expect(await prisma.supportTicket.findUnique({ where: { id: "t3" } })).toMatchObject({
      status: "active",
      lastCustomerAt: day(10),
    });
  });

  it("a number that is another ticket's here gets a new one, and says so", async () => {
    await prisma.supportDesk.create({ data: { id: "desk" } });
    await prisma.$executeRaw`SELECT setval('"SupportTicket_number_seq"', 4)`;
    const local = await ticket();
    expect(local.number).toBe(5);
    expect(await applyImport(prisma, await readConsole(source))).toMatchObject({
      renumbered: 1,
      copied: 3,
    });
    const moved = await loadTicket(superAdmin, "V8");
    expect(moved!.label).toBe("#V8");
    expect(moved!.items.at(-1)!.event).toMatchObject({
      kind: "said",
      to: "gave the ticket the number #V8; it was #V5 in the old console",
    });
  });
});
