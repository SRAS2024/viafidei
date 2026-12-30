import { randomBytes } from "node:crypto";

import { prisma } from "@/lib/db/client";
import type { SupportActor } from "@/lib/support/actor";
import { fileTicket, type NewTicketInput } from "@/lib/support/tickets";
import { fileEmail, type InboundEmail } from "@/lib/support/inbound";

/** What the support suites share: a clean desk, a ticket, an email, and the two people at work. */

export const superAdmin: SupportActor = {
  id: "super",
  name: "Super Admin",
  handle: "owner@example.com",
  superAdmin: true,
};
export const marcus: SupportActor = {
  id: "adm_marcus",
  name: "Marcus Bryan",
  handle: "marcus@example.com",
  superAdmin: false,
};

/** Everything support keeps, gone; both counts at the start; the desk open. */
export async function cleanDesk(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "SupportTicket", "SupportItem", "SupportItemRevision", "SupportDraft", "SupportAttachment", "SupportFreedNumber", "SupportBlockedContact", "SupportClaim", "SupportAvailability", "SupportOutbox", "SupportDesk" CASCADE`,
  );
  await prisma.$executeRawUnsafe('ALTER SEQUENCE "SupportTicket_number_seq" RESTART');
  await prisma.$executeRawUnsafe('ALTER SEQUENCE "SupportTicket_spamNumber_seq" RESTART');
  await prisma.rateLimitBucket.deleteMany({ where: { bucketKey: { startsWith: "support" } } });
  await prisma.supportDesk.create({ data: { id: "desk" } });
}

export const newMember = (over: Record<string, unknown> = {}) =>
  prisma.user.create({
    data: {
      email: `int-desk-${randomBytes(6).toString("hex")}@integration.test`,
      passwordHash: "x",
      firstName: "Emma",
      lastName: "Dawson",
      language: "es",
      ...over,
    },
  });

export const ticket = (over: Partial<NewTicketInput> = {}) =>
  prisma.$transaction((tx) =>
    fileTicket(tx, {
      channel: "site",
      subject: "A question",
      requesterName: "Emma Dawson",
      requesterEmail: "emma@example.com",
      body: "Where is the Rosary?",
      locale: "en",
      memberId: null,
      now: new Date(),
      ...over,
    }),
  );

export function email(over: Partial<InboundEmail> = {}): InboundEmail {
  const id = randomBytes(8).toString("hex");
  return {
    id,
    from: "Emma Dawson <emma@example.com>",
    to: ["support@averentium.com"],
    cc: [],
    subject: "Via Fidei: my saved prayers",
    text: "They are gone.",
    html: "",
    headers: {},
    messageId: `<${id}@mail.example.com>`,
    attachments: [],
    ...over,
  } as InboundEmail;
}

export const receive = (over: Partial<InboundEmail> = {}) => fileEmail(email(over), new Date());
