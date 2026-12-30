import assert from "node:assert/strict";
import { describe, it } from "vitest";

import { supportActor, SUPER_ADMIN_ID } from "@/lib/support/actor";
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_TOTAL_BYTES,
  fitsBeside,
} from "@/lib/support/attachment-rules";
import {
  attachmentResponse,
  checkFile,
  contentDisposition,
  sanitizeFilename,
  sniffType,
} from "@/lib/support/attachments";
import {
  maskAddress,
  messageIdOf,
  messageIdsOf,
  newMessageId,
  normaliseAddress,
  parseMailbox,
  replySubject,
  replyThreading,
  reportedMessageId,
  subjectForNewTicket,
  threadingHeaderFields,
} from "@/lib/support/headers";
import { mayChangeNote } from "@/lib/support/notes";
import { SUPPORT_DONE, SUPPORT_ERRORS, SUPPORT_ERROR_STATUS } from "@/lib/support/outcomes";
import { PAGE_SIZE, pageParam, pageWindow } from "@/lib/support/pagination";
import { ROUTING_CAP, chooseAssignee, type RoutingCandidate } from "@/lib/support/routing";
import {
  STATUS_LABEL,
  statusAfterCustomerMessage,
  statusAfterReply,
  statusForTyped,
  statusOf,
} from "@/lib/support/status";
import { parseTicketRef, ticketCode, ticketLabel, ticketRefParam } from "@/lib/support/labels";

/**
 * The Support desk's rules that need no database: the status rules and the
 * `s` hotkey's matching, the page windows, the routing choice, the email
 * header checks (header injection), the file checks and how a file is
 * served, and who may change a note. tests/integration/support-desk.test.ts
 * holds the rules only Postgres can prove.
 */

describe("statuses", () => {
  it("follow the owner’s rules for a reply and for the customer writing again", () => {
    assert.equal(statusAfterReply("active"), "closed", "a reply on an Active ticket closes it");
    assert.equal(statusAfterReply("escalated"), "escalated", "an Escalated ticket stays Escalated");
    assert.equal(statusAfterReply("closed"), "closed");
    assert.equal(
      statusAfterCustomerMessage("closed"),
      "active",
      "a Closed ticket reopens to the Queue",
    );
    assert.equal(statusAfterCustomerMessage("escalated"), "escalated");
    assert.equal(statusAfterCustomerMessage("active"), "active");
    assert.deepEqual(STATUS_LABEL, { active: "Active", escalated: "Escalated", closed: "Closed" });
    assert.equal(statusOf("nonsense"), "active");
  });

  it("match what is typed after s by prefix, and nothing when it names none", () => {
    for (const typed of ["a", "ac", "act", "ACTIVE", " active "])
      assert.equal(statusForTyped(typed), "active", typed);
    for (const typed of ["e", "esc", "Escalated"])
      assert.equal(statusForTyped(typed), "escalated", typed);
    for (const typed of ["c", "cl", "clo", "closed"])
      assert.equal(statusForTyped(typed), "closed", typed);
    for (const typed of ["", " ", "x", "activ e", "closedd", "acx"])
      assert.equal(statusForTyped(typed), null, JSON.stringify(typed));
  });
});

describe("page windows of five", () => {
  it("disable < in the first window and > while nothing lies beyond it", () => {
    const first = pageWindow(1, 3 * PAGE_SIZE);
    assert.deepEqual(first.pages, [1, 2, 3]);
    assert.equal(first.previousWindowPage, null);
    assert.equal(first.nextWindowPage, null);
    assert.equal(first.offset, 0);

    const many = pageWindow(3, 12 * PAGE_SIZE + 1);
    assert.equal(many.pageCount, 13);
    assert.deepEqual(many.pages, [1, 2, 3, 4, 5]);
    assert.equal(many.previousWindowPage, null);
    assert.equal(many.nextWindowPage, 6);

    const second = pageWindow(7, 12 * PAGE_SIZE + 1);
    assert.deepEqual(second.pages, [6, 7, 8, 9, 10]);
    assert.equal(second.previousWindowPage, 1);
    assert.equal(second.nextWindowPage, 11);
    assert.equal(second.offset, 6 * PAGE_SIZE);

    const last = pageWindow(13, 12 * PAGE_SIZE + 1);
    assert.deepEqual(last.pages, [11, 12, 13]);
    assert.equal(last.previousWindowPage, 6);
    assert.equal(last.nextWindowPage, null);
  });

  it("clamp the page asked for, and read a page number strictly", () => {
    assert.equal(pageWindow(9, 2 * PAGE_SIZE).page, 2);
    assert.equal(pageWindow(-4, 0).page, 1);
    assert.equal(pageWindow(1, 0).pageCount, 1);
    assert.equal(pageParam("3"), 3);
    for (const bad of [null, undefined, "", "0", "0x1", "-2", "1e3", "9999999", "abc"])
      assert.equal(pageParam(bad), 1, String(bad));
    assert.equal(pageParam(["4", "5"]), 4);
  });
});

describe("routing’s choice", () => {
  const at = (minutes: number) => new Date(Date.UTC(2026, 9, 26, 12, minutes));
  const candidate = (id: string, open: number, last: Date | null = null): RoutingCandidate => ({
    id,
    name: id,
    open,
    lastAssignedAt: last,
  });

  it("gives a ticket to the available admin with the fewest open tickets, never one at ten", () => {
    assert.equal(ROUTING_CAP, 10);
    assert.equal(
      chooseAssignee([candidate("a", 3), candidate("b", 1), candidate("c", 2)])?.id,
      "b",
    );
    assert.equal(
      chooseAssignee([candidate("a", 10), candidate("b", 10)]),
      null,
      "everybody at ten: nobody",
    );
    assert.equal(chooseAssignee([candidate("a", 10), candidate("b", 9)])?.id, "b");
    assert.equal(chooseAssignee([]), null, "nobody available: nobody");
  });

  it("breaks a tie by who was assigned something least recently, never-assigned first", () => {
    assert.equal(
      chooseAssignee([candidate("a", 2, at(5)), candidate("b", 2, at(1)), candidate("c", 2, at(3))])
        ?.id,
      "b",
    );
    assert.equal(chooseAssignee([candidate("a", 2, at(5)), candidate("b", 2, null)])?.id, "b");
  });

  it("routes a reopened ticket to whoever has the fewest open, as a new one; its admin keeps it only on a tie", () => {
    assert.equal(
      chooseAssignee([candidate("a", 0), candidate("b", 4)], "b")?.id,
      "a",
      "b has more open than a: it goes to a",
    );
    assert.equal(
      chooseAssignee([candidate("a", 7), candidate("b", 8)], "b")?.id,
      "a",
      "one more is still more",
    );
    assert.equal(
      chooseAssignee([candidate("a", 3, null), candidate("b", 3, at(9))], "b")?.id,
      "b",
      "a tie for the fewest: it stays",
    );
    assert.equal(
      chooseAssignee([candidate("a", 0), candidate("b", 10)], "b")?.id,
      "a",
      "at ten, it goes elsewhere",
    );
    assert.equal(chooseAssignee([candidate("b", 10)], "b"), null, "nobody under ten: nobody");
    assert.equal(chooseAssignee([candidate("a", 0)], "gone")?.id, "a", "not available any more");
  });
});

describe("email headers", () => {
  it("take exactly one valid address, lowercased, and nothing with a line break", () => {
    assert.equal(normaliseAddress(" Sam@Example.COM "), "sam@example.com");
    for (const bad of [
      "",
      "sam",
      "sam@",
      "@x.com",
      "a@b",
      "sam@example.com\r\nBcc: x@evil.example",
      "sam@example.com, x@y.com",
      '"a b"@example.com',
      "+1 555 0100",
      "User ID 123456789012",
    ]) {
      assert.equal(normaliseAddress(bad), null, JSON.stringify(bad));
    }
    assert.equal(maskAddress("sam@example.com"), "s•••@example.com");
  });

  it("read a From header’s name and address", () => {
    assert.deepEqual(parseMailbox('"Sam \\"S\\" Lee" <Sam@Example.com>'), {
      name: 'Sam "S" Lee',
      address: "sam@example.com",
    });
    assert.deepEqual(parseMailbox("sam@example.com"), { name: "", address: "sam@example.com" });
    assert.equal(parseMailbox("Sam <not an address>"), null);
    assert.equal(parseMailbox("a@b.com\r\nX: y"), null);
    assert.equal(parseMailbox("Eve\u202E <eve@example.com>")?.name, "Eve");
  });

  it("keep only well-formed Message-IDs, capped, and never a line break into a sent header", () => {
    assert.equal(messageIdOf("<abc.123@mail.example.com>"), "<abc.123@mail.example.com>");
    for (const bad of [
      "abc@x",
      "<abc>",
      "<a b@x>",
      "<a@x>\r\nBcc: e@evil.example",
      `<${"a".repeat(300)}@x>`,
      "<a@x><b@y>",
    ])
      assert.equal(messageIdOf(bad), null, bad);
    assert.deepEqual(messageIdsOf("<1@a.example> junk <2@b.example>\r\n <1@a.example> <bad>"), [
      "<1@a.example>",
      "<2@b.example>",
    ]);
    const many = Array.from({ length: 40 }, (_, i) => `<${i}@x.example>`).join(" ");
    assert.equal(messageIdsOf(many).length, 20);
    assert.deepEqual(messageIdsOf(many).at(-1), "<39@x.example>", "the newest are kept");

    const fields = threadingHeaderFields({
      inReplyTo: "<a@x>\r\nBcc: e@evil.example",
      references: ["<1@a.example>", "evil\r\nX-Injected: 1", "<2@b.example>"],
    });
    assert.deepEqual(fields, { References: "<1@a.example> <2@b.example>" });
    assert.equal(threadingHeaderFields({ inReplyTo: null, references: [] }), null);
    assert.equal(threadingHeaderFields(undefined), null);
    for (const value of Object.values(fields ?? {})) assert.doesNotMatch(value, /[\r\n]/);
  });

  it("give every reply a Message-ID of the desk’s own: random, unguessable, on the sender’s domain, sent first", () => {
    const one = newMessageId("support@etviafidei.com");
    const two = newMessageId("support@etviafidei.com");
    assert.match(one, /^<viafidei\.[A-Za-z0-9_-]{24}@etviafidei\.com>$/);
    assert.notEqual(one, two, "never the same twice");
    assert.equal(messageIdOf(one), one, "it passes the same check as everything else");
    assert.equal(
      newMessageId("support@etviafidei.com", new Uint8Array(18)),
      "<viafidei.AAAAAAAAAAAAAAAAAAAAAAAA@etviafidei.com>",
    );
    for (const bad of [
      "",
      "nobody",
      "x@",
      "x@-bad-.example",
      "x@evil.example>\r\nBcc: e@evil.example",
      "x@a b.example",
    ]) {
      assert.match(newMessageId(bad), /@etviafidei\.com>$/, bad);
    }
    // 144 random bits: a thousand of them, all different.
    assert.equal(
      new Set(Array.from({ length: 1000 }, () => newMessageId("support@etviafidei.com"))).size,
      1000,
    );
    assert.deepEqual(
      threadingHeaderFields({
        messageId: one,
        inReplyTo: "<m2@x.example>",
        references: ["<m2@x.example>"],
      }),
      {
        "Message-ID": one,
        "In-Reply-To": "<m2@x.example>",
        References: "<m2@x.example>",
      },
    );
    assert.deepEqual(
      threadingHeaderFields({
        messageId: "<a@x>\r\nBcc: e@evil.example",
        inReplyTo: null,
        references: [],
      }),
      null,
      "never a line break",
    );
  });

  it("read the Message-ID a provider reports, with or without its brackets, and nothing else", () => {
    assert.equal(
      reportedMessageId("<0100019a-abc@email.amazonses.com>"),
      "<0100019a-abc@email.amazonses.com>",
    );
    assert.equal(
      reportedMessageId(" 0100019a-abc@email.amazonses.com "),
      "<0100019a-abc@email.amazonses.com>",
    );
    for (const bad of [null, 7, "", "no-at-sign", "<a@b>\r\nX: y", "<a b@c>"])
      assert.equal(reportedMessageId(bad), null, String(bad));
  });

  it("thread a reply under the customer’s newest emailed message", () => {
    assert.deepEqual(
      replyThreading({ messageId: "<m2@x.example>", references: "<m0@x.example> <m1@x.example>" }),
      {
        inReplyTo: "<m2@x.example>",
        references: ["<m0@x.example>", "<m1@x.example>", "<m2@x.example>"],
      },
    );
    assert.deepEqual(replyThreading(null), { inReplyTo: null, references: [] });
  });

  it("write the reply subject as Re: <subject> [#n], once", () => {
    assert.equal(
      replySubject("My job was not finished", "V42"),
      "Re: My job was not finished [#V42]",
    );
    assert.equal(replySubject("Re: My job [#42]", "V42"), "Re: My job [#V42]");
    assert.equal(replySubject("", "V7"), "Re: Your message [#V7]");
    assert.equal(
      replySubject("Line\r\nBcc: evil@example.com", "V3"),
      "Re: Line Bcc: evil@example.com [#V3]",
    );
    assert.ok(replySubject("x".repeat(500), "V123456").length <= 200);
    assert.equal(subjectForNewTicket("Fwd: RE: Help [#9] please"), "Help please");
    assert.equal(subjectForNewTicket("Re: Help [#V9] please [#s4]"), "Help please");
    assert.equal(
      replySubject("Re: My job [#42] [#V7]", "V42"),
      "Re: My job [#V42]",
      "old and new tokens are taken out",
    );
    for (const good of ["12", "#12", "V12", "v12", "#V12", "%23V12"])
      assert.deepEqual(
        ticketRefParam(good),
        { by: "number", number: 12, lettered: /v/i.test(good) },
        good,
      );
    assert.deepEqual(ticketRefParam("S5"), { by: "spam", number: 5 });
    assert.deepEqual(ticketRefParam("cmb1k2j3h0000abcd1234efgh"), {
      by: "id",
      id: "cmb1k2j3h0000abcd1234efgh",
    });
    for (const bad of ["0", "-1", "1.5", "x", "12345678901", "H3", "M1", "V0", "V", ""])
      assert.equal(ticketRefParam(bad), null, bad);
  });
});

describe("files", () => {
  const PNG = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(32),
  ]);
  const PDF = Buffer.from("%PDF-1.7\n%âãÏÓ\n1 0 obj");
  const ZIP_DOCX = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("....[Content_Types].xml....word/document.xml"),
  ]);
  const OLE = Buffer.concat([
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    Buffer.alloc(32),
  ]);

  it("decide the type by the bytes, and the name has to agree", () => {
    assert.equal(sniffType(PNG, "png"), "png");
    assert.equal(sniffType(PDF, "pdf"), "pdf");
    assert.equal(sniffType(ZIP_DOCX, "docx"), "docx");
    assert.equal(sniffType(ZIP_DOCX, "xlsx"), null, "a Word package is not a spreadsheet");
    assert.equal(sniffType(OLE, "xls"), "xls");
    assert.equal(sniffType(OLE, "doc"), "doc");
    assert.equal(sniffType(Buffer.from("a,b\n1,2\n"), "csv"), "csv");
    assert.equal(sniffType(Buffer.from("plain words"), "txt"), "txt");
    assert.equal(sniffType(Buffer.from("plain words"), "html"), null);
    assert.equal(sniffType(Buffer.from([0x61, 0x00, 0x62]), "txt"), null, "a NUL is not text");
    assert.equal(sniffType(Buffer.from([0xff, 0xfe, 0xfd]), "txt"), null, "not UTF-8");

    assert.equal(checkFile("photo.png", PNG).ok, true);
    assert.deepEqual(
      checkFile("invoice.pdf", PNG),
      { ok: false, error: "type", filename: "invoice.pdf" },
      "a PNG called .pdf",
    );
    assert.deepEqual(checkFile("page.html", Buffer.from("<script>alert(1)</script>")), {
      ok: false,
      error: "type",
      filename: "page.html",
    });
    assert.deepEqual(checkFile("page.svg", Buffer.from('<svg onload="alert(1)"/>')), {
      ok: false,
      error: "type",
      filename: "page.svg",
    });
    assert.deepEqual(
      checkFile("evil.txt", Buffer.concat([Buffer.from("MZ"), Buffer.from([0, 0, 0])])),
      { ok: false, error: "type", filename: "evil.txt" },
    );
    assert.deepEqual(checkFile("empty.txt", Buffer.alloc(0)), {
      ok: false,
      error: "unreadable",
      filename: "empty.txt",
    });
    assert.deepEqual(
      checkFile("big.png", Buffer.concat([PNG, Buffer.alloc(MAX_ATTACHMENT_BYTES)])),
      { ok: false, error: "too_large", filename: "big.png" },
    );
  });

  it("hold a message to five files and 25 MB", () => {
    assert.equal(MAX_ATTACHMENTS, 5);
    assert.equal(MAX_ATTACHMENT_BYTES, 10 * 1024 * 1024);
    assert.equal(MAX_ATTACHMENTS_TOTAL_BYTES, 25 * 1024 * 1024);
    assert.equal(fitsBeside([], 1), null);
    assert.equal(
      fitsBeside(
        Array.from({ length: 5 }, () => ({ size: 1 })),
        1,
      ),
      "too_many_files",
    );
    assert.equal(
      fitsBeside([{ size: 10 * 1024 * 1024 }, { size: 10 * 1024 * 1024 }], 5 * 1024 * 1024),
      null,
    );
    assert.equal(
      fitsBeside([{ size: 10 * 1024 * 1024 }, { size: 10 * 1024 * 1024 }], 5 * 1024 * 1024 + 1),
      "total_too_large",
    );
    for (const part of [
      "image/jpeg",
      ".jpg",
      ".png",
      ".gif",
      ".webp",
      "application/pdf",
      ".csv",
      ".docx",
      ".xlsx",
      ".doc",
      ".xls",
      ".txt",
    ])
      assert.ok(ATTACHMENT_ACCEPT.split(",").includes(part), part);
    // Not offered to admins, so iPhone Safari hands over a JPEG copy of the photo.
    for (const part of ["image/heic", ".heic", ".heif"])
      assert.ok(!ATTACHMENT_ACCEPT.split(",").includes(part), part);
    assert.ok(!/hei[cf]/i.test(ATTACHMENT_ACCEPT));
  });

  it("clean a file name of paths, controls and the characters headers trip on", () => {
    assert.equal(sanitizeFilename("../../etc/passwd"), "passwd");
    assert.equal(sanitizeFilename("C:\\Users\\sam\\report.pdf"), "report.pdf");
    assert.equal(sanitizeFilename('in"voice<1>.pdf'), "in_voice_1_.pdf");
    assert.equal(sanitizeFilename("name\r\nX-Header: 1.txt"), "name X-Header_ 1.txt");
    assert.equal(sanitizeFilename("cod\u202Efdp.exe"), "codfdp.exe");
    assert.equal(sanitizeFilename("   "), "attachment");
    assert.equal(sanitizeFilename(".hidden"), "hidden");
    const long = sanitizeFilename(`${"a".repeat(400)}.pdf`);
    assert.equal(long.length, 255);
    assert.ok(long.endsWith(".pdf"));
  });

  it("are served as downloads (images inline), never sniffed, never cached, sandboxed", async () => {
    const pdf = attachmentResponse(
      { filename: 'Ré sumé "1".pdf', contentType: "application/pdf" },
      PDF,
    );
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(pdf.headers.get("x-content-type-options"), "nosniff");
    assert.equal(pdf.headers.get("cache-control"), "private, no-store");
    assert.match(
      pdf.headers.get("content-disposition") ?? "",
      /^attachment; filename="R_ sum_ _1_.pdf"; filename\*=UTF-8''R%C3%A9%20sum%C3%A9%20%221%22.pdf$/,
    );
    assert.match(pdf.headers.get("content-security-policy") ?? "", /sandbox; default-src 'none'/);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).equals(PDF), true);

    const png = attachmentResponse({ filename: "a.png", contentType: "image/png" }, PNG);
    assert.match(png.headers.get("content-disposition") ?? "", /^inline;/);
    const heic = attachmentResponse({ filename: "a.heic", contentType: "image/heic" }, PNG);
    assert.match(
      heic.headers.get("content-disposition") ?? "",
      /^attachment;/,
      "a browser cannot draw HEIC",
    );
    const text = attachmentResponse(
      { filename: "a.txt", contentType: "text/plain" },
      Buffer.from("hi"),
    );
    assert.equal(text.headers.get("content-type"), "text/plain; charset=utf-8");
    assert.match(text.headers.get("content-disposition") ?? "", /^attachment;/);
    const odd = attachmentResponse(
      { filename: "x.html", contentType: "text/html" },
      Buffer.from("<script>"),
    );
    assert.equal(
      odd.headers.get("content-type"),
      "application/octet-stream",
      "a type that is not on the list is never served as itself",
    );
    assert.match(odd.headers.get("content-disposition") ?? "", /^attachment;/);
    assert.match(
      contentDisposition("attachment", "a'b(c)*.txt"),
      /filename\*=UTF-8''a%27b%28c%29%2A\.txt$/,
    );
  });
});

describe("who works the desk", () => {
  it("names the Super Admin by one id, whoever signs in as it, and an admin by their row", () => {
    const signedInAt = 1;
    const superAdmin = {
      id: SUPER_ADMIN_ID,
      name: "Super Admin",
      handle: "owner@example.com",
      superAdmin: true,
    };
    // The one administrator there is today, and the Super Admin once roles exist.
    assert.deepEqual(supportActor({ username: "owner@example.com", signedInAt }), superAdmin);
    assert.deepEqual(
      supportActor({ username: "owner@example.com", signedInAt, id: "super", role: "SUPER_ADMIN" }),
      superAdmin,
    );
    assert.deepEqual(
      supportActor({
        username: "marcus@example.com",
        signedInAt,
        id: "adm_1",
        name: "Marcus Bryan",
        role: "SUPPORT",
      }),
      { id: "adm_1", name: "Marcus Bryan", handle: "marcus@example.com", superAdmin: false },
    );
  });

  it("lets a note be changed by its author or the Super Admin, nobody else", () => {
    assert.equal(mayChangeNote({ id: "adm_1", superAdmin: false }, { authorId: "adm_1" }), true);
    assert.equal(mayChangeNote({ id: "adm_2", superAdmin: false }, { authorId: "adm_1" }), false);
    assert.equal(mayChangeNote({ id: "super", superAdmin: true }, { authorId: "adm_1" }), true);
    assert.equal(mayChangeNote({ id: "adm_2", superAdmin: false }, { authorId: null }), false);
  });
});

describe("outcomes", () => {
  it("give every refusal a sentence and a status, and every success a sentence", () => {
    assert.deepEqual(Object.keys(SUPPORT_ERROR_STATUS).sort(), Object.keys(SUPPORT_ERRORS).sort());
    for (const sentence of [...Object.values(SUPPORT_ERRORS), ...Object.values(SUPPORT_DONE)])
      assert.match(sentence, /\.$/);
  });
});

describe("labels", () => {
  it("are written with their letter, and read with or without it", () => {
    assert.equal(ticketLabel({ number: 3, spamNumber: null }), "#V3");
    assert.equal(ticketCode({ number: null, spamNumber: 5 }), "S5");
    for (const value of ["V3", "#V3", "v3", "%23V3", "3", "#3"])
      assert.deepEqual(
        parseTicketRef(value),
        { by: "number", number: 3, lettered: /v/i.test(value) },
        value,
      );
    assert.deepEqual(parseTicketRef("#S5"), { by: "spam", number: 5 });
    for (const value of ["", "0", "H3", "V", "V3x", "1234567890", null])
      assert.equal(parseTicketRef(value), null, String(value));
  });
});
