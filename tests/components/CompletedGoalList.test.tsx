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
  journalGoesOnAt: null,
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

describe("a finished goal with more written of it than the page holds", () => {
  const entry = (n: number) => ({
    id: `e${n}`,
    title: `Day ${n}`,
    body: `Words of day ${n}.`,
    createdAt: "2026-10-05T10:00:00.000Z",
    entryDate: null,
  });
  /** Nine entries, of which the page came with the first two. */
  const LONG: CompletedGoalView = {
    ...GOAL,
    journalHeading: "Journal · 9 entries",
    journal: [entry(1), entry(2)],
    journalGoesOnAt: 2,
  };
  const headings = () =>
    screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent);
  const days = (...numbers: number[]) => numbers.map((n) => `Day ${n}`);
  const more = () => button("Show more: Walked to Santiago");

  /** /api/journal's answers for these parts, each of which begins where `skip` says. */
  function journal(parts: Record<number, object | number | null>) {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      asked.push(`${init?.method} ${url}`);
      const part = parts[Number(new URL(url, "https://x.test").searchParams.get("skip"))];
      if (part === null) throw new TypeError("Load failed");
      return typeof part === "number"
        ? Response.json({}, { status: part })
        : Response.json({ ok: true, ...part });
    });
    return asked;
  }

  it("says how many there are, and brings the others part by part, on to the first of each", async () => {
    const asked = journal({
      2: { entries: [entry(3), entry(4)], nextSkip: 4 },
      4: { entries: [entry(5)], nextSkip: null },
    });
    const { container } = render(list([LONG, OTHER]));
    expect(screen.getByText("Journal · 9 entries")).toBeInTheDocument();
    expect(headings()).toEqual(days(1, 2));
    expect((await axe(container)).violations).toEqual([]);

    await userEvent.click(more());
    expect(await screen.findByRole("heading", { name: "Day 3" })).toHaveFocus();
    expect(headings()).toEqual(days(1, 2, 3, 4));
    await userEvent.click(more());
    expect(await screen.findByRole("heading", { name: "Day 5" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: /^Show more/ })).not.toBeInTheDocument();
    expect(asked).toEqual([
      "GET /api/journal?goalId=g1&sort=newest&take=200&skip=2",
      "GET /api/journal?goalId=g1&sort=newest&take=200&skip=4",
    ]);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("shows an entry once that two parts brought, and keeps the parts through a refresh", async () => {
    journal({ 2: { entries: [entry(2), entry(3)], nextSkip: 4 } });
    const { rerender } = render(list([LONG]));
    await userEvent.click(more());
    await screen.findByRole("heading", { name: "Day 3" });
    expect(headings()).toEqual(days(1, 2, 3));
    rerender(list([{ ...LONG }]));
    expect(headings()).toEqual(days(1, 2, 3));
  });

  // The version of the site before this one still answers while a new one is put up.
  it("has no more to show when the answer does not say where the rest begin", async () => {
    journal({ 2: { entries: [entry(3)] } });
    render(list([LONG]));
    await userEvent.click(more());
    expect(await screen.findByRole("heading", { name: "Day 3" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: /^Show more/ })).not.toBeInTheDocument();
  });

  it.each([
    ["no answer comes", null, /Could not load journal entries/],
    ["the server fails", 500, /Could not load journal entries/],
    ["the reader is logged in no more", 401, /then come back and try again/],
  ])("says so when %s, and can be asked again", async (_, answer, message) => {
    const parts: Parameters<typeof journal>[0] = { 2: answer };
    journal(parts);
    render(list([LONG]));
    await userEvent.click(more());
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(headings()).toEqual(days(1, 2));
    parts[2] = { entries: [entry(3)], nextSkip: null };
    await userEvent.click(more());
    expect(await screen.findByRole("heading", { name: "Day 3" })).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("leaves a reader somewhere who has gone on, or who was at the last of them after all", async () => {
    journal({ 2: { entries: [entry(3)], nextSkip: 3 }, 3: { entries: [], nextSkip: null } });
    render(list([LONG, OTHER]));
    await userEvent.click(more());
    await screen.findByRole("heading", { name: "Day 3" });
    // The rest was deleted in an app meanwhile: the button goes, and focus has a place to be.
    await userEvent.click(more());
    await vi.waitFor(() => expect(screen.getByRole("heading", { name: "Day 3" })).toHaveFocus());

    cleanup();
    let give: () => void = () => {};
    vi.stubGlobal("fetch", async () => {
      await new Promise<void>((resolve) => (give = resolve));
      return Response.json({ entries: [entry(3)], nextSkip: null });
    });
    render(list([LONG, OTHER]));
    await userEvent.click(more());
    button(`Delete: ${OTHER.title}`).focus();
    await act(async () => give());
    expect(await screen.findByRole("heading", { name: "Day 3" })).not.toHaveFocus();
    expect(button(`Delete: ${OTHER.title}`)).toHaveFocus();
  });

  it("can have none of its entries on the page, and brings them all the same", async () => {
    journal({ 0: { entries: [entry(1)], nextSkip: null } });
    const { container } = render(list([{ ...LONG, journal: [], journalGoesOnAt: 0 }]));
    expect(screen.getByText("Journal · 9 entries")).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
    await userEvent.click(more());
    expect(await screen.findByRole("heading", { name: "Day 1" })).toHaveFocus();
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
