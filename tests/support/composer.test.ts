import { afterEach, describe, expect, it, vi } from "vitest";

import {
  attachmentsOf,
  failureSentence,
  ticketApi,
  type DeskReply,
} from "@/components/admin/support/ticket/client";
import {
  applyInline,
  applyList,
  escapeLinkText,
  insertLink,
  linkAddress,
} from "@/components/admin/support/ticket/composer-format";
import { emitDesk, onDesk, type DeskEvent } from "@/components/admin/support/ticket/desk-events";
import { keepsRequestKey, mintRequestKey } from "@/components/admin/support/ticket/request-key";
import type { AttachmentProp } from "@/components/admin/support/ticket/types";
import {
  leavesThroughLink,
  unsavedKinds,
  withFiles,
  type ClickLike,
} from "@/components/admin/support/ticket/unsaved";
import { parseMarkup } from "@/lib/support/markup";
import { statedRefusal, SUPPORT_ERRORS } from "@/lib/support/outcomes";

/** What a reply and a note are written with: the toolbar, the files, and what is never lost. */

const text = (value: string) => ({ type: "text", text: value });

describe("the toolbar", () => {
  const firstParagraph = (source: string) => {
    const [block] = parseMarkup(source);
    if (block?.type !== "paragraph") throw new Error("not a paragraph");
    return block.children;
  };

  it("Bold with nothing selected writes a placeholder between the markers and selects it", () => {
    const edit = applyInline({ value: "Hi ", start: 3, end: 3 }, "**", "bold text");
    expect(edit.value).toBe("Hi **bold text**");
    expect(edit.value.slice(edit.start, edit.end)).toBe("bold text");
    expect(firstParagraph(edit.value)).toEqual([
      text("Hi "),
      { type: "bold", children: [text("bold text")] },
    ]);
  });

  it("Bold and Italic wrap the words of a selection, leaving spaces and list markers outside", () => {
    const bold = applyInline({ value: "say hello now", start: 3, end: 10 }, "**", "x");
    expect(bold.value).toBe("say **hello** now");
    expect(bold.value.slice(bold.start, bold.end)).toBe("hello");
    const italic = applyInline({ value: "one two", start: 4, end: 7 }, "*", "x");
    expect(italic.value).toBe("one *two*");
    const list = applyInline({ value: "- one\n- two", start: 0, end: 11 }, "**", "x");
    expect(list.value).toBe("- **one**\n- **two**");
    expect(list.value.slice(list.start, list.end)).toBe(list.value);
    expect(parseMarkup(list.value)).toMatchObject([{ type: "list", ordered: false }]);
  });

  it("Bulleted and Numbered list turn the touched lines into a list the server reads as one", () => {
    const bullets = applyList({ value: "Steps:\none\ntwo", start: 8, end: 14 }, false);
    expect(bullets.value).toBe("Steps:\n- one\n- two");
    expect(parseMarkup(bullets.value)).toMatchObject([
      { type: "paragraph" },
      { type: "list", ordered: false, items: [[text("one")], [text("two")]] },
    ]);
    const numbers = applyList({ value: "- a\n- b\n\n- c", start: 0, end: 12 }, true);
    expect(numbers.value).toBe("1. a\n2. b\n\n3. c");
    const empty = applyList({ value: "Hello\n", start: 6, end: 6 }, false);
    expect(empty).toMatchObject({ value: "Hello\n- ", start: 8 });
    // A selection that ends just after a line break leaves the next line alone.
    expect(applyList({ value: "a\nb", start: 0, end: 2 }, false).value).toBe("- a\nb");
  });

  it("Link writes an address the server keeps, with the text escaped", () => {
    const edit = insertLink(
      { value: "See ", start: 4, end: 4 },
      "the [help] page",
      "https://example.com/a_(b)",
    );
    expect(edit.value).toBe("See [the \\[help\\] page](https://example.com/a_%28b%29)");
    expect(firstParagraph(edit.value)[1]).toEqual({
      type: "link",
      href: "https://example.com/a_%28b%29",
      children: [text("the [help] page")],
    });
    expect(insertLink({ value: "", start: 0, end: 0 }, "", "mailto:emma@example.com").value).toBe(
      "[emma@example.com](mailto:emma@example.com)",
    );
    expect(escapeLinkText(" two\nlines ")).toBe("two lines");
  });

  it("takes only https: and mailto: addresses for a link, like the server", () => {
    expect(linkAddress("https://example.com/x")).toBe("https://example.com/x");
    expect(linkAddress("etviafidei.com/prayers")).toBe("https://etviafidei.com/prayers");
    expect(linkAddress("emma@example.com")).toBe("mailto:emma@example.com");
    for (const bad of [
      "",
      "javascript:alert(1)",
      "data:text/html,hi",
      "http://example.com",
      "https://name:word@example.com",
      "mailto:a@b.com?cc=c@d.com",
      "ftp://x.org",
    ]) {
      expect(linkAddress(bad), bad).toBeNull();
    }
  });
});

const file = (id: string): AttachmentProp => ({
  id,
  filename: `${id}.png`,
  contentType: "image/png",
  size: 10,
  url: `/api/admin/support/attachments/${id}`,
});

describe("what is unsaved", () => {
  it("is each kind whose text differs from what the server holds", () => {
    const none = { reply: "", note: "" };
    expect(unsavedKinds(none, none)).toEqual([]);
    expect(unsavedKinds({ reply: "Hello", note: "" }, none)).toEqual(["reply"]);
    // A saved draft is not unsaved; clearing one is a change too.
    expect(unsavedKinds({ reply: "Hello", note: "x" }, { reply: "Hello", note: "" })).toEqual([
      "note",
    ]);
    expect(unsavedKinds(none, { reply: "an old draft", note: "" })).toEqual(["reply"]);
  });

  it("joins uploaded files onto the list as it is now, each once", () => {
    const [a, b, c] = ["a", "b", "c"].map(file) as [AttachmentProp, AttachmentProp, AttachmentProp];
    expect(withFiles([a, b], [b, c, c])).toEqual([a, b, c]);
    // A file taken off while another uploaded stays off: the list is the current one.
    expect(withFiles([b], [c])).toEqual([b, c]);
  });
});

describe("leaving through a link", () => {
  const here = {
    href: "https://etviafidei.com/admin/support/V12",
    origin: "https://etviafidei.com",
  };
  const click = (
    href: string | null,
    options: Partial<ClickLike> & { attrs?: Record<string, string> } = {},
  ): ClickLike => {
    const attrs: Record<string, string> = { ...(href === null ? {} : { href }), ...options.attrs };
    const anchor = {
      getAttribute: (name: string) => attrs[name] ?? null,
      hasAttribute: (name: string) => name in attrs,
    };
    return {
      defaultPrevented: false,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      target: {
        closest: () => (href === null ? null : anchor),
      } as unknown as EventTarget,
      ...options,
    };
  };

  it("is a plain click on a link to another page of this site", () => {
    for (const href of [
      "/admin",
      "/admin/support/mine",
      "https://etviafidei.com/admin/accounts/abc",
      "/admin/support/V12?done=status",
    ]) {
      expect(leavesThroughLink(click(href), here), href).toBe(true);
    }
  });

  it("is not a jump within the page, another site, a new tab, a download, or a click already handled", () => {
    for (const stays of [
      click("#conversation"),
      click("/admin/support/V12#composer"),
      click("https://example.com/"),
      click("/admin", { attrs: { target: "_blank" } }),
      click("/api/admin/support/attachments/x", { attrs: { download: "" } }),
      click("/admin", { metaKey: true }),
      click("/admin", { ctrlKey: true }),
      click("/admin", { shiftKey: true }),
      click("/admin", { button: 1 }),
      click("/admin", { defaultPrevented: true }),
      click(null),
      { ...click("/admin"), target: null },
    ]) {
      expect(leavesThroughLink(stays, here)).toBe(false);
    }
  });
});

const answered = (status: number, data: Record<string, unknown> | null): DeskReply => ({
  ok: status < 400,
  status,
  data,
});

describe("the key of one press", () => {
  it("is kept only when the desk may have acted without saying so", () => {
    expect(keepsRequestKey(null)).toBe(true);
    expect(keepsRequestKey(answered(502, null))).toBe(true);
    expect(keepsRequestKey(answered(500, { ok: false, code: "failed" }))).toBe(true);
    // Something in front of the desk answered with a page of its own.
    expect(keepsRequestKey(answered(200, null))).toBe(true);
    expect(keepsRequestKey(answered(200, { ok: true, done: "replied" }))).toBe(false);
    expect(keepsRequestKey(answered(409, { ok: false, code: "sent_before" }))).toBe(false);
  });

  it("is a uuid, also where the browser cannot make one itself", () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(mintRequestKey()).toMatch(uuid);
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => bytes.fill(255),
    });
    expect(mintRequestKey()).toMatch(uuid);
  });
  afterEach(() => vi.unstubAllGlobals());
});

describe("what the desk answered", () => {
  it("is said in the desk's own sentence, or one for the status, never a bare word", () => {
    expect(failureSentence(null)).toMatch(/^No connection, so nothing was done\./);
    expect(failureSentence(answered(409, { code: "in_spam", error: SUPPORT_ERRORS.in_spam }))).toBe(
      SUPPORT_ERRORS.in_spam,
    );
    // The console's gate answers before the desk does, in words for programs.
    expect(failureSentence(answered(401, { ok: false, error: "unauthorized" }))).toBe(
      "Your admin session has ended. Sign in again.",
    );
    expect(failureSentence(answered(403, { error: "forbidden" }))).toBe(SUPPORT_ERRORS.forbidden);
    expect(failureSentence(answered(500, null))).toBe(SUPPORT_ERRORS.failed);
    expect(statedRefusal({ error: "unauthorized" })).toBeNull();
    expect(statedRefusal({ code: "x", error: "" })).toBeNull();
    expect(statedRefusal(null)).toBeNull();
  });

  it("keeps only well-formed files from an upload's answer", () => {
    const good = file("a");
    const answer = answered(200, {
      attachments: [good, null, "x", { ...good, id: 1 }, { ...good, size: Number.NaN }],
    });
    expect(attachmentsOf(answer)).toEqual([good]);
    expect(attachmentsOf(answered(200, { attachments: "x" }))).toEqual([]);
  });

  it("is asked about a ticket by its id, whatever is in it", () => {
    expect(ticketApi("tkt 1/../x", "/reply")).toBe(
      "/api/admin/support/tickets/tkt%201%2F..%2Fx/reply",
    );
  });
});

describe("what one part of the page tells another", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("arrives when it is well formed, and is dropped when it is not", () => {
    const page = new EventTarget();
    vi.stubGlobal("window", page);
    const heard: DeskEvent[] = [];
    const stop = onDesk((event) => heard.push(event));
    emitDesk({ type: "open", target: "s" });
    emitDesk({ type: "outcome", message: "Note added.", tone: "status", focus: true });
    for (const detail of [
      { type: "open", target: "x" },
      { type: "outcome", message: 1, tone: "status" },
      "changed",
      null,
    ]) {
      page.dispatchEvent(new CustomEvent("viafidei:support-ticket", { detail }));
    }
    stop();
    emitDesk({ type: "changed" });
    expect(heard).toEqual([
      { type: "open", target: "s" },
      { type: "outcome", message: "Note added.", tone: "status", focus: true },
    ]);
  });
});
