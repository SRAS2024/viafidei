import { describe, expect, it } from "vitest";

import {
  supportReturnPath,
  ticketLinkName,
  SUPPORT_LIST_INFO,
  SUPPORT_LISTS,
} from "@/lib/support/list-names";
import { bodyText, htmlToText, isAutomatic, MAX_BODY_INPUT, stripQuoted } from "@/lib/support/mail";
import {
  movedToSpam,
  spamConsequence,
  spamQuestion,
  takenOutOfSpam,
} from "@/lib/support/spam-words";

describe("reading an email", () => {
  it("tells mail a machine sent from mail a person wrote", () => {
    const from = "emma@example.com";
    for (const headers of [
      { "auto-submitted": "auto-replied" },
      { "x-autoreply": "yes" },
      { "x-auto-response-suppress": "All" },
      { precedence: "bulk" },
      { "list-id": "<news.example.com>" },
      { "return-path": "<>" },
      { "x-failed-recipients": "x@example.com" },
    ])
      expect(isAutomatic(headers as Record<string, string>, from), JSON.stringify(headers)).toBe(
        true,
      );
    for (const address of ["mailer-daemon@x.com", "no-reply@x.com", "noreply@x.com"])
      expect(isAutomatic({}, address), address).toBe(true);
    expect(isAutomatic({ "auto-submitted": "no" }, from)).toBe(false);
    expect(isAutomatic({}, from)).toBe(false);
  });

  it("turns HTML into text, and never keeps a tag", () => {
    expect(
      htmlToText(
        "<style>p{}</style><p>Hello &amp; <b title='a>b'>welcome</b></p><ul><li>One</li></ul><script>x()</script>",
      ),
    ).toBe("Hello & welcome\n• One");
    expect(bodyText({ text: "  ", html: "<p>From HTML</p>" })).toBe("From HTML");
    expect(bodyText({ text: "Text", html: "<p>HTML</p>" })).toBe("Text");
  });

  it("reads a hostile body in linear time", () => {
    const started = performance.now();
    for (const piece of ["<", "<!--", "<script", '<a href="', "<p ="])
      htmlToText(piece.repeat(Math.ceil((MAX_BODY_INPUT * 2) / piece.length)));
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("takes the quoted earlier mail off, and keeps everything when that would leave nothing", () => {
    expect(stripQuoted("Thank you!\n\nOn Friday, Via Fidei Support wrote:\n> old")).toBe(
      "Thank you!",
    );
    expect(stripQuoted("Yes\n\n> old\n> older")).toBe("Yes");
    expect(stripQuoted("> only a quote")).toBe("> only a quote");
  });
});

describe("the console's words and paths", () => {
  it("lists what the owner asked for, in his order", () => {
    expect(SUPPORT_LISTS.map((list) => SUPPORT_LIST_INFO[list].label)).toEqual([
      "Queue",
      "Mine",
      "Escalated",
      "Closed",
      "History",
    ]);
    expect(ticketLinkName("#V3", " ")).toBe("Ticket V3: No subject");
  });

  it("goes back only to a page of Support", () => {
    for (const good of [
      "/admin/support",
      "/admin/support/mine",
      "/admin/support/V12",
      "/admin/support/spam",
      "/admin/support/closed?page=2",
    ])
      expect(supportReturnPath(good)).toBe(good);
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/admin/users",
      "/admin/support/../users",
      null,
    ])
      expect(supportReturnPath(bad)).toBe("/admin/support");
  });

  it("says who a move to Spam blocks, and what becomes of the number", () => {
    expect(spamQuestion("#V3")).toBe("Move #V3 to Spam?");
    expect(spamConsequence("#V3", "emma@example.com")).toBe(
      "Messages from emma@example.com will no longer reach Support. The number V3 becomes free.",
    );
    expect(movedToSpam("#S1", null)).toBe("Moved to Spam as #S1. Nobody is blocked.");
    expect(takenOutOfSpam("#V3", "emma@example.com", true)).toContain("still blocked");
    expect(takenOutOfSpam("#V3", "emma@example.com", false)).toContain("no longer blocked");
  });
});
