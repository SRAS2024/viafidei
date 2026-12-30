import assert from "node:assert/strict";
import { describe, it } from "vitest";

import {
  assignmentNotice,
  deliverySentence,
  eventSentence,
  firstActive,
  formatBytes,
  formatDay,
  formatWhen,
  hotkeyFor,
  initialsOf,
  latestAssignmentSentence,
  matchesName,
  matchesStatus,
  otherAddressSentence,
  receivedFileText,
  receivedFilesSentence,
  replySentence,
  SHORTCUTS,
  utcWhen,
  type KeyLike,
  type TargetLike,
} from "@/components/admin/support/ticket/ticket-text";
import { STATUS_LABEL, statusForTyped, TICKET_STATUSES } from "@/lib/support/status";

/** The words a ticket's page says, and the rules behind its pickers and hotkeys. */

const NOW = new Date("2026-10-26T20:00:00Z");
const AT = new Date("2026-10-26T15:14:00Z");

describe("the ticket page’s words", () => {
  it("writes times the way the owner wrote them, naming the year only when it is not this one", () => {
    assert.equal(formatWhen(AT, { now: NOW, timeZone: "UTC" }), "Oct 26, 3:14 PM");
    assert.equal(
      formatWhen(new Date("2025-10-26T15:14:00Z"), { now: NOW, timeZone: "UTC" }),
      "Oct 26, 2025, 3:14 PM",
    );
    assert.equal(utcWhen(AT, NOW), "Oct 26, 3:14 PM UTC");
    assert.equal(formatWhen(AT, { now: NOW, timeZone: "America/Chicago" }), "Oct 26, 10:14 AM");
    assert.equal(formatDay(AT, { now: NOW, timeZone: "UTC" }), "Oct 26");
    assert.equal(
      formatDay(new Date("2024-02-03T12:00:00Z"), { now: NOW, timeZone: "UTC" }),
      "Feb 3, 2024",
    );
    assert.doesNotMatch(
      formatWhen(AT, { now: NOW, timeZone: "UTC" }),
      /[  ]/,
      "plain spaces, so server and browser agree",
    );
    assert.equal(formatWhen(new Date("nonsense")), "an unknown time");
  });

  it("says sizes and initials in words", () => {
    assert.equal(formatBytes(0), "0 bytes");
    assert.equal(formatBytes(1), "1 byte");
    assert.equal(formatBytes(1536), "1.5 KB");
    assert.equal(formatBytes(48 * 1024), "48 KB");
    assert.equal(formatBytes(10 * 1024 * 1024), "10 MB");
    assert.equal(formatBytes(1.25 * 1024 * 1024), "1.3 MB");
    assert.equal(initialsOf("Jane Q Smith"), "JS");
    assert.equal(initialsOf("cher"), "C");
    assert.equal(initialsOf("  "), "?");
  });

  it("says what a status or assignment change was, and who made it", () => {
    const jane = { key: "adm_1", name: "Jane Doe" };
    const desk = { key: null, name: "Via Fidei" };
    assert.equal(
      eventSentence({ kind: "status", from: "Active", to: "Closed" }, jane),
      "Jane Doe changed the status from Active to Closed",
    );
    assert.equal(
      eventSentence({ kind: "status", from: "Closed", to: "Active" }, desk),
      "They wrote again, so the status changed from Closed to Active",
    );
    assert.equal(
      eventSentence({ kind: "assigned", from: null, to: "Sam Lee" }, desk),
      "Assigned to Sam Lee automatically",
    );
    assert.equal(
      eventSentence({ kind: "assigned", from: null, to: "Sam Lee" }, jane),
      "Jane Doe assigned the ticket to Sam Lee",
    );
    assert.equal(
      eventSentence({ kind: "unassigned", from: "Sam Lee", to: null }, jane),
      "Jane Doe unassigned the ticket from Sam Lee",
    );
    assert.equal(
      eventSentence({ kind: "mystery", from: null, to: null }, jane),
      "Jane Doe updated the ticket",
    );
  });

  it("says what happened to a reply’s email, and offers nothing it cannot do", () => {
    assert.equal(
      deliverySentence({ state: "sent" }, "s•••@gmail.com", false),
      "Emailed to s•••@gmail.com.",
    );
    assert.equal(
      deliverySentence({ state: "delivered" }, "s•••@gmail.com", false),
      "Delivered to s•••@gmail.com.",
    );
    assert.equal(
      deliverySentence({ state: "failed" }, "s•••@gmail.com", true),
      "Not sent to s•••@gmail.com: the email could not be sent.",
    );
    assert.equal(
      deliverySentence({ state: "bounced" }, null, false),
      "Not delivered: the email bounced.",
    );
    assert.match(deliverySentence({ state: "sending" }, null, true), /interrupted/);
    assert.equal(deliverySentence({ state: "sending" }, null, false), "Sending…");
    assert.equal(deliverySentence(null, null, false), "Email status unknown.");
  });

  it("says who assigned the ticket, to whom, and whether it was routing", () => {
    const at = AT;
    assert.deepEqual(assignmentNotice({ assignee: null, assignment: null, assignedToYou: false }), {
      text: "Not assigned to anyone",
      at: null,
    });
    assert.deepEqual(
      assignmentNotice({
        assignee: { key: "me", name: "Ryan" },
        assignment: { byName: "Jane Doe", automatic: false, at },
        assignedToYou: true,
      }),
      { text: "Assigned to you by Jane Doe", at },
    );
    assert.deepEqual(
      assignmentNotice({
        assignee: { key: "me", name: "Ryan" },
        assignment: { byName: null, automatic: true, at },
        assignedToYou: true,
      }),
      { text: "Assigned to you automatically", at },
    );
    assert.deepEqual(
      assignmentNotice({
        assignee: { key: "x", name: "Sam Lee" },
        assignment: { byName: "Jane Doe", automatic: false, at },
        assignedToYou: false,
      }),
      { text: "Assigned to Sam Lee by Jane Doe", at },
    );
    // Assigned by the admin looking at it: never "by <their own name>".
    assert.deepEqual(
      assignmentNotice({
        assignee: { key: "me", name: "Ryan" },
        assignment: { byName: "Ryan", automatic: false, byYou: true, at },
        assignedToYou: true,
      }),
      { text: "You assigned it to yourself", at },
    );
    assert.deepEqual(
      assignmentNotice({
        assignee: { key: "x", name: "Sam Lee" },
        assignment: { byName: "Ryan", automatic: false, byYou: true, at },
        assignedToYou: false,
      }),
      { text: "Assigned to Sam Lee by you", at },
    );
  });

  it("says what a reply came back with: closed, kept Escalated, or saved but not sent", () => {
    assert.deepEqual(
      replySentence("replied", { recipient: "s•••@x.com", status: "closed", statusChanged: true }),
      {
        message: "Reply sent to s•••@x.com. The ticket is now Closed.",
        tone: "status",
      },
    );
    assert.deepEqual(
      replySentence("replied", { recipient: "s•••@x.com", status: "closed", statusChanged: false }),
      {
        message: "Reply sent to s•••@x.com.",
        tone: "status",
      },
    );
    assert.deepEqual(
      replySentence("replied_kept", { recipient: "s•••@x.com", status: "escalated" }),
      {
        message: "Reply sent to s•••@x.com. The ticket stays Escalated.",
        tone: "status",
      },
    );
    const unsent = replySentence("reply_saved_not_sent", { recipient: "s•••@x.com" });
    assert.equal(unsent.tone, "alert");
    assert.match(
      unsent.message,
      /saved but could not be emailed to s•••@x\.com\. Choose Send again/,
    );
    assert.equal(replySentence("noted", {}).message, "Note added.");
    assert.equal(
      replySentence("<script>", {}).message,
      "Done.",
      "a code outside the closed set is never printed",
    );
  });
});

/* ---------------------------------------------------------------------- */
/* The pickers and the hotkeys                                              */
/* ---------------------------------------------------------------------- */

describe("the status and Assign pickers", () => {
  it("filters statuses by the start of the word, as the owner listed", () => {
    const shown = (typed: string) =>
      TICKET_STATUSES.filter((status) => matchesStatus(STATUS_LABEL[status], typed));
    for (const typed of ["a", "ac", "act", "Active", " A "])
      assert.deepEqual(shown(typed), ["active"], typed);
    for (const typed of ["e", "esc", "escalated"])
      assert.deepEqual(shown(typed), ["escalated"], typed);
    for (const typed of ["c", "cl", "clo", "closed"])
      assert.deepEqual(shown(typed), ["closed"], typed);
    assert.deepEqual(shown("x"), []);
    assert.deepEqual(shown("activex"), []);
    assert.deepEqual(shown(""), ["active", "escalated", "closed"]);
  });

  it("applies on Enter exactly what the server’s s rule names, and nothing when nothing matches", () => {
    const typings = [
      "",
      " ",
      "a",
      "ac",
      "acti",
      "active",
      "e",
      "es",
      "esc",
      "escalated",
      "c",
      "cl",
      "clo",
      "closed",
      "x",
      "al",
      "cx",
      "z",
      "ACT",
    ];
    for (const typed of typings) {
      const matches = TICKET_STATUSES.filter((status) =>
        matchesStatus(STATUS_LABEL[status], typed),
      );
      const highlighted = firstActive(typed, matches.length);
      const applied = highlighted >= 0 ? matches[highlighted] : null;
      assert.equal(applied ?? null, statusForTyped(typed), `typed ${JSON.stringify(typed)}`);
    }
  });

  it("filters admins by their whole name or any word of it", () => {
    assert.ok(matchesName("Jane Doe", "jane"));
    assert.ok(matchesName("Jane Doe", "DOE"));
    assert.ok(matchesName("Jane Doe", "jane  d"));
    assert.ok(matchesName("Jane Doe", ""));
    assert.ok(!matchesName("Jane Doe", "oe"));
    assert.ok(matchesName("Unassigned", "un"));
    assert.ok(matchesName("Super Admin", "adm"));
    assert.equal(firstActive("", 3), -1, "nothing typed: nothing highlighted, Enter does nothing");
    assert.equal(firstActive("ja", 2), 0);
    assert.equal(firstActive("zz", 0), -1);
  });
});

describe("the hotkeys", () => {
  const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({
    key: k,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...extra,
  });
  const element = (
    tag: string,
    attributes: Record<string, string> = {},
    inside: string | null = null,
  ): TargetLike => ({
    tagName: tag.toUpperCase(),
    isContentEditable: attributes["contenteditable"] === "true",
    getAttribute: (name) => attributes[name] ?? null,
    closest: (selector) => (inside !== null && selector.includes(inside) ? {} : null),
  });
  const body = element("body");

  it("answers s, a, r and n on the page, and nothing else", () => {
    assert.equal(hotkeyFor(key("s"), body, false), "s");
    assert.equal(hotkeyFor(key("a"), body, false), "a");
    assert.equal(hotkeyFor(key("r"), body, false), "r");
    assert.equal(hotkeyFor(key("n"), body, false), "n");
    assert.equal(hotkeyFor(key("S"), body, false), "s", "Caps Lock still means s");
    assert.equal(hotkeyFor(key("x"), body, false), null);
    assert.equal(hotkeyFor(key("Escape"), body, false), null);
    assert.equal(hotkeyFor(key("s"), null, false), "s");
    assert.equal(hotkeyFor(key("s"), element("button"), false), "s");
    assert.equal(hotkeyFor(key("r"), element("a"), false), "r");
    assert.equal(hotkeyFor(key("a"), element("input", { type: "checkbox" }), false), "a");
  });

  it("never fires with a modifier, while composing or repeating, or when a control handled the key", () => {
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"] as const) {
      assert.equal(hotkeyFor(key("s", { [modifier]: true }), body, false), null, modifier);
    }
    assert.equal(hotkeyFor(key("s", { isComposing: true }), body, false), null);
    assert.equal(hotkeyFor(key("s", { repeat: true }), body, false), null);
    assert.equal(hotkeyFor(key("s", { defaultPrevented: true }), body, false), null);
  });

  it("never fires in a text field, a list, a menu or a dialog", () => {
    assert.equal(hotkeyFor(key("s"), element("textarea"), false), null);
    assert.equal(hotkeyFor(key("s"), element("input"), false), null);
    assert.equal(hotkeyFor(key("s"), element("input", { type: "email" }), false), null);
    assert.equal(hotkeyFor(key("s"), element("input", { type: "search" }), false), null);
    assert.equal(hotkeyFor(key("s"), element("select"), false), null);
    assert.equal(hotkeyFor(key("s"), element("div", { contenteditable: "true" }), false), null);
    assert.equal(hotkeyFor(key("s"), element("div", { role: "textbox" }), false), null);
    assert.equal(hotkeyFor(key("s"), element("input", { role: "combobox" }), false), null);
    assert.equal(hotkeyFor(key("s"), element("li", { role: "option" }), false), null);
    assert.equal(hotkeyFor(key("a"), element("button", { role: "menuitem" }), false), null);
    assert.equal(hotkeyFor(key("a"), element("button", {}, '[role="menu"]'), false), null);
    assert.equal(hotkeyFor(key("r"), body, true), null, "the Attach or Link dialog is open");
  });

  it("lists every shortcut it answers, with Escape", () => {
    assert.deepEqual(
      SHORTCUTS.map((shortcut) => shortcut.key),
      ["s", "a", "r", "n", "Escape"],
    );
  });
});

describe("what only this desk says", () => {
  it("names the files an email brought, and says only their names are kept", () => {
    assert.match(receivedFilesSentence(1), /Only its name is kept/);
    assert.match(receivedFilesSentence(2), /^The email had 2 files with it/);
    assert.equal(receivedFileText({ name: "photo.jpg", size: 48 * 1024 }), "photo.jpg, 48 KB");
    assert.equal(receivedFileText({ name: "photo.jpg", size: 0 }), "photo.jpg");
  });

  it("says a move to Spam and back, and what the old console wrote", () => {
    const jane = { key: "adm_1", name: "Jane Doe" };
    assert.equal(
      eventSentence({ kind: "spam", from: "#V3", to: "#S1" }, jane),
      "Jane Doe moved the ticket to Spam as #S1; it was #V3",
    );
    assert.equal(
      eventSentence({ kind: "unspam", from: "#S1", to: "#V3" }, jane),
      "Jane Doe took the ticket out of Spam; it is #V3 now",
    );
    assert.equal(
      eventSentence({ kind: "said", from: null, to: "closed the request" }, jane),
      "Jane Doe closed the request",
    );
  });

  it("says what became of the confirmation email, never that one went when it did not", () => {
    const desk = { key: null, name: "Via Fidei" };
    const said = (state: string | null) =>
      eventSentence(
        { kind: "confirmation", from: null, to: null },
        desk,
        state === null ? null : { state },
      );
    assert.equal(said("sent"), "The confirmation email was sent to them");
    assert.equal(said("delivered"), said("sent"));
    assert.equal(said("failed"), "The confirmation email could not be sent to them");
    assert.equal(said("bounced"), "The confirmation email to them bounced");
    assert.match(said("sending"), /^It is not known yet/);
  });

  it("says when an email came from another address than the one replies go to", () => {
    assert.equal(
      otherAddressSentence("emma@work.example.com", "emma@example.com"),
      "Emailed from emma@work.example.com. Replies still go to emma@example.com.",
    );
  });

  it("points to a newer assignment elsewhere", () => {
    assert.equal(
      latestAssignmentSentence({ label: "#V12", assignedByName: "Jane Doe", automatic: false }),
      "Ticket #V12 was assigned to you by Jane Doe",
    );
    assert.equal(
      latestAssignmentSentence({ label: "#V12", assignedByName: null, automatic: true }),
      "Ticket #V12 was assigned to you automatically",
    );
  });
});
