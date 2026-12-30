/**
 * @vitest-environment jsdom
 */
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const place = { path: "/admin/support", query: "" };
vi.mock("next/navigation", () => ({
  usePathname: () => place.path,
  useSearchParams: () => new URLSearchParams(place.query),
}));

import { MixedTable } from "@/components/admin/support/shell/MixedTable";
import { SupportFrame } from "@/components/admin/support/shell/SupportFrame";
import {
  SupportListBody,
  type SupportListBodyProps,
} from "@/components/admin/support/shell/SupportListBody";
import { mixedRow } from "@/components/admin/support/shell/model";
import type { TicketRow } from "@/lib/support/lists";
import { pageWindow } from "@/lib/support/pagination";

/** The Support area around a ticket: its sidebar, its lists, the search and Availability. */

const NOW = new Date("2026-12-29T15:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const row = (over: Partial<TicketRow> = {}): TicketRow => ({
  id: "t12",
  label: "#V12",
  href: "/admin/support/V12",
  subject: "I cannot find the Litany",
  preview: "Where is the Litany of the Saints?",
  customerName: "Emma Dawson",
  contact: "emma@example.com",
  member: true,
  source: "ios",
  sourceLabel: "The iPhone app",
  status: "active",
  statusLabel: "Active",
  assignee: { key: "adm_marcus", name: "Marcus Bryan" },
  lastActivityAt: ago(120),
  waitingSince: ago(60 * 26),
  createdAt: ago(60 * 26),
  closedAt: null,
  spamAt: null,
  ...over,
});

const list = (over: Partial<SupportListBodyProps> = {}) => {
  const rows = [
    row(),
    row({
      id: "t13",
      label: "#V13",
      href: "/admin/support/V13",
      subject: "<b>Hello</b>",
      preview: "",
      customerName: "Thomas Reed",
      member: false,
      source: "email",
      status: "escalated",
      statusLabel: "Escalated",
      assignee: null,
      waitingSince: null,
    }),
  ];
  return render(
    <SupportListBody
      list="queue"
      data={{ list: "queue", rows, window: null, total: 2, truncated: false }}
      notice={null}
      problem={null}
      outcome={null}
      actorKey="adm_marcus"
      now={NOW}
      {...over}
    />,
  );
};

const fetched = vi.fn();
const answer = (data: Record<string, unknown>, status = 200) =>
  fetched.mockResolvedValueOnce(new Response(JSON.stringify(data), { status }));

beforeEach(() => {
  place.path = "/admin/support";
  place.query = "";
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
});

const frame = (over: Partial<Parameters<typeof SupportFrame>[0]> = {}) =>
  render(
    <SupportFrame
      counts={{ queue: 3, mine: 1, escalated: 0 }}
      canSetAvailability
      available
      {...over}
    >
      <h1>Queue</h1>
    </SupportFrame>,
  );

describe("the Support sidebar", () => {
  it("is a navigation of its own: the way back, then the six lists, with their counts in words", () => {
    frame();
    const nav = screen.getByRole("navigation", { name: "Support" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/admin",
      "/admin/support",
      "/admin/support/mine",
      "/admin/support/escalated",
      "/admin/support/closed",
      "/admin/support/history",
      "/admin/support/spam",
    ]);
    expect(within(nav).getByRole("link", { name: "Back to admin" })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(within(nav).getByRole("link", { name: /^Queue ?, 3 tickets$/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: /^Mine ?, 1 ticket$/ })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: /^Escalated ?, 0 tickets$/ })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Spam" })).toBeInTheDocument();
  });

  it("says no count it could not read, and marks no list on a ticket's page", () => {
    place.path = "/admin/support/V12";
    frame({ counts: null });
    expect(screen.getByRole("link", { name: "Queue" })).not.toHaveAttribute("aria-current");
    expect(document.querySelectorAll("[aria-current]")).toHaveLength(0);
  });
});

describe("Availability", () => {
  it("moves when the desk says it moved, and says so once", async () => {
    frame();
    const toggle = screen.getByRole("switch", { name: "Availability" });
    expect(toggle).toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/new tickets/i);
    answer({ ok: true, done: "unavailable", available: false });
    await userEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveFocus();
    expect(fetched).toHaveBeenCalledWith(
      "/api/admin/support/availability",
      expect.objectContaining({ body: JSON.stringify({ available: false }) }),
    );
    const said = "Availability is off: no new tickets will be assigned to you.";
    expect(screen.getAllByText(said)).toHaveLength(1);
    expect(screen.getByText(said)).toHaveAttribute("role", "status");
  });

  it("stays as it is when the desk refuses, and says why", async () => {
    frame({ available: false });
    fetched.mockRejectedValueOnce(new TypeError("offline"));
    await userEvent.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(screen.getByText(/not changed|nothing was/i)).toHaveAttribute("role", "alert");
  });

  it("is a plain form without JavaScript, back to the page it was on", () => {
    place.path = "/admin/support/closed";
    place.query = "page=2";
    frame();
    const form = screen.getByRole("switch").closest("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("action", "/api/admin/support/availability");
    expect(Object.fromEntries(new FormData(form))).toEqual({
      available: "false",
      return: "/admin/support/closed?page=2",
    });
  });

  it("is not drawn for a role without it, and says so when it could not be read", () => {
    const { unmount } = frame({ canSetAvailability: false });
    expect(screen.queryByRole("switch")).toBeNull();
    unmount();
    frame({ available: null });
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText(/Availability could not be read/)).toBeInTheDocument();
  });
});

describe("a list", () => {
  it("is one heading and one table, captioned, with every ticket the header of its row", async () => {
    const { container } = list();
    expect(screen.getByRole("heading", { level: 1, name: "Queue" })).toBeInTheDocument();
    const table = screen.getByRole("table", {
      name: "Queue: 2 tickets, oldest waiting first.",
    });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((head) => head.textContent),
    ).toEqual([
      "Ticket",
      "From",
      "Latest message",
      "Status",
      "Assigned to",
      "Last activity",
      "Waiting since",
    ]);
    const [, emma, thomas] = within(table).getAllByRole("row") as [
      Element,
      HTMLElement,
      HTMLElement,
    ];
    const link = within(emma).getByRole("link", { name: "Ticket V12: I cannot find the Litany" });
    expect(link).toHaveAttribute("href", "/admin/support/V12");
    expect(link.closest("th")).toHaveAttribute("scope", "row");
    expect(
      within(emma)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual([
      "Emma Dawson, Member, from the iPhone app",
      "Where is the Litany of the Saints?",
      "Active",
      "You",
      "2 hours ago",
      "1 day ago",
    ]);
    expect(
      within(thomas)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual([
      "Thomas Reed, By email",
      "No text",
      "Escalated",
      "Unassigned",
      "2 hours ago",
      "Not waiting",
    ]);
    // What a person typed is text, never markup.
    expect(thomas.querySelector("b")).toBeNull();
    expect(await axe(container)).toMatchObject({ violations: [] });
  });

  it("says one plain sentence when it is empty, or could not be read", () => {
    const { unmount } = list({
      data: { list: "queue", rows: [], window: null, total: 0, truncated: false },
    });
    expect(screen.getByText("No Active tickets in the Queue.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    unmount();
    list({ data: null, problem: "The tickets could not be read just now." });
    expect(screen.getByText("The tickets could not be read just now.")).toBeInTheDocument();
  });

  it("has its pages in a navigation, the open one current and an arrow with nowhere to go dimmed", () => {
    const data = { rows: [row({ closedAt: ago(5) })], total: 134, truncated: false };
    list({
      list: "closed",
      data: { list: "closed", window: pageWindow(2, 134), ...data },
    });
    expect(
      screen.getByRole("table", {
        name: "Closed: 134 tickets, most recently closed first. Page 2 of 7.",
      }),
    ).toBeInTheDocument();
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).getByRole("button", { name: "Previous pages" })).toBeDisabled();
    const current = pages.querySelectorAll("[aria-current=page]");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("2");
    expect(within(pages).getByRole("link", { name: /^Next pages/ })).toHaveAttribute(
      "href",
      "/admin/support/closed?page=6",
    );
  });

  it("lands on what a plain form did, which is said once and not as a live region", () => {
    list({ outcome: { role: "status", message: "Availability is off." } });
    const said = screen.getByText("Availability is off.");
    expect(said).toHaveFocus();
    expect(said.closest("[role=status], [role=alert], [aria-live]")).toBeNull();
  });

  it("names the latest ticket given to them, in Mine alone", () => {
    const notice = {
      ticketId: "t12",
      label: "#V12",
      href: "/admin/support/V12",
      subject: "I cannot find the Litany",
      assignedByName: "Grace Okafor",
      automatic: false,
      assignedAt: ago(30),
    };
    const { unmount } = list({ list: "mine", notice });
    const line = screen.getByText(/^Most recently assigned to you by Grace Okafor/);
    expect(within(line).getByRole("link")).toHaveAccessibleName(
      "Ticket V12: I cannot find the Litany",
    );
    unmount();
    list({ list: "queue", notice });
    expect(screen.queryByText(/^Most recently assigned/)).toBeNull();
  });
});

describe("Spam", () => {
  it("says when each ticket was moved there", async () => {
    const spam = row({
      label: "#S1",
      href: "/admin/support/S1",
      number: null,
      statusLabel: "Spam",
      spamAt: ago(60),
    } as Partial<TicketRow>);
    const { container } = render(
      <main>
        <h1>Spam</h1>
        <MixedTable rows={[mixedRow(spam, NOW)]} caption="Spam: 1 ticket" spam />
      </main>,
    );
    const table = screen.getByRole("table", { name: "Spam: 1 ticket" });
    expect(within(table).getAllByRole("columnheader").at(-1)).toHaveTextContent("Moved to Spam");
    expect(within(table).getAllByRole("cell").at(-1)).toHaveTextContent("1 hour ago");
    expect(within(table).queryByRole("columnheader", { name: "State" })).toBeNull();
    expect(await axe(container)).toMatchObject({ violations: [] });
  });
});

describe("the search", () => {
  const found = {
    ok: true,
    message: "1 ticket found.",
    tickets: [mixedRow(row(), NOW)],
  };

  it("opens on its field, says how many it found, and lists them on the page", async () => {
    frame();
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "Search tickets" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);
    const field = screen.getByRole("textbox", { name: /^Search tickets by name, email address/ });
    expect(field).toHaveFocus();
    answer(found);
    await user.keyboard("emma{Enter}");
    expect(await screen.findByText("1 ticket found.")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Tickets found" })).toBeInTheDocument();
    // In the body of a POST, never in an address.
    const [address, options] = fetched.mock.calls[0]!;
    expect(address).toBe("/api/admin/support/search");
    expect(options).toMatchObject({ method: "POST", body: JSON.stringify({ q: "emma" }) });

    await user.keyboard("{Escape}");
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("table", { name: "Tickets found" })).toBeNull();
  });

  it("asks for words before it goes anywhere, and says it again when pressed again", async () => {
    frame();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Search tickets" }));
    await user.keyboard("{Enter}");
    const first = screen.getByText(/^Type a name, an email address/);
    await user.keyboard("{Enter}");
    // Drawn afresh, which is what makes a screen reader say it a second time.
    expect(screen.getByText(/^Type a name, an email address/)).not.toBe(first);
    expect(fetched).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription(/^Type a name/);
  });

  it("lets an answer go that arrives after a newer search", async () => {
    frame();
    const user = userEvent.setup();
    let slow: (value: Response) => void = () => undefined;
    fetched.mockReturnValueOnce(new Promise<Response>((resolve) => (slow = resolve)));
    await user.click(screen.getByRole("button", { name: "Search tickets" }));
    await user.keyboard("tho{Enter}");
    answer(found);
    await user.keyboard("mas{Enter}");
    await screen.findByText("1 ticket found.");
    await act(async () =>
      slow(new Response(JSON.stringify({ ok: true, message: "9 tickets found.", tickets: [] }))),
    );
    expect(screen.queryByText("9 tickets found.")).toBeNull();
  });
});
