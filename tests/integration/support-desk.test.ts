// Integration: Via Fidei's own support desk (docs/support.md) against a real Postgres: a request
// from the site or the apps, its number, who gets it, replies, notes, drafts, files, Spam, what
// is erased and when. Nothing is emailed: the mail is recorded instead.

import { randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminPrincipal } from "@/lib/auth/admin";
import { prisma } from "@/lib/db/client";
import { eraseSupportConversations } from "@/lib/auth/erase-hooks";
import { drainSupportOutbox, submitSupportRequest, supportRequestId } from "@/lib/support/outbox";
import { listSpam, listTickets, queueCount, searchTickets } from "@/lib/support/lists";
import { addNote, deleteNote, editNote } from "@/lib/support/notes";
import { retryReply, sendReply, STALE_SENDING_MS, sendConfirmation } from "@/lib/support/outgoing";
import { sweepSupport, TICKET_YEARS } from "@/lib/support/retention";
import {
  assignTicket,
  latestAssignmentTo,
  routeTicket,
  setAvailability,
} from "@/lib/support/routing";
import { moveToSpam, takeOutOfSpam } from "@/lib/support/spam";
import { loadTicket } from "@/lib/support/thread";
import { changeStatus } from "@/lib/support/tickets";
import { cleanDesk, marcus, newMember, superAdmin, ticket } from "./support-helpers";

type Sent = {
  to: string;
  subject: string;
  textBody: string;
  from?: string;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  attachments?: Array<{ filename: string; content: string }>;
};
const sent: Sent[] = [];
let mailWorks = true;
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email")>()),
  readAdminEmail: () => "owner@example.com",
  sendTransactionalEmail: vi.fn(async (input: Sent) => {
    if (!mailWorks) return { ok: false, reason: "delivery_failed" };
    sent.push(input);
    return { ok: true, delivery: "sent", id: `re_${sent.length}` };
  }),
}));

/** Who is signed in to the console: the Super Admin, unless a test says otherwise. */
const owner: AdminPrincipal = {
  id: superAdmin.id,
  email: superAdmin.handle,
  name: superAdmin.name,
  role: "SUPER_ADMIN",
  username: superAdmin.handle,
  signedInAt: Date.now(),
};
let signedIn: AdminPrincipal = owner;
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: async () => signedIn }));

import { POST as assignRoute } from "@/app/api/admin/support/tickets/[number]/assign/route";
import { POST as attachRoute } from "@/app/api/admin/support/tickets/[number]/attachments/route";
import { POST as draftRoute } from "@/app/api/admin/support/tickets/[number]/draft/route";
import { POST as noteRoute } from "@/app/api/admin/support/tickets/[number]/notes/route";
import { POST as replyRoute } from "@/app/api/admin/support/tickets/[number]/reply/route";
import { POST as spamRoute } from "@/app/api/admin/support/tickets/[number]/spam/route";
import { POST as statusRoute } from "@/app/api/admin/support/tickets/[number]/status/route";
import {
  DELETE as removeFile,
  GET as readFile,
} from "@/app/api/admin/support/attachments/[id]/route";

type Route = (
  req: NextRequest,
  context: { params: Promise<{ number: string }> },
) => Promise<Response>;
async function call(route: Route, number: string, body: Record<string, unknown> | FormData) {
  const form = body instanceof FormData;
  const response = await route(
    new NextRequest(`https://etviafidei.com/api/admin/support/tickets/${number}/x`, {
      method: "POST",
      headers: {
        origin: "https://etviafidei.com",
        accept: "application/json",
        ...(form ? {} : { "content-type": "application/json" }),
      },
      body: form ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ number }) },
  );
  return { status: response.status, body: await response.json() };
}

const request = (over: Record<string, unknown> = {}) => ({
  name: "Emma Dawson",
  email: "emma@example.com",
  subject: "A question",
  message: "Where is the Rosary?",
  locale: "es",
  userId: null,
  channel: "ios" as const,
  ...over,
});
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

beforeEach(async () => {
  await cleanDesk();
  sent.length = 0;
  mailWorks = true;
  signedIn = owner;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: "int-desk-" } } });
  await cleanDesk();
});

describe("a request", () => {
  it("is filed at once, given out, and confirmed in the member's language and name", async () => {
    const member = await newMember();
    const outcome = await submitSupportRequest(request({ userId: member.id }));
    expect(outcome).toEqual({ outcome: "filed", number: "V1" });
    expect(await prisma.supportOutbox.count()).toBe(0);
    expect(await prisma.supportTicket.findFirstOrThrow()).toMatchObject({
      number: 1,
      memberId: member.id,
      channel: "ios",
      locale: "es",
      assigneeId: "super",
    });
    const mail = (to: string) => sent.find((one) => one.to === to)!;
    expect(sent).toHaveLength(2);
    expect(mail("owner@example.com").textBody).toContain("https://etviafidei.com/admin/support/V1");
    const confirmation = mail("emma@example.com");
    expect(confirmation.from).toBe("Via Fidei Support <support@etviafidei.com>");
    expect(confirmation.subject).toContain("V1");
    expect(confirmation.textBody).toContain("Emma Dawson");
    expect(confirmation.textBody).not.toContain("Where is the Rosary");
    expect(confirmation.headers).toMatchObject({
      "Message-ID": expect.stringMatching(/^<viafidei\..+@etviafidei\.com>$/),
      "Auto-Submitted": expect.stringMatching(/^auto-/),
    });
  });

  it("handed in again has the same number, and nobody hears of it twice", async () => {
    const id = supportRequestId({ ...request(), clientId: "c0f1e2d3c4b5a69788796a5b4c3d2e1f0" });
    const first = await submitSupportRequest(request({ id }));
    const mails = sent.length;
    const more = await Promise.all([1, 2, 3].map(() => submitSupportRequest(request({ id }))));
    expect([first, ...more]).toEqual(Array(4).fill({ outcome: "filed", number: "V1" }));
    expect(sent).toHaveLength(mails);
    expect(await prisma.supportTicket.count()).toBe(1);
  });

  it("waits while the desk is closed, and is filed, dated when it was sent, once it opens", async () => {
    await prisma.supportDesk.deleteMany();
    const member = await newMember();
    expect(await submitSupportRequest(request({ userId: member.id }))).toEqual({
      outcome: "queued",
    });
    const then = new Date(Date.now() - 3_600_000);
    await prisma.supportOutbox.updateMany({
      data: { nextAttemptAt: then, lockedUntil: null, createdAt: then },
    });
    expect(await drainSupportOutbox()).toMatchObject({ skipped: "not_open" });
    await prisma.supportDesk.create({ data: { id: "desk" } });
    expect(await drainSupportOutbox()).toMatchObject({ sent: 1, waiting: 0 });
    expect(await prisma.supportTicket.findFirstOrThrow()).toMatchObject({
      memberId: member.id,
      createdAt: then,
      lastCustomerAt: then,
    });
    expect(await prisma.supportOutbox.count()).toBe(0);
  });

  it("from a blocked sender is answered as if all went well, and nothing of it is kept", async () => {
    const { id } = await ticket();
    await moveToSpam(superAdmin, id);
    expect(await submitSupportRequest(request())).toEqual({ outcome: "filed", number: null });
    expect(sent).toEqual([]);
    expect(await prisma.supportTicket.count()).toBe(1);
  });
});

describe("deleting an account", () => {
  const erase = (id: string) =>
    prisma.$transaction(async (tx) => {
      await tx.user.delete({ where: { id } });
      return eraseSupportConversations(tx, id);
    });

  it("takes the member's tickets, their files and the requests still waiting", async () => {
    const member = await newMember();
    const other = await ticket();
    await submitSupportRequest(request({ userId: member.id }));
    await prisma.supportDesk.deleteMany();
    await submitSupportRequest(request({ userId: member.id }));
    expect(await erase(member.id)).toBe(1);
    expect(await prisma.supportOutbox.count()).toBe(0);
    expect((await prisma.supportTicket.findMany()).map((row) => row.id)).toEqual([other.id]);
    expect(await prisma.supportItem.count({ where: { NOT: { ticketId: other.id } } })).toBe(0);
  });

  it("at the moment a request is being filed leaves nothing behind", async () => {
    for (let n = 0; n < 5; n += 1) {
      const member = await newMember();
      await Promise.all([submitSupportRequest(request({ userId: member.id })), erase(member.id)]);
      expect(await prisma.supportTicket.count({ where: { memberId: member.id } })).toBe(0);
      expect(await prisma.supportOutbox.count({ where: { userId: member.id } })).toBe(0);
    }
  });
});

describe("the lists", () => {
  it("hold what the owner asked for", async () => {
    const [a, b, c, d] = [await ticket(), await ticket(), await ticket(), await ticket()];
    await assignTicket(superAdmin, b!.id, "super");
    await changeStatus(superAdmin, c!.id, "escalated");
    await changeStatus(superAdmin, d!.id, "closed");
    const labels = async (list: "queue" | "mine" | "escalated" | "closed") =>
      (await listTickets(list, superAdmin)).rows.map((row) => row.label);
    expect(await labels("queue")).toContain("#V1");
    expect(await labels("mine")).toEqual(["#V2"]);
    expect(await labels("escalated")).toEqual(["#V3"]);
    expect(await labels("closed")).toEqual(["#V4"]);
    expect((await listTickets("history", superAdmin)).total).toBe(4);
    expect(await queueCount()).toBeGreaterThan(0);
    await moveToSpam(superAdmin, a!.id);
    expect((await listSpam()).rows.map((row) => row.label)).toEqual(["#S1"]);
  });

  it("are searched by name, address, subject and number", async () => {
    await ticket({ subject: "Chaplet", requesterEmail: "a@example.com" });
    await ticket({ subject: "Novena", requesterEmail: "b@example.com" });
    const found = async (words: string) =>
      (await searchTickets(words)).rows.map((row) => row.label).sort();
    expect(await found("chaplet")).toEqual(["#V1"]);
    expect(await found("b@example")).toEqual(["#V2"]);
    expect(await found("V2")).toEqual(["#V2"]);
    expect(await found("emma dawson")).toEqual(["#V1", "#V2"]);
    expect(await found("nothing like it")).toEqual([]);
  });
});

describe("giving tickets out", () => {
  it("goes to nobody while the only admin is not available, and to them again after", async () => {
    await setAvailability(superAdmin, false);
    const row = await ticket();
    await routeTicket(row.id);
    expect((await prisma.supportTicket.findFirstOrThrow()).assigneeId).toBeNull();
    await setAvailability(superAdmin, true);
    await routeTicket(row.id);
    expect((await prisma.supportTicket.findFirstOrThrow()).assigneeId).toBe("super");
    expect(await latestAssignmentTo("super")).toMatchObject({ label: "#V1", automatic: true });
  });

  it("refuses somebody who is no admin", async () => {
    const row = await ticket();
    expect(await assignTicket(superAdmin, row.id, "adm_gone")).toMatchObject({
      ok: false,
      error: "not_active_admin",
    });
  });
});

describe("a reply", () => {
  it("goes out once for one press, in the person's language, and closes the ticket", async () => {
    const row = await ticket({ locale: "es" });
    const requestKey = randomUUID();
    const answers = await Promise.all(
      [1, 2].map(() => call(replyRoute, "V1", { body: "**Aquí** está.", requestKey })),
    );
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect(answers[0]!.body).toMatchObject({ ok: true, done: "replied", itemId: requestKey });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "emma@example.com", subject: "Re: A question [#V1]" });
    const view = await loadTicket(superAdmin, row.id);
    expect(view!.status).toBe("closed");
    expect(view!.items.at(-1)!.event).toEqual({ kind: "status", from: "Active", to: "Closed" });
    expect(view!.supportingAdmins.map((admin) => admin.name)).toEqual(["Super Admin"]);
  });

  it("on an escalated ticket leaves it escalated", async () => {
    const row = await ticket();
    await changeStatus(superAdmin, row.id, "escalated");
    expect((await call(replyRoute, "V1", { body: "Soon." })).body.done).toBe("replied_kept");
  });

  it("that could not be emailed is kept, and sent again with the same Message-ID and key", async () => {
    const row = await ticket();
    mailWorks = false;
    const failed = await call(replyRoute, "V1", { body: "Here." });
    expect(failed.body).toMatchObject({ done: "reply_saved_not_sent", status: "active" });
    const item = await prisma.supportItem.findFirstOrThrow({ where: { kind: "reply" } });
    mailWorks = true;
    expect(await retryReply(superAdmin, row.id, item.id)).toMatchObject({
      ok: true,
      delivery: "sent",
      status: "closed",
    });
    expect(sent[0]!.headers!["Message-ID"]).toBe(item.messageId);
    expect(sent[0]!.idempotencyKey).toContain(item.id);
  });

  it("whose sending died can be sent again only after a while", async () => {
    const row = await ticket();
    const reply = await sendReply(superAdmin, row.id, "Here.");
    if (!reply.ok) throw new Error(reply.error);
    const at = (ms: number) =>
      prisma.supportItem.update({
        where: { id: reply.itemId },
        data: { delivery: "sending", deliveryAt: new Date(Date.now() - ms) },
      });
    await at(0);
    expect(await retryReply(superAdmin, row.id, reply.itemId)).toMatchObject({
      error: "not_failed",
    });
    expect(sent).toHaveLength(1);
    await at(STALE_SENDING_MS + 1_000);
    expect(await retryReply(superAdmin, row.id, reply.itemId)).toMatchObject({ delivery: "sent" });
    expect(sent).toHaveLength(2);
  });

  it("with nothing in it, or to a ticket in Spam, is refused", async () => {
    const row = await ticket();
    expect(await call(replyRoute, "V1", { body: " \n " })).toMatchObject({
      body: { code: "empty" },
    });
    await moveToSpam(superAdmin, row.id);
    expect((await call(replyRoute, "S1", { body: "Hello" })).body.code).toBe("in_spam");
    expect((await call(replyRoute, "V1", { body: "Hello" })).status).toBe(404);
    expect(sent).toEqual([]);
  });
});

describe("notes", () => {
  it("are changed and deleted by their author or the Super Admin, with what they said kept", async () => {
    const row = await ticket();
    const added = await addNote(marcus, row.id, "First words");
    if (!added.ok) throw new Error(added.error);
    const other = { ...marcus, id: "adm_other", name: "Pat" };
    expect(await editNote(other, row.id, added.itemId, "Mine now")).toMatchObject({
      error: "not_yours",
    });
    expect((await editNote(marcus, row.id, added.itemId, "Second words")).ok).toBe(true);
    expect(await prisma.supportItemRevision.findMany()).toMatchObject([{ body: "First words" }]);
    // Changed meanwhile: the second editor hears of it rather than undoing it.
    expect(
      (await editNote(superAdmin, row.id, added.itemId, "Third", { was: "First words" })).ok,
    ).toBe(false);
    expect((await deleteNote(superAdmin, row.id, added.itemId)).ok).toBe(true);
    const view = await loadTicket(superAdmin, "V1");
    expect(view!.items.map((item) => item.kind)).toEqual(["message"]);
    expect(await prisma.supportItem.findUnique({ where: { id: added.itemId } })).toMatchObject({
      body: "Second words",
      deletedByName: "Super Admin",
    });
    expect(sent).toEqual([]);
  });

  it("never change the ticket's status", async () => {
    await ticket();
    expect((await call(noteRoute, "V1", { body: "For us" })).body.done).toBe("noted");
    expect((await prisma.supportTicket.findFirstOrThrow()).status).toBe("active");
  });
});

describe("drafts and files", () => {
  const upload = (name: string, bytes: Buffer, kind = "reply") => {
    const form = new FormData();
    form.set("kind", kind);
    form.append("file", new File([new Uint8Array(bytes)], name));
    return call(attachRoute, "V1", form);
  };
  const file = (route: typeof readFile, id: string, method = "GET") =>
    route(
      new NextRequest(`https://etviafidei.com/api/admin/support/attachments/${id}`, {
        method,
        headers: { origin: "https://etviafidei.com", accept: "application/json" },
      }),
      { params: Promise.resolve({ id }) },
    );

  it("a draft is its admin's own, and becomes the reply with its files", async () => {
    await ticket();
    const saved = await call(draftRoute, "V1", { kind: "reply", action: "save", body: "Soon" });
    expect(saved.body.draft).toMatchObject({ body: "Soon", attachments: [] });
    const added = await upload("photo.png", PNG);
    const [attachment] = added.body.attachments;
    expect(attachment).toMatchObject({ filename: "photo.png", contentType: "image/png" });

    signedIn = {
      id: marcus.id,
      email: marcus.handle,
      name: marcus.name,
      role: "SUPPORT",
      username: marcus.handle,
      signedInAt: Date.now(),
    };
    expect((await file(readFile, attachment.id)).status).toBe(404);
    expect((await file(removeFile, attachment.id, "DELETE")).status).toBe(404);
    signedIn = owner;

    await call(replyRoute, "V1", { body: "Here it is." });
    expect(sent[0]!.attachments).toEqual([
      { filename: "photo.png", contentType: "image/png", content: expect.any(String) },
    ]);
    expect(await prisma.supportDraft.count()).toBe(0);
    const served = await file(readFile, attachment.id);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("content-security-policy")).toContain("sandbox");
    expect((await file(removeFile, attachment.id, "DELETE")).status).toBe(404);
  });

  it("a file is refused for what it is, and a sixth for being one too many", async () => {
    await ticket();
    expect((await upload("page.png", Buffer.from("<script>"))).body.code).toBe("type");
    for (let n = 0; n < 5; n += 1) expect((await upload(`${n}.png`, PNG)).status).toBe(200);
    expect((await upload("6.png", PNG)).body.code).toBe("too_many_files");
    expect(await prisma.supportAttachment.count()).toBe(5);
    await call(draftRoute, "V1", { kind: "reply", action: "discard" });
    expect(await prisma.supportAttachment.count()).toBe(0);
  });
});

describe("Spam", () => {
  it("frees the number for the next ticket, and gives the old one back changed", async () => {
    const [a, , c] = [await ticket(), await ticket(), await ticket()];
    const moved = await call(spamRoute, "V3", { action: "spam" });
    expect(moved.body).toMatchObject({ label: "#S1", href: "/admin/support/S1", changed: true });
    expect(moved.body.message).toBe("Moved to Spam as #S1. emma@example.com is blocked.");
    await moveToSpam(superAdmin, a!.id);
    expect((await ticket({ requesterEmail: "x@example.com" })).number).toBe(1);
    expect((await ticket({ requesterEmail: "x@example.com" })).number).toBe(3);
    expect((await ticket({ requesterEmail: "x@example.com" })).number).toBe(4);
    // Still blocked by the other one.
    const back = await takeOutOfSpam(superAdmin, c!.id);
    expect(back).toMatchObject({ label: "#V5", stillBlocked: true });
    expect(await takeOutOfSpam(superAdmin, a!.id)).toMatchObject({ stillBlocked: false });
    expect(await prisma.supportBlockedContact.count()).toBe(0);
  });

  it("a number freed and wanted by many in one moment goes to one of them", async () => {
    const three = await Promise.all([ticket(), ticket(), ticket()]);
    await moveToSpam(superAdmin, three[0]!.id);
    await Promise.all([
      ticket(),
      moveToSpam(superAdmin, three[1]!.id),
      ticket(),
      ticket(),
      takeOutOfSpam(superAdmin, three[0]!.id),
    ]);
    const rows = await prisma.supportTicket.findMany({ where: { spamAt: null } });
    const numbers = rows.map((row) => row.number);
    expect(numbers).toHaveLength(5);
    expect(new Set(numbers).size).toBe(5);
    const free = (await prisma.supportFreedNumber.findMany()).map((row) => row.number);
    expect(free.filter((number) => numbers.includes(number))).toEqual([]);
  });

  it("pressed twice at once is one move", async () => {
    const row = await ticket();
    const both = await Promise.all([1, 2].map(() => call(spamRoute, row.id, { action: "spam" })));
    expect(both.map((answer) => answer.body.label)).toEqual(["#S1", "#S1"]);
    expect(both.map((answer) => answer.body.changed).sort()).toEqual([false, true]);
  });
});

describe("the console's routes", () => {
  it("say what was done, and write it down without a word anybody wrote", async () => {
    await ticket();
    const since = new Date();
    expect((await call(statusRoute, "V1", { status: "escalated" })).body.message).toBe(
      "Status changed to Escalated.",
    );
    expect((await call(assignRoute, "V1", { assignee: "super" })).body.message).toBe(
      "Assigned to you.",
    );
    expect((await call(noteRoute, "V1", { body: "A private thought" })).status).toBe(200);
    const audit = await prisma.adminAuditLog.findMany({
      where: { createdAt: { gte: since }, entityType: "SupportTicket" },
    });
    expect(audit.map((row) => row.action).sort()).toEqual([
      "support.assign",
      "support.note.add",
      "support.status",
    ]);
    expect(JSON.stringify(audit)).not.toMatch(/private thought|emma|Rosary/i);
    await prisma.adminAuditLog.deleteMany({ where: { entityType: "SupportTicket" } });
  });

  it("answer 404 for a ticket that is not there, 400 for what they cannot read", async () => {
    await ticket();
    expect((await call(statusRoute, "V9", { status: "closed" })).status).toBe(404);
    expect((await call(statusRoute, "V1", { status: "gone" })).status).toBe(400);
    expect((await call(replyRoute, "V1", { body: "x", requestKey: "nope" })).status).toBe(400);
  });
});

describe("what is kept", () => {
  it("goes three years after its last word, and one in Spam three years after the move", async () => {
    const now = new Date();
    const past = new Date(now);
    past.setUTCFullYear(past.getUTCFullYear() - TICKET_YEARS);
    past.setUTCDate(past.getUTCDate() - 1);
    const [old, spam, kept] = [await ticket(), await ticket(), await ticket()];
    await prisma.supportTicket.update({
      where: { id: old!.id },
      data: { updatedAt: past, lastCustomerAt: past },
    });
    await moveToSpam(superAdmin, spam!.id);
    // Somebody wrote into it later: the three years still run from the move.
    await prisma.supportTicket.update({ where: { id: spam!.id }, data: { spamAt: past } });
    expect(await sweepSupport(now)).toMatchObject({ supportTickets: 2 });
    expect((await prisma.supportTicket.findMany()).map((row) => row.id)).toEqual([kept!.id]);
    expect(await prisma.supportBlockedContact.count()).toBe(0);
  });
});

describe("the store badges on Support's emails", () => {
  it("close a reply and a confirmation, but never to somebody who has used an app", async () => {
    const never = await newMember();
    const uses = await newMember({ firstAppSignInAt: new Date() });
    const cases = [
      { memberId: never.id, requesterEmail: never.email, badges: true },
      { memberId: uses.id, requesterEmail: uses.email, badges: false },
      // By email or signed out: the account with that address decides, if there is one.
      { memberId: null, requesterEmail: uses.email, badges: false },
      { memberId: null, requesterEmail: "visitor@example.com", badges: true },
    ];
    for (const { badges, ...who } of cases) {
      const row = await ticket(who);
      sent.length = 0;
      await sendReply(superAdmin, row.id, "Here it is.");
      await sendConfirmation(row, null);
      expect(sent).toHaveLength(2);
      for (const { textBody } of sent) {
        expect(textBody.includes("/download/ios"), who.requesterEmail).toBe(badges);
      }
    }
  });
});
