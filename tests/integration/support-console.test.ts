// Integration: the Support desk as an admin reaches it, over its own routes and through the
// console's real sign-in, against a real Postgres. Who is let in, what each button does, what a
// second press does, and that a Support Admin can work the desk and nothing else. Nothing is
// emailed: the mail is recorded instead.

import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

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

type Sent = { to: string; subject: string; textBody: string; attachments?: unknown[] };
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
vi.mock("@/lib/admin-worker/request-defender", () => ({
  defendFailedAdminLogin: async () => undefined,
  defendConfirmedBruteForce: async () => undefined,
  defendUnauthorizedMutation: async () => undefined,
}));

import * as attachment from "@/app/api/admin/support/attachments/[id]/route";
import * as availability from "@/app/api/admin/support/availability/route";
import * as search from "@/app/api/admin/support/search/route";
import * as assign from "@/app/api/admin/support/tickets/[number]/assign/route";
import * as attachments from "@/app/api/admin/support/tickets/[number]/attachments/route";
import * as draft from "@/app/api/admin/support/tickets/[number]/draft/route";
import * as note from "@/app/api/admin/support/tickets/[number]/notes/[itemId]/route";
import * as notes from "@/app/api/admin/support/tickets/[number]/notes/route";
import * as retry from "@/app/api/admin/support/tickets/[number]/replies/[itemId]/retry/route";
import * as reply from "@/app/api/admin/support/tickets/[number]/reply/route";
import * as spam from "@/app/api/admin/support/tickets/[number]/spam/route";
import * as status from "@/app/api/admin/support/tickets/[number]/status/route";
import { identityOf, superAdminIdentity } from "@/lib/admin/identity";
import { can, isAdminPermission, type AdminRole } from "@/lib/admin/permissions";
import { beginAdminSession, completeAdminTwoFactor } from "@/lib/auth/admin-session";
import { prisma } from "@/lib/db/client";
import { availabilityOf } from "@/lib/support/routing";
import { STATUS_LABEL, TICKET_STATUSES } from "@/lib/support/status";
import { cleanDesk, ticket } from "./support-helpers";

const ORIGIN = "https://etviafidei.com";

type Handler = (req: NextRequest, context: never) => Promise<Response>;
type Fields = Record<string, unknown>;
type Call = {
  body?: Fields | FormData | string;
  params?: Record<string, string>;
  method?: string;
  origin?: string;
  accept?: string;
  form?: boolean;
};

async function call(handler: Handler, options: Call = {}): Promise<Response> {
  const { body = {}, params = {}, method = "POST", origin = ORIGIN, form = false } = options;
  const json = !form && !(body instanceof FormData);
  const sends = method !== "GET" && method !== "DELETE";
  return handler(
    new NextRequest(`${ORIGIN}/api/admin/support/x`, {
      method,
      headers: {
        origin,
        accept: options.accept ?? "application/json",
        ...(json ? { "content-type": "application/json" } : {}),
        ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}),
      },
      body: !sends
        ? undefined
        : body instanceof FormData || typeof body === "string"
          ? body
          : form
            ? new URLSearchParams(body as Record<string, string>).toString()
            : JSON.stringify(body),
    }),
    { params: Promise.resolve(params) } as never,
  );
}

/** One request about a ticket, by id as the console sends it, and its answer read. */
async function on(handler: Handler, number: string, body: Fields | FormData, itemId = "") {
  const response = await call(handler, { body, params: { number, itemId } });
  return { status: response.status, body: await response.json() };
}

/** Signed in through both stages, as the sign-in and code routes do it. */
async function signInAs(role: AdminRole, first = "Marcus", last = "Bryan") {
  jar = createCookieJar();
  const identity =
    role === "SUPER_ADMIN"
      ? superAdminIdentity()
      : identityOf(
          await prisma.adminUser.create({
            data: {
              firstName: first,
              lastName: last,
              email: `${first.toLowerCase()}-${randomBytes(4).toString("hex")}@example.com`,
              role,
              passwordHash: `local-${randomBytes(8).toString("hex")}`,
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
  const opened = await completeAdminTwoFactor();
  if (!opened.ok) throw new Error(opened.reason);
  return identity;
}

const upload = (files: Array<[string, Buffer]>, kind = "reply") => {
  const form = new FormData();
  form.set("kind", kind);
  for (const [name, bytes] of files) form.append("file", new File([new Uint8Array(bytes)], name));
  return form;
};
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const TEXT = (megabytes: number) => Buffer.alloc(Math.round(megabytes * 1024 * 1024), "a");

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("ADMIN_USERNAME", "owner");
  await cleanDesk();
  await prisma.adminUser.deleteMany();
  await prisma.$executeRaw`DELETE FROM "AdminSession"`;
  await prisma.adminAuditLog.deleteMany();
  sent.length = 0;
  mailWorks = true;
  jar = createCookieJar();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await cleanDesk();
  await prisma.adminUser.deleteMany();
});

const DESK_ROUTES: Array<[string, Handler, string]> = [
  ["the search", search.POST, "POST"],
  ["Availability", availability.POST, "POST"],
  ["a status", status.POST, "POST"],
  ["an assignment", assign.POST, "POST"],
  ["a reply", reply.POST, "POST"],
  ["sending a reply again", retry.POST, "POST"],
  ["a note", notes.POST, "POST"],
  ["a note's form", note.POST, "POST"],
  ["editing a note", note.PATCH, "PATCH"],
  ["deleting a note", note.DELETE, "DELETE"],
  ["a draft", draft.POST, "POST"],
  ["attaching a file", attachments.POST, "POST"],
  ["taking a file off", attachment.DELETE, "DELETE"],
  ["Spam", spam.POST, "POST"],
];

describe("the desk's door", () => {
  it.each(DESK_ROUTES)(
    "%s is refused to nobody signed in, and to another site",
    async (...args) => {
      const [, handler, method] = args;
      const row = await ticket();
      const params = { number: row.id, itemId: "none", id: "none" };
      expect((await call(handler, { method, params })).status).toBe(401);
      await signInAs("SUPPORT");
      const foreign = await call(handler, { method, params, origin: "https://example.com" });
      expect(foreign.status).toBe(403);
      // Theirs to use: whatever is wrong with an empty request, it is not who asked.
      expect([401, 403]).not.toContain((await call(handler, { method, params })).status);
    },
  );

  it("shows a file to nobody signed out", async () => {
    expect((await call(attachment.GET, { method: "GET", params: { id: "x" } })).status).toBe(401);
  });

  it("is shut the moment an admin is disabled", async () => {
    const marcus = await signInAs("SUPPORT");
    const row = await ticket();
    expect((await on(status.POST, row.id, { status: "escalated" })).status).toBe(200);
    await prisma.adminUser.update({ where: { id: marcus.id }, data: { disabledAt: new Date() } });
    expect((await on(status.POST, row.id, { status: "closed" })).status).toBe(401);
  });
});

describe("a Support Admin", () => {
  it("can work the whole desk", async () => {
    const marcus = await signInAs("SUPPORT");
    const row = await ticket();
    const did = async (answer: Promise<{ status: number; body: Record<string, unknown> }>) => {
      const { status: code, body } = await answer;
      expect(code, JSON.stringify(body)).toBe(200);
      return body;
    };

    expect((await did(on(assign.POST, row.id, { assignee: marcus.id })))["message"]).toMatch(
      /^(Assigned to you\.|Nothing changed\.)$/,
    );
    const { itemId } = await did(on(notes.POST, row.id, { body: "Look at the search." }));
    await did(on(note.POST, row.id, { action: "edit", body: "Look at it." }, itemId as string));
    await did(on(note.POST, row.id, { action: "delete" }, itemId as string));
    await did(on(draft.POST, row.id, { kind: "reply", action: "save", body: "Soon" }));
    const added = await did(on(attachments.POST, row.id, upload([["photo.png", PNG]])));
    const [file] = added["attachments"] as Array<{ id: string }>;
    const seen = await call(attachment.GET, { method: "GET", params: { id: file!.id } });
    expect(seen.headers.get("content-type")).toBe("image/png");
    const removed = await call(attachment.DELETE, { method: "DELETE", params: { id: file!.id } });
    expect((await removed.json()).message).toBe("File removed.");

    mailWorks = false;
    const kept = await did(on(reply.POST, row.id, { body: "It is under Litanies." }));
    expect(kept["done"]).toBe("reply_saved_not_sent");
    mailWorks = true;
    const again = await did(on(retry.POST, row.id, {}, kept["itemId"] as string));
    expect(again).toMatchObject({ done: "replied", status: "closed", statusChanged: true });
    expect(sent.map((message) => message.to)).toEqual(["emma@example.com"]);

    await did(on(spam.POST, row.id, { action: "spam" }));
    await did(on(spam.POST, row.id, { action: "unspam" }));
    const found = await call(search.POST, { body: { q: "emma" } });
    expect((await found.json()).message).toBe("1 ticket found.");
    const off = await call(availability.POST, { body: { available: false } });
    expect((await off.json()).available).toBe(false);
    expect(await availabilityOf(marcus.id)).toBe(false);

    const audit = await prisma.adminAuditLog.findMany({
      where: { action: { contains: "support" } },
    });
    expect(new Set(audit.map((entry) => entry.actorUsername))).toEqual(new Set([marcus.username]));
    expect(JSON.stringify(audit)).not.toMatch(/Litanies|Look at|emma@/i);
  });

  it("cannot change another admin's note, which the Super Admin can", async () => {
    await signInAs("SUPPORT", "Grace", "Okafor");
    const row = await ticket();
    const { body } = await on(notes.POST, row.id, { body: "Hers." });
    await signInAs("SUPPORT");
    const refused = await on(note.POST, row.id, { action: "delete" }, body.itemId);
    expect(refused).toMatchObject({ status: 403, body: { code: "not_yours" } });
    await signInAs("SUPER_ADMIN");
    const allowed = await on(note.POST, row.id, { action: "delete" }, body.itemId);
    expect(allowed.body.message).toBe("Note deleted.");
  });

  // Read from the source, so that a route added later is held to it too.
  it("can do nothing else in the console: every route their role does not name refuses them", async () => {
    await signInAs("SUPPORT");
    const root = path.join(process.cwd(), "src", "app", "api", "admin");
    const files: string[] = [];
    (function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name === "route.ts") files.push(full);
      }
    })(root);

    const open: string[] = [];
    let refused = 0;
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      // One without the console's gate is for signing in (tests/security/admin-gate-coverage).
      if (!source.includes('"@/lib/security/admin-gate"')) continue;
      const theirs = [...source.matchAll(/"([a-z_.]+)"/g)].some(
        ([, name]) => isAdminPermission(name) && can("SUPPORT", name),
      );
      if (theirs) continue;
      const route = (await import(/* @vite-ignore */ file)) as Record<string, Handler>;
      for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        const handler = route[method];
        if (handler === undefined) continue;
        const answer = await call(handler, { method, params: { id: "none" } });
        // A page's own form sends whoever it refuses to the sign-in instead of answering 403.
        const sentAway = /\/admin\/(login|forbidden)$/.test(answer.headers.get("location") ?? "");
        if (answer.status === 403 || sentAway) refused += 1;
        else open.push(`${method} ${path.relative(root, file)} answered ${answer.status}`);
      }
    }
    expect(open).toEqual([]);
    expect(refused).toBeGreaterThan(20);
  });
});

describe("the status of a ticket", () => {
  it("goes from every one to every other, with its words, its date and its line", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    const now = async () => prisma.supportTicket.findUniqueOrThrow({ where: { id: row.id } });
    for (const from of TICKET_STATUSES) {
      for (const to of TICKET_STATUSES) {
        await on(status.POST, row.id, { status: from });
        const lines = await prisma.supportItem.count({ where: { eventKind: "status" } });
        const answer = await on(status.POST, row.id, { status: to });
        expect(answer.status).toBe(200);
        expect(answer.body.message).toBe(
          from === to ? "Nothing changed." : `Status changed to ${STATUS_LABEL[to]}.`,
        );
        const after = await now();
        expect(after.status).toBe(to);
        expect(after.closedAt !== null, `${from} to ${to}`).toBe(to === "closed");
        const newest = await prisma.supportItem.findMany({
          where: { ticketId: row.id, eventKind: "status" },
          orderBy: { createdAt: "asc" },
        });
        expect(newest).toHaveLength(lines + (from === to ? 0 : 1));
        if (from !== to) {
          expect(newest.at(-1)).toMatchObject({
            eventFrom: STATUS_LABEL[from],
            eventTo: STATUS_LABEL[to],
            authorName: "Marcus Bryan",
          });
        }
      }
    }
  });

  it("is refused for a word that is none, and in Spam", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    expect((await on(status.POST, row.id, { status: "spam" })).body.code).toBe("invalid");
    await on(spam.POST, row.id, { action: "spam" });
    expect(await on(status.POST, row.id, { status: "closed" })).toMatchObject({
      status: 409,
      body: { code: "in_spam", error: "This ticket is in Spam. Take it out of Spam first." },
    });
  });

  it("closes with the reply that answers it, and never opens a closed one again", async () => {
    await signInAs("SUPPORT");
    for (const [before, after, done] of [
      ["active", "closed", "replied"],
      ["escalated", "escalated", "replied_kept"],
      ["closed", "closed", "replied"],
    ] as const) {
      const row = await ticket();
      await on(status.POST, row.id, { status: before });
      const { body } = await on(reply.POST, row.id, { body: "Here." });
      expect(body, before).toMatchObject({ done, status: after, statusChanged: before !== after });
    }
  });
});

describe("Send, pressed more than once", () => {
  it("emails one reply for one press, whether the presses come together or later", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    const press = { body: "It is under **Litanies**.", requestKey: randomUUID() };
    const together = await Promise.all([1, 2, 3].map(() => on(reply.POST, row.id, press)));
    const later = await on(reply.POST, row.id, press);
    for (const answer of [...together, later]) {
      expect(answer).toMatchObject({ status: 200, body: { itemId: press.requestKey } });
    }
    expect(later.body).toMatchObject({ done: "replied", status: "closed" });
    expect(sent).toHaveLength(1);
    expect(await prisma.supportItem.count({ where: { kind: "reply" } })).toBe(1);
  });

  it("never says a reply went that had other words in it", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    const requestKey = randomUUID();
    await on(reply.POST, row.id, { body: "It is under Litanies.", requestKey });
    const other = await on(reply.POST, row.id, { body: "It is under Prayers.", requestKey });
    expect(other).toMatchObject({ status: 409, body: { code: "sent_before" } });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.textBody).toContain("Litanies");
  });

  it("sends a second reply for a second press, and adds one note for one", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    for (const requestKey of [randomUUID(), randomUUID()]) {
      await on(reply.POST, row.id, { body: "Here.", requestKey });
    }
    expect(sent).toHaveLength(2);
    const press = { body: "Once.", requestKey: randomUUID() };
    await Promise.all([1, 2].map(() => on(notes.POST, row.id, press)));
    expect(await prisma.supportItem.count({ where: { kind: "note" } })).toBe(1);
    // A key belongs to one ticket: it says nothing about this one on another.
    const next = await ticket({ requesterEmail: "thomas@example.com" });
    expect((await on(notes.POST, next.id, press)).body.code).toBe("invalid");
  });

  it("refuses a key that is none", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    const answer = await on(reply.POST, row.id, { body: "Here.", requestKey: "1" });
    expect(answer).toMatchObject({ status: 400, body: { code: "invalid" } });
    expect(sent).toEqual([]);
  });
});

describe("the files on a message", () => {
  const attach = (id: string, files: Array<[string, Buffer]>, kind?: string) =>
    on(attachments.POST, id, upload(files, kind));

  it("are held to 10 MB each, 25 MB together, five in all and 12 MB an upload", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    expect(await attach(row.id, [["long.txt", TEXT(10.1)]])).toMatchObject({
      status: 413,
      body: { code: "too_large", error: "That file is larger than 10 MB." },
    });
    expect(await attach(row.id, [["long.txt", TEXT(12.1)]])).toMatchObject({
      status: 413,
      body: { code: "upload_too_large" },
    });
    for (const name of ["one.txt", "two.txt"]) {
      expect((await attach(row.id, [[name, TEXT(10)]])).status, name).toBe(200);
    }
    expect(await attach(row.id, [["three.txt", TEXT(5.1)]])).toMatchObject({
      status: 413,
      body: { code: "total_too_large" },
    });
    expect((await attach(row.id, [["three.txt", TEXT(4.9)]])).status).toBe(200);
    for (const name of ["four.txt", "five.txt"]) {
      expect((await attach(row.id, [[name, Buffer.from("a")]])).status, name).toBe(200);
    }
    const sixth = await attach(row.id, [["six.txt", Buffer.from("a")]]);
    expect(sixth).toMatchObject({ status: 400, body: { code: "too_many_files" } });
    const six = Array.from({ length: 6 }, (_, n): [string, Buffer] => [
      `${n}.txt`,
      Buffer.from("a"),
    ]);
    expect((await attach(row.id, six, "note")).body.code).toBe("too_many_files");
    expect(await prisma.supportAttachment.count()).toBe(5);
  });

  it("are taken for what they are, not for what they are called", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic0000")]);
    for (const [name, bytes, code] of [
      ["page.html", Buffer.from("<script>"), "type"],
      ["photo.png", Buffer.from("<script>"), "type"],
      ["photo.pdf", PNG, "type"],
      ["photo.heic", heic, "heic"],
      ["nothing.txt", Buffer.alloc(0), "unreadable"],
    ] as const) {
      expect((await attach(row.id, [[name, bytes]])).body.code, name).toBe(code);
    }
    expect((await attach(row.id, [["a.png", PNG]], "letter")).body.code).toBe("invalid");
    // One good and one bad in the same upload: the good one is kept, and in the answer.
    const mixed = await attach(row.id, [
      ["good.png", PNG],
      ["bad.exe", Buffer.from("MZ")],
    ]);
    expect(mixed).toMatchObject({ status: 415, body: { code: "type" } });
    expect(mixed.body.attachments).toMatchObject([{ filename: "good.png" }]);
  });

  it("go with the reply they were put on, and not with a note's", async () => {
    await signInAs("SUPPORT");
    const row = await ticket();
    await attach(row.id, [["for-emma.png", PNG]], "reply");
    await attach(row.id, [["for-us.png", PNG]], "note");
    await on(reply.POST, row.id, { body: "Here it is." });
    expect(sent[0]!.attachments).toMatchObject([{ filename: "for-emma.png" }]);
  });
});

describe("the search", () => {
  const find = async (q: unknown) => {
    const response = await call(search.POST, { body: { q } });
    return { status: response.status, body: await response.json() };
  };

  it("finds a ticket by name, address, subject and number, in Spam too", async () => {
    await signInAs("SUPPORT");
    await ticket();
    const spammed = await ticket({
      subject: "Win a prize",
      requesterName: "Lucia Ferrer",
      requesterEmail: "lucia@example.com",
    });
    await on(spam.POST, spammed.id, { action: "spam" });
    const labels = async (q: string) => {
      const { body } = await find(q);
      return body.tickets.map((row: { label: string }) => row.label);
    };
    for (const words of ["Emma", "emma@example", "a question", "V1", "#V1", "v1", "1"]) {
      expect(await labels(words), words).toEqual(["#V1"]);
    }
    for (const words of ["ferrer", "prize", "S1", "#s1"]) {
      expect(await labels(words), words).toEqual(["#S1"]);
    }
    const { body } = await find("lucia");
    expect(body.message).toBe("1 ticket found.");
    expect(body.tickets[0]).toMatchObject({
      label: "#S1",
      href: "/admin/support/S1",
      state: "Spam",
      name: "Lucia Ferrer",
    });
  });

  it("says so when nothing was found, and refuses what is too short or too long", async () => {
    await signInAs("SUPPORT");
    await ticket();
    expect((await find("nobody")).body).toMatchObject({
      message: "No tickets found.",
      tickets: [],
    });
    for (const q of ["", " a ", "a".repeat(121), 12]) {
      const { status: code, body } = await find(q);
      expect(code, String(q)).toBe(400);
      expect(body.error).toBe("Type at least 2 characters, and at most 120, or a ticket number.");
    }
  });

  it("writes down nothing of what was looked for", async () => {
    await signInAs("SUPPORT");
    await find("emma@example.com");
    expect(JSON.stringify(await prisma.adminAuditLog.findMany())).not.toContain("emma@");
  });
});

describe("without JavaScript", () => {
  const form = async (handler: Handler, number: string, body: Fields) => {
    const response = await call(handler, {
      body,
      params: { number },
      form: true,
      accept: "text/html",
    });
    return [response.status, response.headers.get("location")];
  };

  it("a form goes back to the page it was on, with what became of it", async () => {
    const marcus = await signInAs("SUPPORT");
    const row = await ticket();
    expect(await form(spam.POST, row.id, { action: "spam" })).toEqual([
      303,
      "/admin/support/S1?done=spam",
    ]);
    expect(await form(spam.POST, row.id, { action: "unspam" })).toEqual([
      303,
      "/admin/support/V1?done=unspam",
    ]);
    expect(await form(status.POST, row.id, { status: "gone" })).toEqual([
      303,
      "/admin/support/V1?error=invalid",
    ]);
    const off = { available: "false", return: "/admin/support/mine" };
    expect(await form(availability.POST, "", off)).toEqual([
      303,
      "/admin/support/mine?done=unavailable",
    ]);
    expect(await availabilityOf(marcus.id)).toBe(false);
    // Never anywhere but Support, whatever the form says.
    const away = { available: "true", return: "https://example.com/" };
    expect(await form(availability.POST, "", away)).toEqual([303, "/admin/support?done=available"]);
  });
});
