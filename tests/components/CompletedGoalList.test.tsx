/**
 * @vitest-environment jsdom
 */
/**
 * The goals a member has finished: a record, with its steps as they were left and its
 * journal, kept until the member deletes it. Deleting one is asked about first, is done
 * once however often its answer is lost, and is said where the focus lands.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import {
  CompletedGoalList,
  type CompletedGoalView,
} from "@/app/profile/goals/completed/CompletedGoalList";
import { completedGoalLabels } from "@/app/profile/goals/labels";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { colon } from "@/lib/i18n/typography";

const GOAL: CompletedGoalView = {
  id: "g1",
  title: "Walked to Santiago",
  description: "All the way",
  completedAt: new Date(2026, 9, 5, 12).toISOString(),
  checklist: [
    { id: "s1", label: "Find boots", isCompleted: true },
    { id: "s2", label: "Learn Spanish", isCompleted: false },
  ],
  journalHeading: "Journal · 2 entries",
  journal: [
    {
      id: "e1",
      title: "The last day",
      body: "Rain.\nJoy.",
      createdAt: "2026-10-06T10:00:00.000Z",
      entryDate: "2026-10-05T00:00:00.000Z",
    },
    {
      id: "e2",
      title: "The first day",
      body: "Sun.",
      createdAt: new Date(2026, 8, 1, 12).toISOString(),
      entryDate: null,
    },
  ],
};
const OTHER: CompletedGoalView = {
  ...GOAL,
  id: "g2",
  title: "Read the Gospels",
  description: null,
  completedAt: null,
  checklist: [],
  journal: [],
};

const list = (read: CompletedGoalView[] | null, locale: Locale = "en") => (
  <CompletedGoalList read={read} labels={completedGoalLabels(createTranslator(locale), locale)} />
);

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

const button = (name: string) => screen.getByRole("button", { name });

async function deleteGoal(title = GOAL.title) {
  await userEvent.click(button(`Delete: ${title}`));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent(title);
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
}

beforeEach(() => refresh.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a finished goal", () => {
  it("shows its day, its steps as they were left and its journal, each by its own date", async () => {
    const { container } = render(list([GOAL, OTHER]));
    expect(screen.getByText("Completed October 5, 2026")).toBeInTheDocument();
    const done = screen.getByRole("checkbox", { name: "Find boots" });
    expect(done).toBeChecked();
    expect(done).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Learn Spanish" })).not.toBeChecked();
    expect(screen.getByText("Checklist · 1/2")).toBeInTheDocument();
    expect(screen.getByText("Journal · 2 entries")).toBeInTheDocument();
    const entries = screen.getAllByRole("heading", { level: 3 });
    expect(entries.map((h) => h.textContent)).toEqual(["The last day", "The first day"]);
    expect(screen.getByText("October 5, 2026")).toBeInTheDocument();
    expect(screen.getByText("September 1, 2026")).toBeInTheDocument();
    // One kept without its date says nothing of it.
    const other = screen.getByRole("heading", { name: "Read the Gospels" }).closest("article")!;
    expect(within(other).queryByText(/Completed/)).not.toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("says its day as Italian does, with the article joined to a number that begins with a vowel", () => {
    const on = (day: number): CompletedGoalView => ({
      ...OTHER,
      id: `g${day}`,
      title: `Meta ${day}`,
      completedAt: new Date(2026, 11, day, 12).toISOString(),
    });
    render(list([on(8), on(11), on(5), on(1)], "it"));
    for (const day of ["l’8", "l’11", "il 5", "il 1º"]) {
      expect(screen.getByText(`Raggiunto ${day} dicembre 2026`)).toBeInTheDocument();
    }
  });

  it("is deleted once it is confirmed, and the notice of it takes the focus", async () => {
    const calls = server(200);
    render(list([GOAL, OTHER]));
    await deleteGoal();
    expect(await screen.findByText("“Walked to Santiago” has been deleted.")).toHaveFocus();
    expect(screen.queryByRole("heading", { name: GOAL.title })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: OTHER.title })).toBeInTheDocument();
    expect(calls).toEqual(["DELETE /api/goals/g1"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("counts as deleted when it has gone already, from the app or by a try that got no answer", async () => {
    const calls = server(null, 404);
    render(list([GOAL]));
    await deleteGoal();
    expect(await screen.findByRole("alert")).toHaveTextContent(/No answer came back/);
    expect(screen.getByRole("heading", { name: GOAL.title })).toBeInTheDocument();
    await deleteGoal();
    expect(await screen.findByText("“Walked to Santiago” has been deleted.")).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(calls).toHaveLength(2);
    // That was the last: the page says what will be here, and where the goals are.
    expect(screen.getByRole("link", { name: "My Goals" })).toHaveAttribute(
      "href",
      "/profile/goals",
    );
  });

  it("leaves a reader who has gone on to another one there, and tells them", async () => {
    let give: (status: number) => void = () => {};
    server(new Promise((resolve) => (give = resolve)));
    render(list([GOAL, OTHER]));
    await deleteGoal();
    button(`Delete: ${OTHER.title}`).focus();
    await act(async () => give(200));
    expect(button(`Delete: ${OTHER.title}`)).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("“Walked to Santiago” has been deleted.");
    expect(screen.queryByRole("heading", { name: GOAL.title })).not.toBeInTheDocument();
  });

  it("stays when the reader thinks better of it, or it could not be deleted", async () => {
    const calls = server(500);
    render(list([GOAL]));
    await userEvent.click(button(`Delete: ${GOAL.title}`));
    // The dialog opens on Cancel: a stray Enter deletes nothing.
    expect(button("Cancel")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(button(`Delete: ${GOAL.title}`)).toHaveFocus();
    expect(calls).toEqual([]);
    await deleteGoal();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not delete this goal. Please try again.",
    );
    expect(screen.getByRole("heading", { name: GOAL.title })).toBeInTheDocument();
  });

  it("sends a reader who was signed out to log in without leaving the page", async () => {
    server(401);
    render(list([GOAL]));
    await deleteGoal();
    const link = await screen.findByRole("link", { name: /Log in/ });
    expect(link).toHaveAttribute("href", "/login?next=/profile/goals/completed");
    expect(link).toHaveAttribute("target", "_blank");
  });
});

describe("the list", () => {
  it("says so when it could not be read, and not that there is nothing", () => {
    const { rerender } = render(list(null));
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be loaded|Could not load/i);
    expect(screen.queryByRole("link", { name: "My Goals" })).not.toBeInTheDocument();
    // Read at last; and a later refresh that fails takes nothing away.
    rerender(list([GOAL]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(list(null));
    expect(screen.getByRole("heading", { name: GOAL.title })).toBeInTheDocument();
  });

  it("comes back, by Back or Forward, without what was deleted from it", async () => {
    server(200);
    const read = [GOAL, OTHER];
    const { unmount } = render(list(read));
    await deleteGoal();
    await screen.findByText("“Walked to Santiago” has been deleted.");
    unmount();
    render(list(read));
    expect(screen.queryByRole("heading", { name: GOAL.title })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: OTHER.title })).toBeInTheDocument();
  });

  it("speaks each of the site's languages throughout", async () => {
    const exactly = { normalizer: (text: string) => text };
    for (const locale of SUPPORTED_LOCALES) {
      server(200);
      const t = createTranslator(locale);
      const { container } = render(list([GOAL], locale));
      expect(container.textContent).toContain("2026");
      await userEvent.click(button(`${t("profile.goals.delete")}${colon(locale)}${GOAL.title}`));
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent(GOAL.title);
      await userEvent.click(
        within(dialog).getByRole("button", { name: t("profile.goals.delete") }),
      );
      const deleted = t("profile.goals.deleted", { name: GOAL.title });
      expect(await screen.findByText(deleted, exactly)).toHaveFocus();
      expect(container.textContent).not.toMatch(/[{}]/);
      cleanup();
    }
  });
});
