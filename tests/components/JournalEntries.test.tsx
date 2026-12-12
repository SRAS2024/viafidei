/**
 * @vitest-environment jsdom
 */
/**
 * Deleting a journal entry. The button used to post a form: the whole page came back without
 * the entry, nothing was said, and a screen reader began again at the top of the page. Now the
 * entry goes from the list, what happened is said where focus lands, and an entry that could
 * not be deleted stays, with the reason.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/profile/journal",
}));

import { JournalEntries, type JournalEntryView } from "@/app/profile/journal/JournalEntries";
import { forgetJournalDraft, readJournalDraft } from "@/app/profile/journal/journal-save";
import { journalLabels } from "@/app/profile/journal/labels";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const entry = (id: string, title: string): JournalEntryView => ({
  id,
  title,
  body: "Words",
  updatedAt: "2026-12-07T10:00:00.000Z",
  isFavorite: false,
  goalId: null,
  date: "2026-12-07",
  dateInWords: "December 7, 2026",
});
const LENT = entry("e1", "Lent");
const ADVENT = entry("e2", "Advent: $& {name}");

function journal(read: JournalEntryView[] | null, locale: Locale = "en") {
  const t = createTranslator(locale);
  return (
    <JournalEntries
      draftKey="new:u1"
      filters={null}
      read={read}
      labels={journalLabels(t, locale, false)}
    />
  );
}

/** Answers each request in turn; `null` is an answer that never came. */
function server(...answers: (number | null | Promise<number>)[]) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      const status = await answers[calls.length - 1];
      if (!status) throw new TypeError("Load failed");
      return Response.json({}, { status });
    }),
  );
  return calls;
}

const titles = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);

async function deleteEntry(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(screen.getByRole("button", { name: `Delete: ${title}` }));
  const dialog = screen.getByRole("dialog", { name: "Delete entry" });
  expect(dialog).toHaveTextContent(`Delete “${title}”?`);
  await user.click(screen.getByRole("button", { name: "Delete" }));
}

beforeEach(() => refresh.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const key of ["new:u1", "entry:e1", "entry:e2"]) forgetJournalDraft(key);
});

describe("deleting a journal entry", () => {
  it("takes it from the list and says so where focus lands, above the rest", async () => {
    const calls = server(200);
    const user = userEvent.setup();
    render(journal([LENT, ADVENT]));
    await deleteEntry(user, ADVENT.title);
    const said = await screen.findByText("“Advent: $& {name}” has been deleted.");
    expect(said).toHaveFocus();
    expect(titles()).toEqual(["Lent"]);
    expect(calls).toEqual(["POST /api/journal/e2/delete"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("says the list is empty once the last is gone", async () => {
    server(200);
    const user = userEvent.setup();
    render(journal([LENT]));
    await deleteEntry(user, "Lent");
    expect(await screen.findByText("“Lent” has been deleted.")).toHaveFocus();
    expect(screen.getByText("Your entries will appear here.")).toBeInTheDocument();
  });

  it("is done when it was deleted already, in an app or another window", async () => {
    server(404);
    const user = userEvent.setup();
    render(journal([LENT, ADVENT]));
    await deleteEntry(user, "Lent");
    expect(await screen.findByText("“Lent” has been deleted.")).toBeInTheDocument();
    expect(titles()).toEqual([ADVENT.title]);
  });

  it.each([
    [500, "Could not delete this entry. Please try again."],
    [null, "No answer came back, so this change may not be saved."],
    [401, "You have been signed out, so nothing was changed."],
  ])("keeps it and says why, on a %s", async (answer, reason) => {
    server(answer);
    const user = userEvent.setup();
    render(journal([LENT]));
    await deleteEntry(user, "Lent");
    expect(await screen.findByRole("alert")).toHaveTextContent(reason);
    expect(titles()).toEqual(["Lent"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("tells a reader who has begun to write meanwhile, and leaves them there", async () => {
    let answer!: (status: number) => void;
    server(new Promise<number>((resolve) => (answer = resolve)));
    const user = userEvent.setup();
    render(journal([LENT]));
    await deleteEntry(user, "Lent");
    await user.click(screen.getByRole("button", { name: "New entry" }));
    const title = screen.getByLabelText("Title");
    await user.type(title, "Today");
    await act(async () => answer(200));
    expect(await screen.findByText("“Lent” has been deleted.")).not.toHaveFocus();
    expect(title).toHaveFocus();
    expect(title).toHaveValue("Today");
    const statuses = screen.getAllByRole("status").map((status) => status.textContent);
    expect(statuses).toContain("“Lent” has been deleted.");
  });

  it("forgets a change to it that was never saved, and asks nothing about it", async () => {
    server(200);
    const user = userEvent.setup();
    render(journal([LENT]));
    await user.click(screen.getByRole("button", { name: "Edit: Lent" }));
    fireEvent.change(screen.getByLabelText("Body"), { target: { value: "Other words" } });
    expect(readJournalDraft("entry:e1")).not.toBeNull();
    await deleteEntry(user, "Lent");
    await screen.findByText("“Lent” has been deleted.");
    expect(readJournalDraft("entry:e1")).toBeNull();
    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(false);
  });

  it("has one piece of news at a time: the entry saved, then the one deleted, then the next", async () => {
    server(200, 200, 200);
    const user = userEvent.setup();
    render(journal([LENT]));
    const write = async () => {
      await user.click(screen.getByRole("button", { name: "New entry" }));
      fireEvent.input(screen.getByLabelText("Title"), { target: { value: "Today" } });
      fireEvent.input(screen.getByLabelText("Body"), { target: { value: "Words" } });
      await user.click(screen.getByRole("button", { name: "Save" }));
    };
    await write();
    expect(await screen.findByText("Entry saved.")).toBeInTheDocument();
    await deleteEntry(user, "Lent");
    expect(await screen.findByText("“Lent” has been deleted.")).toBeInTheDocument();
    expect(screen.queryByText("Entry saved.")).not.toBeInTheDocument();
    await write();
    expect(await screen.findByText("Entry saved.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText("“Lent” has been deleted.")).not.toBeInTheDocument(),
    );
  });

  it("does not show it again when Back brings the list that still has it", async () => {
    server(200);
    const user = userEvent.setup();
    const asRead = [LENT, ADVENT];
    render(journal(asRead));
    await deleteEntry(user, "Lent");
    await screen.findByText("“Lent” has been deleted.");
    cleanup();
    render(journal(asRead));
    expect(titles()).toEqual([ADVENT.title]);
  });

  it("shows an entry as a favorite once it has been read again as one", () => {
    const { rerender } = render(journal([LENT]));
    const star = () => screen.getByRole("button", { name: "Favorite: Lent" });
    expect(star()).toHaveAttribute("aria-pressed", "false");
    rerender(journal([{ ...LENT, isFavorite: true }]));
    expect(star()).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the entries on the screen when a refresh could not read them", async () => {
    const { rerender } = render(journal([LENT]));
    rerender(journal(null));
    expect(titles()).toEqual(["Lent"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("the journal in every language", () => {
  it.each(SUPPORTED_LOCALES)("has every word, and no obvious violations, in %s", async (locale) => {
    const t = createTranslator(locale);
    const user = userEvent.setup();
    const { container } = render(journal([LENT], locale));
    await user.click(screen.getByRole("button", { name: t("profile.journal.newEntry") }));
    for (const mark of ["bold", "italic", "heading", "quote", "bullets", "numbers"]) {
      expect(
        screen.getByRole("button", { name: t(`profile.journal.format.${mark}`) }),
      ).toBeInTheDocument();
    }
    expect(container.innerHTML).not.toMatch(/profile\.[a-z]/);
    expect((await axe(container)).violations).toEqual([]);
  });
});
