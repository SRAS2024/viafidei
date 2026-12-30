/**
 * @vitest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));
const refreshed = vi.fn();
vi.mock("@/components/admin/console-refresh", async (original) => ({
  ...(await original<object>()),
  refreshConsole: (...args: unknown[]) => refreshed(...args),
}));

import { TicketComposer } from "@/components/admin/support/ticket/Composer";
import { announce, emitDesk } from "@/components/admin/support/ticket/desk-events";
import { DeskOutcome } from "@/components/admin/support/ticket/DeskOutcome";
import { TicketPills } from "@/components/admin/support/ticket/Pills";
import { SINGLE_KEYS_STORAGE, ShortcutList } from "@/components/admin/support/ticket/Shortcuts";
import { PersonSidebar, type PersonSidebarProps } from "@/components/admin/support/ticket/Sidebar";
import { SpamControl } from "@/components/admin/support/ticket/SpamControl";
import { TicketThread } from "@/components/admin/support/ticket/Thread";
import { TicketHotkeys } from "@/components/admin/support/ticket/TicketHotkeys";
import { parseMarkup, plainTextBlocks } from "@/lib/support/markup";
import { SUPPORT_ERRORS } from "@/lib/support/outcomes";
import type { ThreadItemView } from "@/lib/support/thread";

/** One ticket's page, worked as its admin works it: by keyboard, and by what is said. */

const NOW = new Date("2026-12-29T15:00:00Z");
const AT = new Date("2026-12-28T20:14:00Z");
const TICKET = "tkt_emma";
const API = `/api/admin/support/tickets/${TICKET}`;

const fetched = vi.fn();
const answer = (data: Record<string, unknown>, status = 200) =>
  fetched.mockResolvedValueOnce(new Response(JSON.stringify(data), { status }));
const refuse = (code: keyof typeof SUPPORT_ERRORS, status = 409) =>
  answer({ ok: false, code, error: SUPPORT_ERRORS[code] }, status);
const asked = (call = -1) => {
  const [address, options] = fetched.mock.calls.at(call)!;
  return { address, body: JSON.parse(options.body ?? "null"), options };
};

beforeEach(() => {
  fetched.mockReset();
  refreshed.mockReset();
  vi.stubGlobal("fetch", fetched);
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom draws a <dialog> but cannot open one. A browser says it closed a moment afterwards.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    setTimeout(() => act(() => void this.dispatchEvent(new Event("close"))));
  };
});
afterEach(() => vi.unstubAllGlobals());

const none = { reply: null, note: null };
const desk = (drafts: Parameters<typeof TicketComposer>[0]["drafts"] = none) =>
  render(
    <main>
      <TicketHotkeys />
      <h1>Ticket #V12: The Litany</h1>
      <TicketPills
        ticketId={TICKET}
        status="active"
        assignee={null}
        admins={[
          { id: "super", name: "Super Admin" },
          { id: "adm_grace", name: "Grace Okafor" },
          { id: "adm_marcus", name: "Marcus Bryan" },
        ]}
        canChange
      />
      <ShortcutList />
      <DeskOutcome initial={null} />
      <TicketComposer ticketId={TICKET} personName="Emma Dawson" drafts={drafts} />
    </main>,
  );
/** The two lines that are heard while the focus stays where it is. */
const statusLine = () => document.querySelector<HTMLElement>(".ticket-outcome [role=status]")!;
const alertLine = () => document.querySelector<HTMLElement>(".ticket-outcome [role=alert]")!;
/** What the focus lands on when the control that acted has gone: read by that, so never live too. */
async function landedOn(words: string | RegExp): Promise<HTMLElement> {
  const line = await screen.findByText(words);
  await waitFor(() => expect(line).toHaveFocus());
  expect(line.closest("[role=status], [role=alert], [aria-live]")).toBeNull();
  expect(statusLine()).toBeEmptyDOMElement();
  expect(alertLine()).toBeEmptyDOMElement();
  return line;
}

describe("the status and Assign pills", () => {
  it("change by keyboard alone, and say what happened in the desk's words", async () => {
    desk();
    const user = userEvent.setup();
    await user.keyboard("s");
    const field = screen.getByRole("combobox", { name: "Set the status" });
    expect(field).toHaveFocus();
    await user.keyboard("e");
    const option = screen.getByRole("option", { name: "Escalated" });
    expect(option).toHaveAttribute("aria-selected", "true");
    expect(field).toHaveAttribute("aria-activedescendant", option.id);
    answer({
      ok: true,
      done: "status",
      message: "Status changed to Escalated.",
      status: "escalated",
    });
    await user.keyboard("{Enter}");
    expect(asked()).toMatchObject({ address: `${API}/status`, body: { status: "escalated" } });
    const pill = screen.getByRole("button", { name: "Status: Escalated" });
    expect(pill).toHaveFocus();
    expect(statusLine()).toHaveTextContent("Status changed to Escalated.");
    expect(refreshed).toHaveBeenCalledTimes(1);

    await user.keyboard("a");
    await user.keyboard("bry");
    answer({
      ok: true,
      done: "assigned",
      message: "Assigned to Marcus Bryan.",
      assignee: { id: "adm_marcus", name: "Marcus Bryan" },
    });
    await user.keyboard("{Enter}");
    expect(asked()).toMatchObject({ address: `${API}/assign`, body: { assignee: "adm_marcus" } });
    expect(screen.getByRole("button", { name: "Assign: Marcus Bryan" })).toHaveFocus();
    expect(statusLine()).toHaveTextContent("Assigned to Marcus Bryan.");
  });

  it("do nothing when no choice matches, and Escape goes back to the pill", async () => {
    desk();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Status: Active" }));
    await user.keyboard("x{Enter}");
    expect(screen.getByText("No status starts with that.")).toHaveAttribute("role", "status");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("button", { name: "Status: Active" })).toHaveFocus();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("keep the old status when the desk refuses, and say why", async () => {
    desk();
    const user = userEvent.setup();
    await user.keyboard("sc");
    refuse("in_spam");
    await user.keyboard("{Enter}");
    expect(alertLine()).toHaveTextContent(SUPPORT_ERRORS.in_spam);
    expect(screen.getByRole("button", { name: "Status: Active" })).toBeInTheDocument();
  });

  it("are words, not buttons, on a ticket that cannot be changed", () => {
    render(
      <TicketPills
        ticketId={TICKET}
        status="closed"
        assignee={null}
        admins={[]}
        canChange={false}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Assign: Unassigned")).toBeInTheDocument();
  });
});

describe("the letters", () => {
  it("do nothing once they are turned off, and never while something is being written", async () => {
    desk();
    const user = userEvent.setup();
    await user.keyboard("r");
    await user.keyboard("as in prayer");
    expect(screen.getByRole("textbox", { name: "Reply to Emma Dawson" })).toHaveValue(
      "as in prayer",
    );
    answer({ ok: true, done: "draft_saved" });
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await user.click(screen.getByRole("checkbox", { name: "Use single-letter shortcuts" }));
    expect(window.localStorage.getItem(SINGLE_KEYS_STORAGE)).toBe("off");
    (document.activeElement as HTMLElement).blur();
    await user.keyboard("rsan");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

describe("a reply", () => {
  const write = async (words: string) => {
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reply" }));
    await user.keyboard(words);
    return user;
  };
  const send = () => screen.getByRole("button", { name: "Send" });

  it("goes to the ticket by its id, and the focus lands on what became of it", async () => {
    desk();
    const user = await write("It is under Litanies.");
    answer({
      ok: true,
      done: "replied",
      itemId: "i1",
      recipient: "e•••@example.com",
      status: "closed",
      statusChanged: true,
    });
    await user.click(send());
    const { address, body } = asked();
    expect(address).toBe(`${API}/reply`);
    expect(body).toEqual({
      body: "It is under Litanies.",
      requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    await landedOn("Reply sent to e•••@example.com. The ticket is now Closed.");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(refreshed).toHaveBeenCalledTimes(1);
  });

  it("whose answer was lost keeps its words and its key; a stated refusal frees the key", async () => {
    desk();
    const user = await write("It is under Litanies.");
    fetched.mockRejectedValueOnce(new TypeError("offline"));
    await user.click(send());
    const problem = screen.getByText(/^No connection, so nothing was done/);
    expect(problem).toHaveAttribute("role", "alert");
    const box = screen.getByRole("textbox");
    expect(box).toHaveValue("It is under Litanies.");
    expect(box).toHaveAccessibleDescription(/No connection/);
    const first = asked().body.requestKey;
    refuse("sent_before");
    await user.click(send());
    expect(asked().body.requestKey).toBe(first);
    expect(screen.getByText(SUPPORT_ERRORS.sent_before)).toBeInTheDocument();
    answer({ ok: true, done: "replied", status: "closed" });
    await user.click(send());
    expect(asked().body.requestKey).not.toBe(first);
  });

  it("is sent once however fast Send is pressed, and not at all while it is empty", async () => {
    desk();
    const user = await write(" ");
    expect(send()).toHaveAttribute("aria-disabled", "true");
    await user.click(send());
    expect(fetched).not.toHaveBeenCalled();
    await user.type(screen.getByRole("textbox"), "Hello");
    let arrive: (value: Response) => void = () => undefined;
    fetched.mockReturnValueOnce(new Promise<Response>((resolve) => (arrive = resolve)));
    const button = send();
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveTextContent("Sending…"));
    fireEvent.click(button);
    expect(fetched).toHaveBeenCalledTimes(1);
    // Nothing more goes into a box that closes when the reply has gone.
    await user.type(screen.getByRole("textbox"), " and more");
    await user.click(screen.getByRole("button", { name: "Bold" }));
    expect(screen.getByRole("textbox")).toHaveValue(" Hello");
    await act(async () => arrive(new Response(JSON.stringify({ ok: true, done: "replied" }))));
  });

  it("that was not emailed is an alert with Send again beside it, until it goes", async () => {
    desk();
    const user = await write("Here.");
    const kept = { ok: true, done: "reply_saved_not_sent", itemId: "i1", status: "active" };
    answer(kept);
    await user.click(send());
    const line = await landedOn(/^The reply was saved but could not be emailed/);
    // It counts as unsaved work, so the page is never loaded again over it.
    expect(line.parentElement).toHaveAttribute("data-unsaved");
    refuse("rate", 429);
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(asked().address).toBe(`${API}/replies/i1/retry`);
    await landedOn(SUPPORT_ERRORS.rate);
    answer({ ok: true, done: "replied", status: "closed", statusChanged: true });
    await user.click(screen.getByRole("button", { name: "Send again" }));
    await landedOn("Reply sent. The ticket is now Closed.");
    expect(screen.queryByRole("button", { name: "Send again" })).toBeNull();
  });
});

describe("a draft", () => {
  const draft = { reply: { body: "Dear Emma,", attachments: [] }, note: null };

  it("is said to be there, continued at its end, and saved with the focus back on Reply", async () => {
    desk(draft);
    const user = userEvent.setup();
    const reply = screen.getByRole("button", { name: "Reply" });
    expect(reply).toHaveAccessibleDescription("You have a saved reply draft.");
    await user.click(reply);
    await user.keyboard(" look under Litanies.");
    expect(screen.getByRole("textbox")).toHaveValue("Dear Emma, look under Litanies.");
    answer({ ok: true, done: "draft_saved" });
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(asked().body).toEqual({
      kind: "reply",
      action: "save",
      body: "Dear Emma, look under Litanies.",
    });
    expect(screen.getByRole("button", { name: "Reply" })).toHaveFocus();
    expect(statusLine()).toHaveTextContent("Reply draft saved.");
  });

  it("with nothing left in it is not spoken of", () => {
    desk({ reply: { body: " ", attachments: [] }, note: { body: "Ask Marcus.", attachments: [] } });
    expect(screen.getByRole("button", { name: "Reply" })).not.toHaveAccessibleDescription();
    expect(screen.queryByText("You have a saved reply draft.")).toBeNull();
    expect(screen.getByRole("button", { name: "Add note" })).toHaveAccessibleDescription(
      "You have a saved note draft.",
    );
  });

  it("is thrown away only when that is confirmed", async () => {
    desk(draft);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reply" }));
    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    const question = screen.getByRole("group", { name: /^Discard this draft\?/ });
    expect(question.querySelector("p")).toHaveFocus();
    await user.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(fetched).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    answer({ ok: true, done: "draft_discarded" });
    await user.click(
      within(screen.getByRole("group", { name: /^Discard/ })).getByRole("button", {
        name: "Discard draft",
      }),
    );
    expect(asked().body).toEqual({ kind: "reply", action: "discard" });
    expect(statusLine()).toHaveTextContent("Draft discarded.");
    expect(screen.getByRole("button", { name: "Reply" })).toHaveFocus();
    expect(screen.queryByText("You have a saved reply draft.")).toBeNull();
  });

  it("is kept by itself when the page goes away with something typed", async () => {
    desk();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await user.keyboard("Ask about the app");
    answer({ ok: true, done: "draft_saved" });
    await act(async () => window.dispatchEvent(new Event("pagehide")));
    expect(asked()).toMatchObject({
      address: `${API}/draft`,
      body: { kind: "note", action: "save", body: "Ask about the app" },
      options: { keepalive: true },
    });
  });
});

describe("the formatting toolbar", () => {
  it("is one stop with the arrow keys inside it, and writes into the message", async () => {
    desk({ reply: { body: "", attachments: [] }, note: null });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reply" }));
    const toolbar = screen.getByRole("toolbar", { name: "Formatting" });
    const tools = within(toolbar).getAllByRole("button");
    expect(tools.map((tool) => tool.textContent)).toEqual([
      "Bold",
      "Italic",
      "Bulleted list",
      "Numbered list",
      "Link",
      "Attach",
    ]);
    expect(tools.filter((tool) => tool.tabIndex === 0)).toHaveLength(1);
    act(() => tools[0]!.focus());
    await user.keyboard("{ArrowLeft}");
    expect(tools[5]).toHaveFocus();
    await user.keyboard("{ArrowRight}{Enter}");
    const box = screen.getByRole<HTMLTextAreaElement>("textbox");
    expect(box).toHaveValue("**bold text**");
    expect(box).toHaveFocus();
    expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe("bold text");
  });

  it("asks a link for its address, and refuses one that cannot be a link", async () => {
    desk();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reply" }));
    await user.click(screen.getByRole("button", { name: "Link" }));
    const dialog = screen.getByRole("dialog", { name: "Add a link" });
    await user.type(within(dialog).getByRole("textbox", { name: "Link text" }), "the Litany");
    const address = within(dialog).getByRole("textbox", { name: "Address" });
    await user.type(address, "javascript:alert(1)");
    await user.click(within(dialog).getByRole("button", { name: "Add link" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("That address cannot be a link.");
    expect(address).toHaveAccessibleDescription(/cannot be a link/);
    await user.clear(address);
    await user.type(address, "etviafidei.com/prayers");
    await user.click(within(dialog).getByRole("button", { name: "Add link" }));
    const box = screen.getByRole("textbox", { name: "Reply to Emma Dawson" });
    expect(box).toHaveValue("[the Litany](https://etviafidei.com/prayers)");
    expect(box).toHaveFocus();
  });
});

describe("the files of a reply", () => {
  /** An upload's request, answered by hand. */
  class Upload {
    static last: Upload;
    upload: { onprogress?: (event: unknown) => void } = {};
    status = 0;
    responseText = "";
    onload = () => undefined as void;
    form: FormData | null = null;
    address = "";
    open(_method: string, address: string) {
      this.address = address;
    }
    setRequestHeader() {}
    send(form: FormData) {
      this.form = form;
      Upload.last = this;
    }
    answer(status: number, data: Record<string, unknown>) {
      this.status = status;
      this.responseText = JSON.stringify(data);
      this.onload();
    }
  }
  const stored = (id: string, filename: string) => ({
    id,
    filename,
    contentType: "image/png",
    size: 2048,
    url: `/api/admin/support/attachments/${id}`,
  });
  const open = async () => {
    vi.stubGlobal("XMLHttpRequest", Upload);
    desk();
    const user = userEvent.setup({ applyAccept: false });
    await user.click(screen.getByRole("button", { name: "Reply" }));
    await user.click(screen.getByRole("button", { name: "Attach" }));
    return { user, dialog: screen.getByRole("dialog", { name: "Attach files" }) };
  };
  const picker = (dialog: HTMLElement) => within(dialog).getByLabelText("Choose files");

  it("are uploaded one by one, listed, and taken off again with the focus kept", async () => {
    const { user, dialog } = await open();
    expect(picker(dialog)).toHaveAccessibleDescription(/up to 10 MB; at most 5 files/);
    await user.upload(picker(dialog), [new File(["a"], "one.png"), new File(["b"], "two.png")]);
    expect(within(dialog).getByRole("status")).toHaveTextContent("Uploading one.png, 1 of 2.");
    expect(Upload.last.address).toBe(`${API}/attachments`);
    expect(Upload.last.form!.get("kind")).toBe("reply");
    // Nothing can be sent under an upload.
    expect(screen.getByRole("button", { name: "Uploading…", hidden: true })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await act(async () =>
      Upload.last.answer(200, { ok: true, attachments: [stored("f1", "one.png")] }),
    );
    await act(async () =>
      Upload.last.answer(200, { ok: true, attachments: [stored("f2", "two.png")] }),
    );
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "2 files attached. 2 on this reply in all.",
    );
    answer({ ok: true, done: "attachment_removed" });
    await user.click(within(dialog).getByRole("button", { name: "Remove one.png" }));
    expect(asked()).toMatchObject({
      address: "/api/admin/support/attachments/f1",
      options: { method: "DELETE" },
    });
    expect(within(dialog).getByRole("status")).toHaveTextContent("Removed one.png.");
    expect(within(dialog).getByRole("button", { name: "Remove two.png" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    const attach = screen.getByRole("button", { name: /^Attach ?, 1 attached$/ });
    await waitFor(() => expect(attach).toHaveFocus());
    expect(screen.getByText(/^Attached:/)).toHaveTextContent("Attached: two.png (2 KB).");
  });

  it("are taken off once, however fast Remove is pressed", async () => {
    const { user, dialog } = await open();
    await user.upload(picker(dialog), new File(["a"], "one.png"));
    await act(async () =>
      Upload.last.answer(200, { ok: true, attachments: [stored("f1", "one.png")] }),
    );
    let arrive: (value: Response) => void = () => undefined;
    fetched.mockReturnValueOnce(new Promise<Response>((resolve) => (arrive = resolve)));
    const remove = within(dialog).getByRole("button", { name: "Remove one.png" });
    fireEvent.click(remove);
    fireEvent.click(remove);
    expect(fetched).toHaveBeenCalledTimes(1);
    await act(async () => arrive(new Response(JSON.stringify({ ok: true }))));
    expect(within(dialog).getByRole("alert")).toBeEmptyDOMElement();
    expect(picker(dialog)).toHaveFocus();
  });

  it("are refused here when they are too large or a HEIC photo, before anything is uploaded", async () => {
    const { user, dialog } = await open();
    const large = new File(["a"], "film.png");
    Object.defineProperty(large, "size", { value: 10 * 1024 * 1024 + 1 });
    await user.upload(picker(dialog), [large, new File(["b"], "photo.heic")]);
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([`film.png: ${SUPPORT_ERRORS.too_large}`, `photo.heic: ${SUPPORT_ERRORS.heic}`]);
    expect(within(dialog).getByRole("status")).toHaveTextContent("No file was attached.");
  });
});

const item = (over: Partial<ThreadItemView> & Pick<ThreadItemView, "id" | "kind">) =>
  ({
    at: AT,
    author: { key: "adm_marcus", name: "Marcus Bryan" },
    blocks: plainTextBlocks("Hello"),
    text: "Hello",
    event: null,
    edited: null,
    delivery: null,
    recipient: null,
    fromAddress: null,
    attachments: [],
    receivedFiles: [],
    canChange: false,
    canRetry: false,
    ...over,
  }) as ThreadItemView;

const thread = (items: ThreadItemView[], olderLeftOut = 0, canReply = true) =>
  render(
    <main>
      <h1>Ticket #V12</h1>
      <DeskOutcome initial={null} />
      <TicketThread
        ticketId={TICKET}
        contact="emma@example.com"
        items={items}
        olderLeftOut={olderLeftOut}
        canReply={canReply}
        now={NOW}
      />
    </main>,
  );

describe("the conversation", () => {
  const items = [
    item({
      id: "m1",
      kind: "message",
      author: { key: null, name: "Emma Dawson" },
      blocks: plainTextBlocks("<img src=x onerror=alert(1)> **where** is it?"),
      fromAddress: "emma@work.example.com",
      receivedFiles: [{ name: "screen.png", type: "image/png", size: 48 * 1024 }] as never,
    }),
    item({
      id: "e1",
      kind: "event",
      author: { key: null, name: "Via Fidei" },
      event: { kind: "assigned", from: null, to: "Marcus Bryan" },
    }),
    item({
      id: "n1",
      kind: "note",
      blocks: parseMarkup("Look at **Litanies**."),
      text: "Look at **Litanies**.",
      canChange: true,
      edited: { at: AT, byName: "Marcus Bryan" },
    }),
    item({
      id: "r1",
      kind: "reply",
      blocks: parseMarkup("See [the Litany](https://etviafidei.com/prayers)."),
      delivery: { state: "failed", at: AT },
      recipient: "e•••@example.com",
      canRetry: true,
      attachments: [
        {
          id: "f1",
          filename: "guide.pdf",
          contentType: "application/pdf",
          size: 2048,
          url: "/api/admin/support/attachments/f1",
        },
      ] as never,
    }),
  ];

  it("is one list, oldest first, that heading navigation walks", async () => {
    const { container } = thread(items);
    const list = screen.getByRole("list", { name: "Conversation, 3 messages, oldest first" });
    expect(list.children).toHaveLength(4);
    expect(
      within(list)
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent!.replace(/, Dec.*/, "")),
    ).toEqual(["From Emma Dawson", "Note by Marcus Bryan", "Reply from Marcus Bryan"]);
    expect(list.children[1]).toHaveTextContent(/^Assigned to Marcus Bryan automatically, Dec 28/);
    expect(await axe(container)).toMatchObject({ violations: [] });
  });

  it("draws what a person wrote as text, and only their files' names", () => {
    thread(items);
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)> **where** is it?")).toBeInTheDocument();
    const files = screen.getByRole("list", { name: "Files the email had" });
    expect(files).toHaveTextContent("screen.png, 48 KB");
    expect(within(files).queryByRole("link")).toBeNull();
    expect(
      screen.getByText("Emailed from emma@work.example.com. Replies still go to emma@example.com."),
    ).toBeInTheDocument();
  });

  it("links an admin's files to the desk's own route, and opens a reply's link apart", () => {
    thread(items);
    const files = screen.getByRole("list", { name: "Files sent with this reply, 1 file" });
    expect(within(files).getByRole("link", { name: "guide.pdf" })).toHaveAttribute(
      "href",
      "/api/admin/support/attachments/f1",
    );
    const link = screen.getByRole("link", { name: "the Litany (opens in a new tab)" });
    expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
  });

  it("offers Send again for a reply that did not go, only to somebody who may reply", () => {
    const { unmount } = thread(items);
    expect(screen.getByRole("button", { name: "Send again" })).toHaveAccessibleDescription(
      "Not sent to e•••@example.com: the email could not be sent.",
    );
    unmount();
    thread(items, 0, false);
    expect(screen.queryByRole("button", { name: "Send again" })).toBeNull();
  });

  it("says when older items were left out", () => {
    thread(items, 12);
    expect(screen.getByText(/^This conversation is long/)).toHaveTextContent(
      "only its newest 4 items are shown here, and its 12 oldest are not.",
    );
  });
});

describe("a note", () => {
  const note = item({
    id: "n1",
    kind: "note",
    blocks: parseMarkup("Look at **Litanies**."),
    text: "Look at **Litanies**.",
    canChange: true,
  });

  it("has a menu worked by the arrows, that gives the focus back", async () => {
    thread([note]);
    const user = userEvent.setup();
    const dots = screen.getByRole("button", { name: "Note actions" });
    expect(dots).toHaveAccessibleDescription(/^Note by Marcus Bryan, Dec 28/);
    act(() => dots.focus());
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(dots).toHaveFocus();
  });

  it("is edited in place, with the words it was started from", async () => {
    thread([note]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Note actions" }));
    await user.keyboard("{Enter}");
    const box = screen.getByRole("textbox", { name: "Edit note" });
    expect(box).toHaveFocus();
    await user.keyboard(" And at the search.");
    expect(box.closest("form")).toHaveAttribute("data-unsaved");
    refuse("changed");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(asked()).toMatchObject({
      address: `${API}/notes/n1`,
      body: {
        action: "edit",
        body: "Look at **Litanies**. And at the search.",
        was: "Look at **Litanies**.",
      },
    });
    expect(box).toHaveAccessibleDescription(SUPPORT_ERRORS.changed);
    let arrive: (value: Response) => void = () => undefined;
    fetched.mockReturnValueOnce(new Promise<Response>((resolve) => (arrive = resolve)));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(box).toHaveAttribute("readonly");
    await act(async () => arrive(new Response(JSON.stringify({ ok: true, done: "note_edited" }))));
    await landedOn("Note saved.");
  });

  it("is deleted only when that is confirmed", async () => {
    thread([note]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Note actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    const question = screen.getByRole("group", { name: /^Delete this note by Marcus Bryan\?/ });
    expect(question.querySelector("p")).toHaveFocus();
    await user.click(within(question).getByRole("button", { name: "Keep note" }));
    expect(screen.getByRole("button", { name: "Note actions" })).toHaveFocus();
    expect(fetched).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Note actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    answer({ ok: true, done: "note_deleted" });
    await user.click(screen.getByRole("button", { name: "Delete note" }));
    expect(asked().body).toEqual({ action: "delete" });
    await landedOn("Note deleted.");
  });
});

describe("Move to Spam", () => {
  const control = (inSpam = false) =>
    render(
      <main>
        <h1>Ticket #V12</h1>
        <SpamControl
          ticketId={TICKET}
          label="#V12"
          inSpam={inSpam}
          who="emma@example.com"
          asking={false}
        />
        <DeskOutcome initial={null} />
      </main>,
    );

  it("asks first, saying who is blocked and what becomes of the number", async () => {
    control();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Move to Spam" }));
    const dialog = screen.getByRole("alertdialog", { name: "Move #V12 to Spam?" });
    expect(dialog).toHaveAccessibleDescription(
      "Messages from emma@example.com will no longer reach Support. The number V12 becomes free.",
    );
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(fetched).not.toHaveBeenCalled();
  });

  it("says why when the desk refuses, with the focus on it", async () => {
    control();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Move to Spam" }));
    refuse("rate", 429);
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Move to Spam" }),
    );
    expect(asked()).toMatchObject({ address: `${API}/spam`, body: { action: "spam" } });
    await landedOn(SUPPORT_ERRORS.rate);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("on a ticket in Spam is Not spam, a form that works without JavaScript", () => {
    control(true);
    const form = screen.getByRole("button", { name: "Not spam" }).closest("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("action", `${API}/spam`);
    expect(Object.fromEntries(new FormData(form))).toEqual({ action: "unspam" });
  });
});

describe("the line that says what happened", () => {
  it("is drawn afresh for the same sentence twice, so it is said twice", () => {
    render(<DeskOutcome initial={null} />);
    act(() => announce("Note added.", "status"));
    const first = screen.getByText("Note added.");
    act(() => announce("Note added.", "status"));
    expect(screen.getByText("Note added.")).not.toBe(first);
    expect(screen.getAllByText("Note added.")).toHaveLength(1);
  });

  it("keeps the focus when its sentence is replaced by another", () => {
    render(<DeskOutcome initial={null} />);
    act(() => announce("Note added.", "status", { focus: true }));
    expect(screen.getByText("Note added.")).toHaveFocus();
    act(() => announce("1 file attached.", "status"));
    expect(screen.getByText("1 file attached.")).toHaveFocus();
  });

  it("starts on what a plain form did, and says when the page is behind", () => {
    render(<DeskOutcome initial={{ message: "Taken out of Spam.", tone: "status" }} />);
    const line = screen.getByText("Taken out of Spam.");
    expect(line).toHaveFocus();
    act(() => emitDesk({ type: "stale" }));
    expect(statusLine()).toHaveTextContent(
      "This page could not show the latest change. Reload the page to see it.",
    );
    expect(line).toHaveFocus();
  });
});

describe("who wrote", () => {
  const sidebar = (
    over: Partial<PersonSidebarProps["ticket"]["customer"]> = {},
    rest: Partial<PersonSidebarProps> = {},
  ) =>
    render(
      <main>
        <h1>Ticket #V12</h1>
        <PersonSidebar
          name="Emma Dawson"
          ticket={{
            customer: {
              name: "Emma Dawson",
              contact: "emma@example.com",
              memberId: "mem_emma",
              addressMatch: null,
              ...over,
            },
            locale: "es",
            source: "ios",
            sourceLabel: "The iPhone app",
            createdAt: AT,
            assignee: { key: "adm_marcus", name: "Marcus Bryan" },
            assignment: { byName: "Grace Okafor", automatic: false, byYou: false, at: AT },
            assignedToYou: true,
            supportingAdmins: [{ key: "adm_grace", name: "Grace Okafor" }],
          }}
          others={[]}
          latestElsewhere={null}
          canOpenAccount
          now={NOW}
          {...rest}
        />
      </main>,
    );

  it("is one region whose parts each have a heading, with the way to their account", async () => {
    const { container } = sidebar();
    const region = screen.getByRole("region", { name: "Who wrote" });
    expect(
      within(region)
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["Emma Dawson", "Their other tickets", "Supporting Admins", "Assignment"]);
    expect(within(region).getByText("Language").nextSibling).toHaveTextContent("Spanish");
    expect(within(region).getByRole("link", { name: "Open account" })).toHaveAttribute(
      "href",
      "/admin/accounts/mem_emma",
    );
    expect(region).toHaveTextContent("Assigned to you by Grace Okafor, Dec 28");
    expect(await axe(container)).toMatchObject({ violations: [] });
  });

  it("shows nothing of an account an email only claims to be from, but that the address matches", () => {
    sidebar(
      { memberId: null, addressMatch: { memberId: "mem_emma", name: "Emma Dawson" } },
      { others: null },
    );
    expect(
      screen.getByText(
        "The address is the one on the account of Emma Dawson. That is not proof of who wrote.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open account" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Their other tickets" })).toBeNull();
  });

  it("lists the latest five of their other tickets, and says when there are more", () => {
    const others = [30, 29, 28, 27, 26, 25].map((number) => ({
      id: `t${number}`,
      href: `/admin/support/V${number}`,
      label: `#V${number}`,
      subject: "The calendar",
      statusLabel: "Closed",
      lastActivityAt: AT,
    })) as unknown as NonNullable<PersonSidebarProps["others"]>;
    const { unmount } = sidebar({}, { others });
    const links = screen.getAllByRole("link", { name: /^Ticket V\d+: The calendar$/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      [30, 29, 28, 27, 26].map((number) => `/admin/support/V${number}`),
    );
    expect(screen.getByText("Only the latest 5 are listed here.")).toBeInTheDocument();
    unmount();
    sidebar({}, { others: others.slice(0, 5) });
    expect(screen.queryByText(/^Only the latest/)).toBeNull();
  });

  it("has no link to accounts for a role that cannot open them", () => {
    sidebar({}, { canOpenAccount: false });
    expect(screen.queryByRole("link", { name: "Open account" })).toBeNull();
  });
});
