/**
 * @vitest-environment jsdom
 */
/**
 * The forms and tables of the console's Accounts area, as they are heard: every field has a
 * label, a refusal takes the focus and is what the field it is about is described by, and
 * each button in a table says which row it is for. They are plain forms, so what they post is
 * the whole of what they do; the routes are tested on a real database
 * (tests/integration/account-holds.test.ts).
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";

import { DeleteForm } from "@/components/admin/accounts/DeleteForm";
import { HoldForm } from "@/components/admin/accounts/HoldForm";
import { LiftForm } from "@/components/admin/accounts/LiftForm";
import { MemberTable } from "@/components/admin/accounts/MemberTable";
import { OpenSessions } from "@/components/admin/accounts/OpenSessions";
import { Pager } from "@/components/admin/accounts/Pager";
import { ResultsHeading } from "@/components/admin/accounts/ResultsHeading";
import { HOLD_REASONS } from "@/lib/accounts/member-actions";
import type { MemberRow, OpenSession } from "@/lib/accounts/members";
import { problemSentence, type AccountProblem, type Refusal } from "@/lib/accounts/outcomes";

const refused = (code: AccountProblem): Refusal => ({ code, sentence: problemSentence(code)! });
const NOW = new Date("2026-12-29T18:00:00Z");
const emma = { userId: "u1", name: "Emma Dawson" };

const sessions: OpenSession[] = [
  {
    ref: { place: "app", id: "a1" },
    door: "iPhone or iPad app",
    device: "Emma’s iPhone",
    signedInAt: new Date("2026-12-20T18:00:00Z"),
    lastUsedAt: new Date("2026-12-29T17:00:00Z"),
  },
  {
    ref: { place: "website", id: "w1" },
    door: "Website",
    device: "Safari on Mac",
    signedInAt: new Date("2026-12-01T18:00:00Z"),
    lastUsedAt: new Date("2026-12-28T17:00:00Z"),
  },
];

describe("Put on hold", () => {
  it("asks for a reason, a note and a yes, and posts to the account's own route", async () => {
    const { container } = render(<HoldForm {...emma} refusal={null} />);
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("action", "/api/admin/accounts/u1/hold");

    const reason = screen.getByRole("combobox", { name: "Reason" });
    expect(reason).toBeRequired();
    expect(
      within(reason)
        .getAllByRole("option")
        .map((one) => one.textContent),
    ).toEqual(["Choose a reason", ...Object.values(HOLD_REASONS)]);
    const note = screen.getByRole("textbox", { name: /^Note: what happened\./ });
    expect(note).toBeRequired();
    expect(note).toHaveAttribute("minlength", "10");
    const yes = screen.getByRole("checkbox", {
      name: "Yes, put Emma Dawson on hold now. They are signed out at once.",
    });
    expect(yes).toBeRequired();
    expect(yes).not.toBeChecked();
    expect(document.body).toHaveFocus();
    expect((await axe(container)).violations).toEqual([]);
  });

  it.each([
    ["reason", () => screen.getByRole("combobox")],
    ["note", () => screen.getByRole("textbox")],
    ["long", () => screen.getByRole("textbox")],
    ["confirm", () => screen.getByRole("checkbox")],
  ] as const)(
    "says a refused %s with the focus on the words, and marks that field",
    (code, get) => {
      render(<HoldForm {...emma} refusal={refused(code)} />);
      const said = screen.getByText(problemSentence(code)!);
      expect(said).toHaveFocus();
      expect(get()).toHaveAccessibleDescription(problemSentence(code)!);
      expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(1);
      expect(get()).toHaveAttribute("aria-invalid", "true");
      // Focus says it; a live region would say it a second time.
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByRole("status")).toBeNull();
    },
  );
});

describe("Lift the hold", () => {
  it("names the person in the form and the button, so a page of them can be told apart", async () => {
    const { container } = render(
      <>
        <LiftForm {...emma} refusal={null} from="held" />
        <LiftForm userId="u2" name="Marcus Bryan" refusal={refused("note")} from="held" />
      </>,
    );
    expect(screen.getByRole("button", { name: "Lift the hold on Emma Dawson" })).toBeVisible();
    const marcus = screen.getByRole("form", { name: "Lift the hold on Marcus Bryan" });
    expect(marcus).toHaveAttribute("action", "/api/admin/accounts/u2/lift");
    expect(marcus.querySelector('input[name="from"]')).toHaveValue("held");
    expect(within(marcus).getByRole("textbox")).toHaveAccessibleDescription(
      problemSentence("note")!,
    );
    expect((await axe(container)).violations).toEqual([]);
  });
});

describe("Open sessions", () => {
  it("asks why once, before the list, and each button says which session it ends", async () => {
    const { container } = render(
      <OpenSessions {...emma} sessions={sessions} refusal={null} canEnd now={NOW} />,
    );
    const why = screen.getByRole("textbox", { name: /^To end a session, first write why\./ });
    const table = screen.getByRole("table", { name: "Open sessions, the last used first" });
    expect(why.compareDocumentPosition(table)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const end = screen.getByRole("button", {
      name: "End this session on Safari on Mac, Website",
    });
    expect(end).toHaveAttribute("name", "session");
    expect(end).toHaveValue("website:w1");
    expect(screen.getByRole("button", { name: "Sign out everywhere for Emma Dawson" })).toHaveValue(
      "all",
    );
    expect(
      within(table)
        .getAllByRole("rowheader")
        .map((one) => one.textContent),
    ).toEqual(["Emma’s iPhone", "Safari on Mac"]);
    // The door is a column of words.
    expect(within(table).getByRole("columnheader", { name: "On" })).toBeVisible();
    expect(within(table).getByRole("cell", { name: "iPhone or iPad app" })).toBeVisible();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("offers nothing to a reader who may not end them, and says when there are none", () => {
    const { rerender } = render(
      <OpenSessions {...emma} sessions={sessions} refusal={null} canEnd={false} now={NOW} />,
    );
    expect(screen.getByRole("table")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<OpenSessions {...emma} sessions={[]} refusal={null} canEnd now={NOW} />);
    expect(screen.getByText(/^Not signed in anywhere/)).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("Delete account", () => {
  const words =
    "This permanently erases the account and every piece of saved content (journal entries, goals, saved prayers, saints, devotions, parishes, apparitions). This cannot be undone.";

  it("asks the question the old page asked, with the password again", async () => {
    const { container } = render(<DeleteForm {...emma} held={false} refusal={null} />);
    expect(container.querySelector("details")).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText("Delete Emma Dawson"));
    expect(
      screen.getByText("Are you sure you want to delete Emma Dawson’s account?"),
    ).toBeVisible();
    expect(screen.getByText(words)).toBeVisible();
    expect(screen.getByText(/put the account on hold instead/)).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Reason" })).toBeRequired();
    const password = screen.getByLabelText("Retype the admin password to confirm");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toBeRequired();
    expect(screen.getByRole("button", { name: "Show password" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      "/admin/accounts/u1",
    );
    expect(screen.getByRole("button", { name: "Delete" })).toHaveAttribute("type", "submit");
    expect((await axe(container)).violations).toEqual([]);
  });

  it("is open again on a wrong password, and says so with the focus on the words", () => {
    const { container } = render(<DeleteForm {...emma} held refusal={refused("password")} />);
    expect(container.querySelector("details")).toHaveAttribute("open");
    expect(screen.getByText("That password is not correct.")).toHaveFocus();
    expect(
      screen.getByLabelText("Retype the admin password to confirm"),
    ).toHaveAccessibleDescription("That password is not correct.");
    expect(screen.getByLabelText("Retype the admin password to confirm")).toBeInvalid();
    expect(screen.getByText(/leave the account on hold instead/)).toBeVisible();
  });
});

describe("the table of accounts", () => {
  const row = (over: Partial<MemberRow> = {}): MemberRow => ({
    id: "u1",
    name: "Emma Dawson",
    email: "emma@example.com",
    joinedAt: new Date("2026-12-01T18:00:00Z"),
    heldAt: null,
    signedUpOn: "Website",
    uses: "Website and Android app",
    lastSignInAt: new Date("2026-12-28T18:00:00Z"),
    lastSignInOn: "Android app",
    ...over,
  });

  it("says each door in words, under a heading of its own, and a hold in words", async () => {
    const { container } = render(
      <MemberTable
        rows={[
          row(),
          row({
            id: "u2",
            name: "Marcus Bryan",
            heldAt: NOW,
            lastSignInAt: null,
            lastSignInOn: null,
          }),
        ]}
        caption="All accounts, the newest first"
        now={NOW}
      />,
    );
    const table = screen.getByRole("table", { name: "All accounts, the newest first" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((one) => one.textContent),
    ).toEqual([
      "Name",
      "Email",
      "Joined",
      "Signed up on",
      "Uses",
      "Last sign-in",
      "Last sign-in on",
    ]);
    const [, first, second] = within(table).getAllByRole("row");
    expect(within(first!).getByRole("rowheader")).toHaveTextContent(/^Emma Dawson$/);
    expect(within(first!).getByRole("link", { name: "Emma Dawson" })).toHaveAttribute(
      "href",
      "/admin/accounts/u1",
    );
    expect(
      within(first!)
        .getAllByRole("cell")
        .map((one) => one.textContent),
    ).toEqual([
      "emma@example.com",
      "Dec 1",
      "Website",
      "Website and Android app",
      "Dec 28, 6:00 PM",
      "Android app",
    ]);
    expect(within(second!).getByRole("rowheader")).toHaveTextContent("Marcus Bryan On hold");
    expect(
      within(second!)
        .getAllByRole("cell")
        .slice(-2)
        .map((one) => one.textContent),
    ).toEqual(["Not known", "Not known"]);
    expect((await axe(container)).violations).toEqual([]);
  });
});

describe("the heading over a list", () => {
  it("takes the focus on the way in from a search, a filter or a page link, and only then", () => {
    const { unmount } = render(
      <ResultsHeading id="found" fresh="1">
        Found: 3
      </ResultsHeading>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Found: 3" })).toHaveFocus();
    unmount();
    render(
      <ResultsHeading id="found" fresh={undefined}>
        Found: 3
      </ResultsHeading>,
    );
    const heading = screen.getByRole("heading", { level: 2, name: "Found: 3" });
    expect(heading).not.toHaveFocus();
    expect(heading).not.toHaveAttribute("tabindex");
  });
});

describe("the pages of a list", () => {
  it("names both ways, and is not there for one page", () => {
    const href = (page: number) => `/admin/accounts?page=${page}`;
    const { container, rerender } = render(<Pager page={2} pageCount={3} href={href} />);
    expect(screen.getByRole("navigation", { name: "Pages" })).toHaveTextContent("Page 2 of 3.");
    // Each lands on the heading over the list.
    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute(
      "href",
      `${href(1)}&fresh=1`,
    );
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      `${href(3)}&fresh=1`,
    );
    rerender(<Pager page={1} pageCount={1} href={href} />);
    expect(container).toBeEmptyDOMElement();
  });
});
