// Integration: email the Averentium Console's mail room hands to Via Fidei becomes a ticket or
// an answer on one (docs/support-inbound.md), against a real Postgres. Nothing is emailed.

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db/client";
import { handleInboundEmail, type InboundEmail } from "@/lib/support/inbound";
import { retryReply, sendReply } from "@/lib/support/outgoing";
import { signedHeaders } from "@/lib/support/signatures";
import { moveToSpam } from "@/lib/support/spam";
import { loadTicket } from "@/lib/support/thread";
import { changeStatus } from "@/lib/support/tickets";
import { cleanDesk, email, newMember, receive, superAdmin, ticket } from "./support-helpers";

type Sent = Record<string, unknown> & { to: string; subject: string };
const sent: Sent[] = [];
vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email")>()),
  readAdminEmail: () => "owner@example.com",
  sendTransactionalEmail: vi.fn(async (input: Sent) => {
    sent.push(input);
    return { ok: true, delivery: "sent", id: `re_${sent.length}` };
  }),
}));

const key = Buffer.alloc(32, 5);
async function post(id: string, message: InboundEmail) {
  const body = JSON.stringify({ v: 1, email: message });
  const response = await handleInboundEmail(
    new Request("https://etviafidei.com/api/support/inbound", {
      method: "POST",
      headers: { "content-type": "application/json", ...signedHeaders(key, body, { id }) },
      body,
    }),
    { keys: [key] },
  );
  return [response.status, await response.json()] as const;
}

/** A ticket with a reply of ours on it: the Message-ID an answer names. */
async function answeredTicket() {
  const row = await ticket();
  const reply = await sendReply(superAdmin, row.id, "Here it is.");
  if (!reply.ok) throw new Error(reply.error);
  const item = await prisma.supportItem.findUniqueOrThrow({ where: { id: reply.itemId } });
  return { id: row.id, messageId: item.messageId! };
}

beforeEach(async () => {
  await cleanDesk();
  sent.length = 0;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: "int-desk-" } } });
  await cleanDesk();
});

describe("a new email", () => {
  it("becomes a ticket, and only the administrator hears of it", async () => {
    expect(
      await receive({
        attachments: [{ name: "../photo\n.jpg", type: "image/jpeg", size: 2048 }],
      }),
    ).toBe("filed");
    const view = await loadTicket(superAdmin, "V1");
    expect(view).toMatchObject({
      label: "#V1",
      subject: "Via Fidei: my saved prayers",
      source: "email",
      status: "active",
      customer: { name: "Emma Dawson", contact: "emma@example.com", memberId: null },
    });
    expect(view!.items[0]).toMatchObject({ kind: "message", text: "They are gone." });
    expect(view!.items[0]!.receivedFiles).toEqual([
      { name: "../photo .jpg", type: "image/jpeg", size: 2048 },
    ]);
    expect(sent.map((mail) => mail.to)).toEqual(["owner@example.com"]);
    expect(JSON.stringify(sent)).toContain("https://etviafidei.com/admin/support/V1");
    // The notice carries no word of the message.
    expect(JSON.stringify(sent)).not.toContain("They are gone");
  });

  it("is written in the member's language when the address is one's, and never called theirs", async () => {
    const member = await newMember({ language: "pl" });
    await receive({ from: member.email });
    expect(await prisma.supportTicket.findFirstOrThrow()).toMatchObject({
      locale: "pl",
      memberId: null,
    });
    const view = await loadTicket(superAdmin, "V1");
    expect(view!.customer.addressMatch).toMatchObject({ memberId: member.id });
  });

  it("is dropped when a machine, or Via Fidei itself, sent it", async () => {
    expect(await receive({ headers: { "Auto-Submitted": "auto-replied" } })).toBe("automatic");
    expect(await receive({ from: "Via Fidei Support <support@etviafidei.com>" })).toBe("own");
    expect(await receive({ from: "nobody" })).toBe("no_sender");
    expect(await prisma.supportTicket.count()).toBe(0);
  });

  it("one sender files at most twenty an hour", async () => {
    for (let n = 0; n < 20; n += 1) expect(await receive()).toBe("filed");
    expect(await receive()).toBe("rate_sender");
    expect(await receive({ from: "marcus@example.com" })).toBe("filed");
  });
});

describe("an answer", () => {
  it("joins its ticket, opens it again, and keeps the thread for the next reply", async () => {
    const { id, messageId } = await answeredTicket();
    expect(messageId).toMatch(/^<viafidei\.[A-Za-z0-9_-]{24}@etviafidei\.com>$/);
    expect((await loadTicket(superAdmin, "V1"))!.status).toBe("closed");
    expect(
      await receive({
        messageId: "<a1@mail.example.com>",
        headers: { "In-Reply-To": messageId },
        text: "Thank you!\n\nOn Friday, Via Fidei Support wrote:\n> Here it is.",
      }),
    ).toBe("answer_added");
    const view = await loadTicket(superAdmin, "V1");
    expect(view!.status).toBe("active");
    // The message, then the status it changed, then who has it now.
    expect(view!.items.map((item) => item.event?.kind ?? item.kind)).toEqual([
      "message",
      "reply",
      "status",
      "message",
      "status",
      "assigned",
    ]);
    expect(view!.items[3]!.text).toBe("Thank you!");
    sent.length = 0;
    await sendReply(superAdmin, id, "You are welcome.");
    expect(sent[0]).toMatchObject({
      to: "emma@example.com",
      headers: {
        "In-Reply-To": "<a1@mail.example.com>",
        References: `${messageId} <a1@mail.example.com>`,
      },
    });
  });

  it("joins by an email of the old console too, and an escalated ticket stays escalated", async () => {
    const { id } = await ticket();
    await prisma.supportItem.create({
      data: {
        ticketId: id,
        kind: "event",
        eventKind: "confirmation",
        authorName: "Via Fidei",
        messageId: "<console.abc@averentium.com>",
        sentMessageId: "<0100@email.amazonses.com>",
      },
    });
    await changeStatus(superAdmin, id, "escalated");
    for (const parent of ["<console.abc@averentium.com>", "<0100@email.amazonses.com>"])
      expect(await receive({ headers: { references: parent } })).toBe("answer_added");
    expect(await prisma.supportTicket.findFirstOrThrow()).toMatchObject({ status: "escalated" });
  });

  it("that names no email of ours joins by the number in its subject, from the ticket's address only", async () => {
    await ticket();
    const subject = "Re: A question [#V1]";
    expect(await receive({ subject })).toBe("answer_added");
    expect(await receive({ subject, from: "somebody@example.com" })).toBe("filed");
    expect(await receive({ subject: "Re: A question [#V9]" })).toBe("filed");
    expect(await prisma.supportTicket.count()).toBe(3);
  });

  it("to a ticket that is gone becomes a new one", async () => {
    const { id, messageId } = await answeredTicket();
    await prisma.supportTicket.delete({ where: { id } });
    expect(await receive({ headers: { "in-reply-to": messageId } })).toBe("filed");
  });

  it("from a blocked sender is dropped; from another address it joins a ticket in Spam quietly", async () => {
    const { id, messageId } = await answeredTicket();
    await moveToSpam(superAdmin, id);
    const headers = { "in-reply-to": messageId };
    expect(await receive({ from: "Emma <EMMA@example.com>", headers })).toBe("dropped_blocked");
    expect(await receive({ from: "friend@example.com", headers })).toBe("answer_added");
    expect(await prisma.supportTicket.findFirstOrThrow()).toMatchObject({
      status: "closed",
      spamNumber: 1,
    });
  });
});

describe("the door", () => {
  it("files a delivery once, whatever it is called the second time", async () => {
    const message = email();
    expect(await post("msg_1", message)).toEqual([200, { ok: true, outcome: "filed" }]);
    const [status, repeat] = await post("msg_1", message);
    expect([status, repeat.ok]).toEqual([200, true]);
    // The same email under another delivery id, and the same Message-ID under another email id.
    await post("msg_2", message);
    await post("msg_3", { ...message, id: "another" });
    expect(await prisma.supportTicket.count()).toBe(1);
    expect(await prisma.supportItem.count({ where: { kind: "message" } })).toBe(1);
  });

  it("two copies at one moment file one ticket", async () => {
    const message = email();
    const answers = await Promise.all([1, 2, 3].map((n) => post(`msg_${n}`, message)));
    expect(await prisma.supportTicket.count()).toBe(1);
    expect(answers.some(([status]) => status === 200)).toBe(true);
  });

  it("asks for the email again while the desk is not open, and keeps nothing", async () => {
    await prisma.supportDesk.deleteMany();
    const message = email();
    expect((await post("msg_1", message))[0]).toBe(503);
    expect(await prisma.supportClaim.count()).toBe(0);
    await prisma.supportDesk.create({ data: { id: "desk" } });
    expect((await post("msg_1", message))[0]).toBe(200);
    expect(await prisma.supportTicket.count()).toBe(1);
  });
});

describe("sending a reply again", () => {
  it("is refused for one that went", async () => {
    const { id } = await answeredTicket();
    const item = await prisma.supportItem.findFirstOrThrow({ where: { kind: "reply" } });
    expect((await retryReply(superAdmin, id, item.id)).ok).toBe(false);
  });
});
