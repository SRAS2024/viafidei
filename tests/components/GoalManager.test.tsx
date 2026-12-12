/**
 * @vitest-environment jsdom
 */
/**
 * The goals page, used the way its readers use it: by role and name, with focus followed
 * from one place to the next, and over a connection that can fail. What was typed stays in
 * front of the reader whatever happens, and every refusal is said.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

import { GoalManager } from "@/app/profile/goals/GoalManager";
import type { GoalStep, GoalView } from "@/app/profile/goals/goal-view";
import { goalLabels } from "@/app/profile/goals/labels";
import { GOAL_DESCRIPTION_MAX, GOAL_STEP_MAX, GOAL_TITLE_MAX } from "@/app/profile/goals/limits";
import { forgetJournalDraft, keepJournalDraft } from "@/app/profile/journal/journal-save";
import { CLIENT_ID } from "@/lib/content-shared/client-id";
import { changedElsewhere } from "@/lib/http/responses";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const labels = goalLabels(createTranslator("en"), "en");

const step = (id: string, label: string, sortOrder = 0, isCompleted = false): GoalStep => ({
  id,
  label,
  sortOrder,
  isCompleted,
});

const GOAL: GoalView = {
  id: "g1",
  title: "Pray daily",
  description: "After dinner",
  status: "ACTIVE",
  dueDate: null,
  updatedAt: "2026-12-12T10:00:00.000Z",
  checklist: [step("c1", "Find the rosary")],
};

const OTHER: GoalView = {
  ...GOAL,
  id: "g2",
  title: "Go to confession",
  description: null,
  checklist: [],
};

type Call = { method: string; url: string; body?: Record<string, unknown> };
/** `null` is a request whose answer never came. */
type Answer = { status?: number; body?: unknown } | null;

/** Answers the page's requests, one at a time or by what is asked, and keeps what was sent. */
function server(answer: (call: Call, index: number) => Answer | Promise<Answer>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = { method: init?.method ?? "GET", url };
      if (typeof init?.body === "string") call.body = JSON.parse(init.body);
      calls.push(call);
      const given = await answer(call, calls.length - 1);
      if (!given) throw new TypeError("Load failed");
      return Response.json(given.body ?? {}, { status: given.status ?? 200 });
    }),
  );
  return calls;
}

/** The server's answer to a change that went through: the goal as it was sent back. */
const changed = (goal: Partial<GoalView>): Answer => ({ body: { goal: { ...GOAL, ...goal } } });

function show(goals: GoalView[] = [GOAL], completedCount = 0, locale: Locale = "en") {
  const read = { goals, completedCount };
  const view = render(
    <GoalManager read={read} labels={goalLabels(createTranslator(locale), locale)} />,
  );
  return { ...view, read };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const heading = (name: string) => screen.queryByRole("heading", { name });
/** What has been said where no focus goes. */
const said = () =>
  screen.getAllByRole("status").flatMap(({ textContent }) => (textContent ? [textContent] : []));

beforeEach(() => refresh.mockReset());

afterEach(() => {
  cleanup();
  forgetJournalDraft("goal:g1");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a goal's card", () => {
  it("names every control for a screen reader", async () => {
    const { container } = show();
    expect(screen.getByRole("checkbox", { name: "Find the rosary" })).not.toBeChecked();
    expect(button("Remove: Find the rosary")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Add step" })).toBeInTheDocument();
    expect(button("Add step")).toBeInTheDocument();
    for (const name of ["Edit", "Mark complete", "Archive", "Delete"]) {
      expect(button(`${name}: Pray daily`)).toBeInTheDocument();
    }
    expect(button("Open journal: Pray daily")).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("article", { name: "Pray daily" })).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("prints a due date as the calendar day it is, wherever the reader is", () => {
    show([{ ...GOAL, dueDate: "2099-03-05T00:00:00.000Z" }]);
    expect(screen.getByText(/Due Mar 5, 2099/)).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  it("calls a goal overdue only once its due day has passed where the reader is", () => {
    vi.useFakeTimers({ now: new Date(2099, 2, 5, 23, 59) });
    try {
      show([{ ...GOAL, dueDate: "2099-03-05T00:00:00.000Z" }]);
      expect(screen.queryByText("Overdue")).not.toBeInTheDocument();
      // A page left open past midnight says so then, with nothing pressed.
      act(() => void vi.advanceTimersByTime(2 * 60_000));
      expect(screen.getByText("Overdue")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes by the date, not by a status once stored as overdue", () => {
    show([{ ...GOAL, status: "OVERDUE", dueDate: "2099-03-05T00:00:00.000Z" }]);
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(button("Mark complete: Pray daily")).toBeInTheDocument();
  });

  it.each([
    ["es", /Vence/, /mar/],
    ["de", /Fällig/, /05\.03\.2099/],
    ["la", /Martii 2099/, /Martii 2099/],
  ] as const)("speaks %s throughout, the date included", (locale, due, date) => {
    show([{ ...GOAL, dueDate: "2099-03-05T00:00:00.000Z" }], 2, locale);
    const meta = document.querySelector(".vf-entry-meta")!;
    expect(meta).toHaveTextContent(due);
    expect(meta).toHaveTextContent(date);
    const words = document.body.textContent;
    for (const english of ["Due ", "In progress", "Open journal", "View completed", "Checklist "]) {
      expect(words).not.toContain(english);
    }
  });
});

describe("editing a goal", () => {
  const DUE = { ...GOAL, dueDate: "2099-03-05T00:00:00.000Z" };
  const dueField = () => screen.getByLabelText("Due date (optional)");
  const open = () => fireEvent.click(button("Edit: Pray daily"));

  it("labels its fields, and moves focus into them and back", async () => {
    show([DUE]);
    open();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Description (optional)" })).toHaveValue(
      "After dinner",
    );
    expect(dueField()).toHaveValue("2099-03-05");
    // The card keeps its name while its heading is a field.
    expect(screen.getByRole("article", { name: "Pray daily" })).toBeInTheDocument();
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(button("Edit: Pray daily")).toHaveFocus());
    expect(heading("Pray daily")).toBeInTheDocument();
  });

  it("changes the due date, sending that and nothing else", async () => {
    const calls = server(() => changed({ dueDate: "2099-04-01T00:00:00.000Z" }));
    show([DUE]);
    open();
    fireEvent.change(dueField(), { target: { value: "2099-04-01" } });
    fireEvent.click(button("Save"));
    expect(await screen.findByText(/Due Apr 1, 2099/)).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: "PATCH",
        url: "/api/goals/g1",
        body: { dueDate: "2099-04-01T00:00:00.000Z", baseUpdatedAt: GOAL.updatedAt },
      },
    ]);
    expect(button("Edit: Pray daily")).toHaveFocus();
  });

  it("removes the due date and the description", async () => {
    const calls = server(() => changed({ dueDate: null, description: null }));
    show([DUE]);
    open();
    fireEvent.click(button("Remove due date"));
    // The button goes with the date, and focus stays with the field.
    expect(dueField()).toHaveValue("");
    expect(dueField()).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Remove due date" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Description (optional)" }), {
      target: { value: "  " },
    });
    fireEvent.click(button("Save"));
    await waitFor(() => expect(heading("Pray daily")).toBeInTheDocument());
    expect(calls[0]!.body).toEqual({
      description: null,
      dueDate: null,
      baseUpdatedAt: GOAL.updatedAt,
    });
    expect(screen.queryByText(/Due/)).not.toBeInTheDocument();
    expect(screen.queryByText("After dinner")).not.toBeInTheDocument();
  });

  it("closes without a request when nothing was changed", async () => {
    const calls = server(() => null);
    show([DUE]);
    open();
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "Pray daily " },
    });
    fireEvent.click(button("Save"));
    await waitFor(() => expect(button("Edit: Pray daily")).toHaveFocus());
    expect(calls).toEqual([]);
  });

  it.each([
    ["no answer comes", null, /No answer came back/],
    ["the server fails", { status: 500 }, /Could not save this goal/],
    ["it was deleted elsewhere", { status: 404 }, /“Pray daily” has been deleted/],
    ["it was finished elsewhere", { status: 409 }, /“Pray daily” is already completed/],
  ] as const)("keeps what was typed when %s, and says why", async (_, answer, message) => {
    server(() => answer);
    show();
    open();
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "Pray morning and night" },
    });
    fireEvent.click(button("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Pray morning and night");
  });

  it("leaves behind what was said of a change before it, so no reason is there twice", async () => {
    server(() => ({ status: 401 }));
    show();
    fireEvent.click(button("Archive: Pray daily"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/You have been logged out/);
    open();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "Pray morning and night" },
    });
    fireEvent.click(button("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/You have been logged out/);
  });
});

describe("a goal that was changed elsewhere while its form was open", () => {
  const titleField = () => screen.getByRole("textbox", { name: "Title" });
  const descriptionField = () => screen.getByRole("textbox", { name: "Description (optional)" });
  const type = (field: HTMLElement, value: string) =>
    fireEvent.change(field, { target: { value } });
  const notice = () => screen.findByText(labels.changedElsewhere);

  /** One goal kept by the rules of src/lib/data/goals.ts, and the real one's refusal. */
  function account(goal: GoalView = GOAL) {
    let stored = goal;
    let clock = Date.parse(goal.updatedAt);
    const now = () => new Date((clock += 1000)).toISOString();
    const calls: Call[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const { baseUpdatedAt, ...words } = JSON.parse(String(init.body));
      calls.push({ method: init.method!, url, body: { ...words, baseUpdatedAt } });
      if (stored.updatedAt > baseUpdatedAt) return changedElsewhere({ goal: stored });
      stored = { ...stored, ...words, updatedAt: now() };
      return Response.json({ ok: true, goal: stored });
    });
    return {
      calls,
      stored: () => stored,
      /** A change made in an app, or in another window. */
      elsewhere: (change: Partial<GoalView>) =>
        (stored = { ...stored, ...change, updatedAt: now() }),
    };
  }

  /** Both changed the title, and Save was pressed here last. */
  async function bothChanged() {
    const there = account();
    const { container } = show([GOAL, OTHER]);
    fireEvent.click(button("Edit: Pray daily"));
    type(titleField(), "Pray morning and night");
    const newer = there.elsewhere({ title: "Pray at noon", dueDate: "2099-03-05T00:00:00.000Z" });
    fireEvent.click(button("Save"));
    expect(await notice()).toHaveFocus();
    return { ...there, container, newer };
  }

  it("leaves the newer words alone, keeps these in the form, and says both", async () => {
    const { container, newer, stored } = await bothChanged();
    expect(stored()).toEqual(newer);
    expect(titleField()).toHaveValue("Pray morning and night");
    // What was not changed here is as it is there.
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2099-03-05");
    expect(button("Look at the newer version")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
    // Nor does Save, pressed again without a look, take their place. It is said again, anew.
    const first = await notice();
    fireEvent.click(button("Save"));
    await waitFor(() => expect(first).not.toBeInTheDocument());
    expect(await notice()).toHaveFocus();
    expect(stored()).toEqual(newer);
  });

  it("keeps these instead when asked to, and what else was changed there with them", async () => {
    const { calls, newer, stored } = await bothChanged();
    fireEvent.click(button("Keep my version"));
    await waitFor(() => expect(button("Edit: Pray morning and night")).toHaveFocus());
    expect(calls.at(-1)!.body).toEqual({
      title: "Pray morning and night",
      baseUpdatedAt: newer.updatedAt,
    });
    expect(stored()).toMatchObject({
      title: "Pray morning and night",
      dueDate: "2099-03-05T00:00:00.000Z",
    });
    expect(screen.getByText(/Due Mar 5, 2099/)).toBeInTheDocument();
  });

  it("shows the newer version, and then saves over it, for now it has been seen", async () => {
    const { container, stored } = await bothChanged();
    const look = button("Look at the newer version");
    fireEvent.click(look);
    expect(look).toHaveAttribute("aria-expanded", "true");
    const shown = screen.getByRole("region", { name: "The newer version" });
    expect(document.getElementById(look.getAttribute("aria-controls")!)).toContainElement(shown);
    for (const words of ["Pray at noon", "Due Mar 5, 2099", "After dinner"]) {
      expect(shown).toHaveTextContent(words);
    }
    expect(shown).toHaveTextContent("If you save now, what you wrote takes its place.");
    expect((await axe(container)).violations).toEqual([]);
    fireEvent.click(button("Save"));
    await waitFor(() => expect(button("Edit: Pray morning and night")).toHaveFocus());
    expect(stored().title).toBe("Pray morning and night");
  });

  it("leaves the newer version in the card with Cancel", async () => {
    const { calls } = await bothChanged();
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(button("Edit: Pray at noon")).toHaveFocus());
    expect(heading("Pray at noon")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Find the rosary" })).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    // And opened again, the form holds that one.
    fireEvent.click(button("Edit: Pray at noon"));
    expect(titleField()).toHaveValue("Pray at noon");
    expect(screen.queryByText(labels.changedElsewhere)).not.toBeInTheDocument();
  });

  it("asks nothing where the two changed different words: both stay", async () => {
    const { calls, elsewhere, stored } = account();
    show();
    fireEvent.click(button("Edit: Pray daily"));
    type(descriptionField(), "Before dinner");
    const newer = elsewhere({ title: "Pray at noon" });
    fireEvent.click(button("Save"));
    await waitFor(() => expect(button("Edit: Pray at noon")).toHaveFocus());
    expect(stored()).toMatchObject({ title: "Pray at noon", description: "Before dinner" });
    expect(calls.map(({ body }) => body)).toEqual([
      { description: "Before dinner", baseUpdatedAt: GOAL.updatedAt },
      { description: "Before dinner", baseUpdatedAt: newer.updatedAt },
    ]);
  });

  // Put away and brought back, its time is a later one, and no word of it has changed.
  it("asks nothing after the goal was put away and brought back", async () => {
    const { elsewhere, stored } = account();
    show();
    fireEvent.click(button("Edit: Pray daily"));
    type(titleField(), "Pray morning and night");
    elsewhere({});
    fireEvent.click(button("Save"));
    await waitFor(() => expect(button("Edit: Pray morning and night")).toHaveFocus());
    expect(stored().title).toBe("Pray morning and night");
  });

  it.each(SUPPORTED_LOCALES)("speaks %s throughout", async (locale) => {
    const words = goalLabels(createTranslator(locale), locale);
    const { elsewhere } = account();
    const { container } = show([GOAL], 0, locale);
    // The colon between the two is the language's own.
    fireEvent.click(
      screen.getByRole("button", {
        name: (name) => name.startsWith(words.edit) && name.endsWith("Pray daily"),
      }),
    );
    type(screen.getByRole("textbox", { name: words.title }), "Rosarium");
    elsewhere({ title: "Angelus" });
    fireEvent.click(button(words.save));
    expect(await screen.findByText(words.changedElsewhere)).toHaveFocus();
    expect(button(words.keepMine)).toBeInTheDocument();
    fireEvent.click(button(words.newer.look));
    expect(screen.getByRole("region", { name: words.newer.heading })).toBeInTheDocument();
    if (locale === "en") return;
    for (const english of ["changed", "newer", "version has", "Keep my"]) {
      expect(container.textContent).not.toContain(english);
    }
  });
});

describe("a goal's steps", () => {
  const TWO = { ...GOAL, checklist: [step("c1", "Find the rosary"), step("c2", "Light it", 1)] };
  const box = (name: string) => screen.getByRole("checkbox", { name });

  it("ticks a step at once, and goes back if the save fails", async () => {
    server(() => ({ status: 500 }));
    show();
    fireEvent.click(box("Find the rosary"));
    expect(box("Find the rosary")).toBeChecked();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save that step.");
    expect(box("Find the rosary")).not.toBeChecked();
  });

  it("leaves another step's tick alone when one fails", async () => {
    let fail: (answer: Answer) => void = () => {};
    server(({ url }) =>
      url.endsWith("c1") ? new Promise((resolve) => (fail = resolve)) : { body: {} },
    );
    show([TWO]);
    fireEvent.click(box("Find the rosary"));
    fireEvent.click(box("Light it"));
    await waitFor(() => expect(box("Light it")).toHaveAttribute("aria-busy", "false"));
    await act(async () => fail({ status: 500 }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(box("Find the rosary")).not.toBeChecked();
    expect(box("Light it")).toBeChecked();
    expect(screen.getByText(/1\/2/)).toBeInTheDocument();
  });

  it("takes two presses in a row on one step as one", async () => {
    const calls = server(() => ({ body: {} }));
    show();
    fireEvent.click(box("Find the rosary"));
    fireEvent.click(box("Find the rosary"));
    await waitFor(() => expect(box("Find the rosary")).toHaveAttribute("aria-busy", "false"));
    expect(calls).toEqual([
      { method: "PATCH", url: "/api/goals/g1/checklist/c1", body: { isCompleted: true } },
    ]);
    expect(box("Find the rosary")).toBeChecked();
  });

  it("shows the steps as they are now when one has been removed elsewhere", async () => {
    server(({ method }) =>
      method === "PATCH" ? { status: 404 } : changed({ checklist: [step("c9", "A new one")] }),
    );
    show();
    fireEvent.click(box("Find the rosary"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That step is no longer on the list.",
    );
    expect(screen.queryByRole("checkbox", { name: "Find the rosary" })).not.toBeInTheDocument();
    expect(box("A new one")).toBeInTheDocument();
  });

  it.each([
    ["deleted", { status: 404 }, "“Pray daily” has been deleted."],
    ["finished", changed({ status: "COMPLETED" }), /“Pray daily” is already completed/],
  ] as const)("says the whole goal was %s elsewhere", async (_, goalNow, message) => {
    server(({ method }) => (method === "PATCH" ? { status: 404 } : goalNow));
    show([GOAL, OTHER]);
    fireEvent.click(box("Find the rosary"));
    const notice = await screen.findByText(message);
    expect(notice).toHaveFocus();
    expect(heading("Pray daily")).not.toBeInTheDocument();
    expect(heading("Go to confession")).toBeInTheDocument();
  });

  it("adds a step, says so, and is ready for the next", async () => {
    const calls = server(() => ({ body: { item: step("c2", "Light a candle", 1) } }));
    const user = userEvent.setup();
    show();
    const field = screen.getByRole("textbox", { name: "Add step" });
    await user.type(field, "  Light a candle {Enter}");
    expect(await screen.findByRole("checkbox", { name: "Light a candle" })).toBeInTheDocument();
    expect(calls[0]!.url).toBe("/api/goals/g1/checklist");
    expect(calls[0]!.body).toEqual({
      id: expect.stringMatching(CLIENT_ID),
      label: "Light a candle",
    });
    expect(said()).toEqual(["Step added: Light a candle"]);
    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
  });

  it("sends a step again under the same id when its answer was lost, so it is added once", async () => {
    const calls = server((_call, index) =>
      index === 0 ? null : { body: { item: step("c2", "Light a candle", 1) } },
    );
    show();
    const field = screen.getByRole("textbox", { name: "Add step" });
    fireEvent.change(field, { target: { value: "Light a candle" } });
    fireEvent.click(button("Add step"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No answer came back/);
    expect(field).toHaveValue("Light a candle");
    fireEvent.click(button("Add step"));
    expect(await screen.findByRole("checkbox", { name: "Light a candle" })).toBeInTheDocument();
    expect(calls[1]!.body).toEqual(calls[0]!.body);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // The same words once more are another step, asked for on purpose.
    fireEvent.change(field, { target: { value: "Light a candle" } });
    fireEvent.click(button("Add step"));
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[2]!.body!.id).not.toBe(calls[0]!.body!.id);
  });

  it("says a step again that has the words of the one before it", async () => {
    let save: (answer: Answer) => void = () => {};
    server(() => new Promise((resolve) => (save = resolve)));
    show();
    const field = screen.getByRole("textbox", { name: "Add step" });
    for (const id of ["c2", "c3"]) {
      await userEvent.type(field, "Rosary{Enter}");
      // Emptied first: the same words put in its place are no news to a live region.
      expect(said()).toEqual([]);
      await act(async () => save({ body: { item: step(id, "Rosary", 1) } }));
      expect(said()).toEqual(["Step added: Rosary"]);
    }
    expect(screen.getAllByRole("checkbox", { name: "Rosary" })).toHaveLength(2);
  });

  it("leaves the next step, half typed, alone when the one before it is saved", async () => {
    let save: (answer: Answer) => void = () => {};
    server(() => new Promise((resolve) => (save = resolve)));
    show();
    const field = screen.getByRole("textbox", { name: "Add step" });
    fireEvent.change(field, { target: { value: "Light a candle" } });
    fireEvent.click(button("Add step"));
    fireEvent.change(field, { target: { value: "Kneel" } });
    await act(async () => save({ body: { item: step("c2", "Light a candle", 1) } }));
    expect(screen.getByRole("checkbox", { name: "Light a candle" })).toBeInTheDocument();
    expect(field).toHaveValue("Kneel");
  });

  it("keeps a step's words when the goal has gone or is finished", async () => {
    server((_call, index) => ({ status: index === 0 ? 404 : 409 }));
    show();
    const field = screen.getByRole("textbox", { name: "Add step" });
    fireEvent.change(field, { target: { value: "Light a candle" } });
    fireEvent.click(button("Add step"));
    expect(await screen.findByText("“Pray daily” has been deleted.")).toBeInTheDocument();
    fireEvent.click(button("Add step"));
    expect(await screen.findByText(/“Pray daily” is already completed/)).toBeInTheDocument();
    expect(field).toHaveValue("Light a candle");
  });

  it.each([
    ["it was there", { body: {} }],
    ["it had gone already", { status: 404 }],
  ] as const)("removes a step when %s, and focus goes to the field below", async (_, answer) => {
    server(() => answer);
    show();
    button("Remove: Find the rosary").focus();
    fireEvent.click(button("Remove: Find the rosary"));
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: "Find the rosary" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("textbox", { name: "Add step" })).toHaveFocus();
    expect(said()).toEqual(["Step removed: Find the rosary"]);
  });

  it("keeps a step it could not remove, and says so", async () => {
    server(() => ({ status: 500 }));
    show();
    fireEvent.click(button("Remove: Find the rosary"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not remove that step.");
    expect(box("Find the rosary")).toBeInTheDocument();
  });

  it("lets a reader who has moved on stay where they are", async () => {
    let remove: (answer: Answer) => void = () => {};
    server(() => new Promise((resolve) => (remove = resolve)));
    show([GOAL, OTHER]);
    button("Remove: Find the rosary").focus();
    fireEvent.click(button("Remove: Find the rosary"));
    button("Edit: Go to confession").focus();
    await act(async () => remove({ body: {} }));
    expect(screen.queryByRole("checkbox", { name: "Find the rosary" })).not.toBeInTheDocument();
    expect(button("Edit: Go to confession")).toHaveFocus();
  });
});

describe("finishing, putting away, bringing back and deleting", () => {
  it("finishes a goal once, however often it is pressed, and goes to the completed ones", async () => {
    const calls = server(() => changed({ status: "COMPLETED" }));
    show([GOAL], 2);
    fireEvent.click(button("Mark complete: Pray daily"));
    fireEvent.click(button("Mark complete: Pray daily"));
    const link = await screen.findByRole("link", { name: "View completed goals (3)" });
    await waitFor(() => expect(link).toHaveFocus());
    expect(heading("Pray daily")).not.toBeInTheDocument();
    expect(calls).toEqual([{ method: "POST", url: "/api/goals/g1/complete" }]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("archives a goal, and Restore brings it back, with focus where it went", async () => {
    const calls = server(({ url }) =>
      changed({ status: url.endsWith("archive") ? "ARCHIVED" : "ACTIVE" }),
    );
    show([OTHER, GOAL]);
    fireEvent.click(button("Archive: Pray daily"));
    const archived = await screen.findByRole("button", { name: "Archived (1)" });
    await waitFor(() => expect(archived).toHaveFocus());
    expect(heading("Pray daily")).not.toBeInTheDocument();

    fireEvent.click(archived);
    const card = within(screen.getByRole("article", { name: "Pray daily" }));
    // Put away, it can be brought back, read, written about or deleted, but not changed.
    expect(card.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Remove: Find the rosary",
      "Restore: Pray daily",
      "Open journal: Pray daily",
      "Delete: Pray daily",
    ]);
    fireEvent.click(card.getByRole("button", { name: "Restore: Pray daily" }));
    await waitFor(() => expect(heading("Pray daily")).toHaveFocus());
    expect(screen.queryByRole("button", { name: /Archived/ })).not.toBeInTheDocument();
    expect(button("Mark complete: Pray daily")).toBeInTheDocument();
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Pray daily",
      "Go to confession",
    ]);
    expect(calls.map((c) => c.url)).toEqual(["/api/goals/g1/archive", "/api/goals/g1/restore"]);
  });

  it.each([
    ["the goal was there", { body: {} }],
    ["it had gone already", { status: 404 }],
  ] as const)("deletes after asking, when %s, and says so", async (_, answer) => {
    const calls = server(() => answer);
    show([GOAL, OTHER], 2);
    fireEvent.click(button("Delete: Pray daily"));
    const dialog = screen.getByRole("dialog", { name: "Delete goal" });
    expect(dialog).toHaveAccessibleDescription(/Delete “Pray daily”\?/);
    expect(calls).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    const notice = await screen.findByText("“Pray daily” has been deleted.");
    expect(notice).toHaveFocus();
    expect(heading("Pray daily")).not.toBeInTheDocument();
    expect(calls).toEqual([{ method: "DELETE", url: "/api/goals/g1" }]);
    expect(screen.getByRole("link", { name: "View completed goals (2)" })).toBeInTheDocument();
    // The profile page counts it no more.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Mark complete", { status: 500 }, "Could not update this goal."],
    ["Archive", null, "No answer came back"],
    ["Archive", { status: 429 }, "Too many changes in a short time"],
  ] as const)("says why %s did not happen, and leaves the goal", async (name, answer, message) => {
    server(() => answer);
    show();
    fireEvent.click(button(`${name}: Pray daily`));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(button(`${name}: Pray daily`)).toHaveAttribute("aria-disabled", "false");
  });

  it("says a failed delete", async () => {
    server(() => ({ status: 500 }));
    show();
    fireEvent.click(button("Delete: Pray daily"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete this goal.");
    expect(heading("Pray daily")).toBeInTheDocument();
  });

  it("takes a goal finished elsewhere off the list, and says so", async () => {
    server(() => ({ status: 409 }));
    show([GOAL, OTHER], 0);
    fireEvent.click(button("Archive: Pray daily"));
    expect(await screen.findByText(/“Pray daily” is already completed/)).toHaveFocus();
    expect(heading("Pray daily")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View completed goals (1)" })).toBeInTheDocument();
  });

  it.each([
    ["signed out", { status: 401 }, "Log in (opens in a new tab)", "/login?next=/profile/goals"],
    [
      "another member",
      { status: 403 },
      "Log in (opens in a new tab)",
      "/login?next=/profile/goals",
    ],
    [
      "the Agreement waiting",
      { status: 403, body: { error: "agreement_required" } },
      labels.change.acceptNewTab,
      "/agreement/accept?next=%2Fprofile%2Fgoals",
    ],
  ] as const)("offers the way on in a new tab: %s", async (_, answer, name, href) => {
    server(() => answer);
    show();
    fireEvent.click(button("Archive: Pray daily"));
    const link = await screen.findByRole("link", { name });
    expect(link).toHaveAttribute("href", href);
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("alert")).toContainElement(link);
  });

  // "Your writing is still here … save again" was said after a press that writes nothing.
  it.each([
    ["Archive", false, () => fireEvent.click(button("Archive: Pray daily"))],
    [
      "a step ticked",
      false,
      () => fireEvent.click(screen.getByRole("checkbox", { name: "Find the rosary" })),
    ],
    [
      "a step typed",
      true,
      () => {
        fireEvent.change(screen.getByRole("textbox", { name: "Add step" }), {
          target: { value: "Light a candle" },
        });
        fireEvent.click(button("Add step"));
      },
    ],
    [
      "a goal edited",
      true,
      () => {
        fireEvent.click(button("Edit: Pray daily"));
        fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
          target: { value: "Pray at noon" },
        });
        fireEvent.click(button("Save"));
      },
    ],
    [
      "a goal begun",
      true,
      () => {
        fireEvent.click(button("New goal"));
        fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
          target: { value: "Read the Gospels" },
        });
        fireEvent.click(button("Start Goal"));
      },
    ],
  ] as const)("speaks of writing kept only where there is some: %s", async (_, typed, act) => {
    server(() => ({ status: 403, body: { error: "agreement_required" } }));
    show();
    act();
    const { typedAgreementNeeded, agreementNeeded, acceptNewTab } = labels.change;
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      `${typed ? typedAgreementNeeded : agreementNeeded} ${acceptNewTab}`,
    );
    expect(/writing/.test(alert.textContent!)).toBe(typed);
  });

  it.each(["Mark complete", "Delete"])(
    "does not %s a goal with a journal entry begun and not saved, and shows it",
    async (name) => {
      keepJournalDraft("goal:g1", { title: "Today", body: "Grace." });
      const calls = server(() => ({ body: { entries: [] } }));
      show();
      fireEvent.click(await screen.findByRole("button", { name: "Hide journal: Pray daily" }));
      fireEvent.click(button(`${name}: Pray daily`));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "The journal entry you began for this goal is not saved.",
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Entry title")).toHaveValue("Today");
      expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    },
  );
});

describe("a new goal", () => {
  const titleField = () => screen.getByRole("textbox", { name: "Title" });
  const made = (goal: Partial<GoalView> = {}): Answer => ({
    body: { goal: { ...OTHER, id: "g9", title: "Read the Gospels", ...goal } },
  });

  function openForm(goals: GoalView[] = []) {
    const view = show(goals);
    fireEvent.click(button("New goal"));
    return view;
  }
  function fillIn() {
    fireEvent.change(titleField(), { target: { value: " Read the Gospels " } });
    fireEvent.change(screen.getByRole("textbox", { name: "Description (optional)" }), {
      target: { value: "A chapter a day" },
    });
    fireEvent.change(screen.getByLabelText("Due date (optional)"), {
      target: { value: "2099-03-05" },
    });
  }

  it("opens on its title, with one Cancel that gives focus back", async () => {
    const { container } = openForm();
    expect(button("New goal")).toHaveAttribute("aria-expanded", "true");
    expect(titleField()).toHaveFocus();
    expect((await axe(container)).violations).toEqual([]);
    expect(screen.getAllByRole("button", { name: "Cancel" })).toHaveLength(1);
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(button("New goal")).toHaveFocus());
    expect(screen.queryByRole("textbox", { name: "Title" })).not.toBeInTheDocument();
  });

  it("starts a goal and puts the reader on it", async () => {
    const calls = server(() => made({ dueDate: "2099-03-05T00:00:00.000Z" }));
    openForm([GOAL]);
    fillIn();
    fireEvent.click(button("Start Goal"));
    await waitFor(() => expect(heading("Read the Gospels")).toHaveFocus());
    expect(calls).toEqual([
      {
        method: "POST",
        url: "/api/goals",
        body: {
          id: expect.stringMatching(CLIENT_ID),
          title: "Read the Gospels",
          description: "A chapter a day",
          dueDate: "2099-03-05T00:00:00.000Z",
          completed: false,
        },
      },
    ]);
    expect(screen.getAllByRole("heading")[0]).toHaveTextContent("Read the Gospels");
    // The profile page counts it.
    expect(refresh).toHaveBeenCalledTimes(1);
    // The form is gone, and empty the next time.
    fireEvent.click(button("New goal"));
    expect(titleField()).toHaveValue("");
  });

  it("records one that was finished before, and goes to the completed ones", async () => {
    const calls = server(() => made({ status: "COMPLETED" }));
    openForm();
    fillIn();
    fireEvent.click(button("Already Completed"));
    const link = await screen.findByRole("link", { name: "View completed goals (1)" });
    await waitFor(() => expect(link).toHaveFocus());
    expect(calls[0]!.body).toMatchObject({ title: "Read the Gospels", completed: true });
    expect(heading("Read the Gospels")).not.toBeInTheDocument();
  });

  it("makes one goal of a request whose answer was lost, sent again", async () => {
    const calls = server((_call, index) => (index === 0 ? null : made()));
    openForm();
    fillIn();
    fireEvent.click(button("Start Goal"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No answer came back/);
    expect(titleField()).toHaveValue(" Read the Gospels ");
    fireEvent.click(button("Start Goal"));
    await waitFor(() => expect(heading("Read the Gospels")).toHaveFocus());
    expect(calls[1]!.body!.id).toBe(calls[0]!.body!.id);
  });

  it("makes other words another goal, under an id of its own", async () => {
    const calls = server(() => ({ status: 500 }));
    openForm();
    fillIn();
    fireEvent.click(button("Start Goal"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not create the goal.");
    fireEvent.change(titleField(), { target: { value: "Read the Psalms" } });
    fireEvent.click(button("Start Goal"));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]!.body!.id).not.toBe(calls[0]!.body!.id);
  });

  it("sends one request for two presses in a row", async () => {
    const calls = server(() => made());
    openForm();
    fillIn();
    fireEvent.click(button("Start Goal"));
    fireEvent.click(button("Start Goal"));
    fireEvent.click(button("Already Completed"));
    await waitFor(() => expect(heading("Read the Gospels")).toHaveFocus());
    expect(calls).toHaveLength(1);
  });

  it("keeps what was typed while the form is folded away", () => {
    openForm();
    fillIn();
    fireEvent.click(button("New goal"));
    expect(screen.queryByRole("textbox", { name: "Title" })).not.toBeInTheDocument();
    fireEvent.click(button("New goal"));
    expect(titleField()).toHaveValue(" Read the Gospels ");
    expect(titleField()).toHaveFocus();
  });
});

describe("more words than a field takes", () => {
  const field = (name: string) => screen.getByRole("textbox", { name });
  const type = (name: string, value: string) =>
    fireEvent.change(field(name), { target: { value } });

  it("are never cut: no field has a maxLength", () => {
    show();
    fireEvent.click(button("New goal"));
    fireEvent.click(button("Edit: Pray daily"));
    // Title and description in both forms, and the goal's next step.
    const fields = screen.getAllByRole("textbox");
    expect(fields).toHaveLength(5);
    for (const one of fields) expect(one).not.toHaveAttribute("maxlength");
  });

  it("stay, are told under their field, and can be shortened and sent", async () => {
    const calls = server(() => ({ body: { goal: { ...OTHER, id: "g9", title: "Pray" } } }));
    const { container } = show([]);
    fireEvent.click(button("New goal"));
    const description = "Description (optional)";
    const words = "d".repeat(GOAL_DESCRIPTION_MAX + 1);
    type("Title", "Pray");
    type(description, ` ${words} `);
    for (const press of ["Start Goal", "Already Completed"]) {
      fireEvent.click(button(press));
      expect(field(description)).toHaveFocus();
      field("Title").focus();
    }
    expect(calls).toEqual([]);
    expect(field(description)).toHaveValue(` ${words} `);
    expect(field(description)).toBeInvalid();
    expect(field(description)).toHaveAccessibleDescription(
      "This is 4,001 characters long and the limit is 4,000. Shorten it, then try again.",
    );
    expect(field("Title")).not.toHaveAttribute("aria-invalid");
    expect((await axe(container)).violations).toEqual([]);

    // Told once for each press, and not at every key on the way to the limit.
    const told = screen.getByRole("alert");
    type(description, `${words}d`);
    expect(screen.getByRole("alert")).toBe(told);
    expect(told).toHaveTextContent("4,001");
    fireEvent.click(button("Start Goal"));
    expect(screen.getByRole("alert")).toHaveTextContent("4,002");
    const toldAgain = screen.getByRole("alert");
    fireEvent.click(button("Start Goal"));
    expect(screen.getByRole("alert")).toHaveTextContent("4,002");
    expect(screen.getByRole("alert")).not.toBe(toldAgain);

    type(description, words.slice(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(field(description)).not.toHaveAttribute("aria-invalid");
    fireEvent.click(button("Start Goal"));
    await waitFor(() => expect(heading("Pray")).toHaveFocus());
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body!.description).toHaveLength(GOAL_DESCRIPTION_MAX);
  });

  it("are told of every field at once, with focus in the first", () => {
    const calls = server(() => changed({}));
    show([GOAL], 0, "de");
    fireEvent.click(button("Bearbeiten: Pray daily"));
    type("Titel", "t".repeat(GOAL_TITLE_MAX + 1));
    type("Beschreibung (optional)", "d".repeat(GOAL_DESCRIPTION_MAX + 1));
    fireEvent.click(button("Speichern"));
    expect(field("Titel")).toHaveFocus();
    expect(field("Titel")).toHaveAccessibleDescription(/201 Zeichen, erlaubt sind 200\./);
    expect(field("Beschreibung (optional)")).toHaveAccessibleDescription(
      /4\.001 Zeichen, erlaubt sind 4\.000\./,
    );
    expect(calls).toEqual([]);
  });

  it("stay in a step too, and take the place of what was said before", async () => {
    const step = "s".repeat(GOAL_STEP_MAX);
    const calls = server((_call, index) =>
      index === 0 ? null : { body: { item: { ...GOAL.checklist[0]!, id: "s9", label: step } } },
    );
    const { container } = show();
    type("Add step", step);
    fireEvent.click(button("Add step"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No answer came back/);
    type("Add step", `${step}s`);
    fireEvent.click(button("Add step"));
    expect(screen.getByRole("alert")).toHaveTextContent(/201 characters long/);
    expect(field("Add step")).toHaveFocus();
    expect(field("Add step")).toHaveValue(`${step}s`);
    expect(field("Add step")).toHaveAccessibleDescription(/201 characters long/);
    expect((await axe(container)).violations).toEqual([]);
    expect(calls).toHaveLength(1);
    type("Add step", step);
    fireEvent.click(button("Add step"));
    await waitFor(() => expect(said()).toEqual([`Step added: ${step}`]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(calls[1]!.body!.label).toBe(step);
  });
});

describe("an answer that comes when the reader has gone on", () => {
  /** Holds every answer back until it is given: to the request that has waited longest, or `which`. */
  function heldBack() {
    const waiting: ((answer: Answer) => void)[] = [];
    const calls = server(() => new Promise((resolve) => waiting.push(resolve)));
    const give = (answer: Answer, which = 0) =>
      act(async () => waiting.splice(which, 1)[0]!(answer));
    return { calls, give };
  }
  const elsewhere = () =>
    within(screen.getByRole("article", { name: OTHER.title })).getByRole("textbox", {
      name: "Add step",
    });
  const titleField = () => screen.getByRole("textbox", { name: "Title" });

  async function typeElsewhere() {
    await userEvent.type(elsewhere(), "Examine my con");
  }
  /** The reader, and the words they are in the middle of, are left where they were. */
  function expectLeftAlone(...words: string[]) {
    expect(elsewhere()).toHaveFocus();
    expect(elsewhere()).toHaveValue("Examine my con");
    expect(said()).toEqual(words);
  }

  it.each([
    ["Mark complete", "COMPLETED", "“Pray daily” has been completed."],
    ["Archive", "ARCHIVED", "“Pray daily” has been archived."],
  ])("says what came of %s, and leaves them where they are", async (name, status, words) => {
    const { give } = heldBack();
    show([GOAL, OTHER]);
    await userEvent.click(button(`${name}: Pray daily`));
    await typeElsewhere();
    await give(changed({ status }));
    expectLeftAlone(words);
    // To the eye as well: the card has gone.
    expect(screen.getByText(words)).toHaveClass("vf-notice");
    expect(screen.queryByRole("article", { name: "Pray daily" })).not.toBeInTheDocument();
  });

  it("does the same for a goal brought back, or deleted", async () => {
    const { give } = heldBack();
    show([{ ...GOAL, status: "ARCHIVED" }, OTHER]);
    await userEvent.click(button("Archived (1)"));
    await userEvent.click(button("Restore: Pray daily"));
    await typeElsewhere();
    await give(changed({ status: "ACTIVE" }));
    expectLeftAlone("“Pray daily” has been restored.");

    await userEvent.click(button("Delete: Pray daily"));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
    );
    await userEvent.click(elsewhere());
    await give({ body: {} });
    expectLeftAlone("“Pray daily” has been deleted.");
  });

  it("does the same for a goal just created, or saved", async () => {
    const { give } = heldBack();
    show([OTHER]);
    await userEvent.click(button("New goal"));
    await userEvent.type(titleField(), "Pray daily");
    await userEvent.click(button("Start Goal"));
    await typeElsewhere();
    await give({ body: { goal: GOAL } });
    expectLeftAlone("“Pray daily” has been created.");
    expect(heading("Pray daily")).toBeInTheDocument();

    await userEvent.click(button("Edit: Pray daily"));
    await userEvent.type(titleField(), " at noon");
    await userEvent.click(button("Save"));
    await userEvent.click(elsewhere());
    await give(changed({ title: "Pray daily at noon" }));
    expectLeftAlone("“Pray daily” has been created.", "“Pray daily at noon” has been saved.");
    expect(heading("Pray daily at noon")).toBeInTheDocument();
  });

  it("goes by what was pressed, where the press itself moves no focus", async () => {
    // As a screen reader's can: focus is on the other goal the whole time.
    server(() => changed({ status: "ARCHIVED" }));
    show([GOAL, OTHER]);
    act(() => button("Edit: Go to confession").focus());
    fireEvent.click(button("Archive: Pray daily"));
    await waitFor(() => expect(button("Archived (1)")).toHaveFocus());
    expect(said()).toEqual([]);
  });

  it("goes by what was pressed since, where that moved no focus either", async () => {
    const { give } = heldBack();
    show([GOAL, OTHER]);
    act(() => button("Archive: Pray daily").focus());
    fireEvent.click(button("Archive: Pray daily"));
    fireEvent.click(button("Open journal: Go to confession"));
    await give(changed({ status: "ARCHIVED" }));
    expect(button("Archived (1)")).not.toHaveFocus();
    expect(said()).toEqual(["“Pray daily” has been archived."]);
  });

  it("says it again for another goal of the same name", async () => {
    const { give } = heldBack();
    show([GOAL, { ...GOAL, id: "g3" }, OTHER]);
    for (const goal of screen.getAllByRole("button", { name: "Archive: Pray daily" })) {
      fireEvent.click(goal);
    }
    await typeElsewhere();
    await give(changed({ status: "ARCHIVED" }));
    const first = screen.getByText("“Pray daily” has been archived.");
    await give(changed({ status: "ARCHIVED" }));
    expect(first).not.toBeInTheDocument();
    expectLeftAlone("“Pray daily” has been archived.");
  });

  it("does not leave them nowhere when the last notice, which had focus, makes room", async () => {
    const { give } = heldBack();
    show([GOAL, { ...GOAL, id: "g3", title: "Fast" }]);
    fireEvent.click(button("Archive: Fast"));
    fireEvent.click(button("Delete: Pray daily"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await give({ body: {} }, 1);
    expect(screen.getByText("“Pray daily” has been deleted.")).toHaveFocus();
    await give(changed({ status: "ARCHIVED" }));
    expect(screen.getByText("“Fast” has been archived.")).toHaveFocus();
  });

  it("keeps the form open for what has been typed in it since it was sent", async () => {
    const { calls, give } = heldBack();
    show([OTHER]);
    await userEvent.click(button("New goal"));
    await userEvent.type(titleField(), "Pray daily");
    await userEvent.click(button("Start Goal"));
    await userEvent.type(titleField(), " for Anna");
    await give({ body: { goal: GOAL } });
    expect(titleField()).toHaveValue("Pray daily for Anna");
    expect(titleField()).toHaveFocus();
    expect(said()).toEqual(["“Pray daily” has been created."]);
    expect(heading("Pray daily")).toBeInTheDocument();
    // What it says now is another goal.
    await userEvent.click(button("Start Goal"));
    expect(calls[1]!.body).toMatchObject({ title: "Pray daily for Anna" });
    expect(calls[1]!.body!.id).not.toBe(calls[0]!.body!.id);
  });

  it("keeps the editor open likewise, and then sends only what is new", async () => {
    const { calls, give } = heldBack();
    show([GOAL]);
    const description = () => screen.getByRole("textbox", { name: "Description (optional)" });
    await userEvent.click(button("Edit: Pray daily"));
    await userEvent.type(titleField(), " at noon");
    await userEvent.click(button("Save"));
    await userEvent.type(description(), ", kneeling");
    await give(changed({ title: "Pray daily at noon" }));
    expect(description()).toHaveValue("After dinner, kneeling");
    expect(description()).toHaveFocus();
    expect(said()).toEqual(["“Pray daily at noon” has been saved."]);
    await userEvent.click(button("Save"));
    expect(calls[1]!.body).toEqual({
      description: "After dinner, kneeling",
      baseUpdatedAt: GOAL.updatedAt,
    });
    await give(changed({ title: "Pray daily at noon", description: "After dinner, kneeling" }));
    expect(button("Edit: Pray daily at noon")).toHaveFocus();
    expect(screen.getByText("After dinner, kneeling")).toBeInTheDocument();
  });

  it("says a change was saved that was cancelled too late, and shows it", async () => {
    const { give } = heldBack();
    show([GOAL]);
    await userEvent.click(button("Edit: Pray daily"));
    await userEvent.type(titleField(), " at noon");
    await userEvent.click(button("Save"));
    await userEvent.click(button("Cancel"));
    await give(changed({ title: "Pray daily at noon" }));
    expect(heading("Pray daily at noon")).toBeInTheDocument();
    expect(said()).toEqual(["“Pray daily at noon” has been saved."]);
    expect(button("Edit: Pray daily at noon")).toHaveFocus();
  });

  it("leaves an editor alone that was opened after the one it answers was closed", async () => {
    const { calls, give } = heldBack();
    show([GOAL]);
    await userEvent.click(button("Edit: Pray daily"));
    await userEvent.type(titleField(), " at noon");
    await userEvent.click(button("Save"));
    await userEvent.click(button("Cancel"));
    await userEvent.click(button("Edit: Pray daily"));
    await give(changed({ title: "Pray daily at noon" }));
    expect(titleField()).toHaveFocus();
    // Nor does saving it undo what was saved: only what is changed in it is sent.
    const description = screen.getByRole("textbox", { name: "Description (optional)" });
    await userEvent.type(description, ", kneeling");
    await userEvent.click(button("Save"));
    expect(calls[1]!.body).toEqual({
      description: "After dinner, kneeling",
      baseUpdatedAt: GOAL.updatedAt,
    });
  });

  it("opens no editor in a card that is about to go", async () => {
    const { give } = heldBack();
    show([GOAL]);
    await userEvent.click(button("Archive: Pray daily"));
    expect(button("Edit: Pray daily")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(button("Edit: Pray daily"));
    expect(screen.queryByRole("textbox", { name: "Title" })).not.toBeInTheDocument();
    await give({ status: 500 });
    await userEvent.click(button("Edit: Pray daily"));
    expect(titleField()).toHaveFocus();
  });

  it("keeps the card of a goal that has gone while a journal entry begun in it is unsaved", async () => {
    let complete: (answer: Answer) => void = () => {};
    const calls = server(({ method, url }) =>
      url.endsWith("complete") && !calls.some((c) => c.url === "/api/journal")
        ? new Promise((resolve) => (complete = resolve))
        : method === "GET"
          ? { body: { entries: [] } }
          : {
              body: {
                entry: { id: "e1", title: "Today", body: "Grace.", createdAt: "2026-12-12" },
              },
            },
    );
    show([GOAL]);
    await userEvent.click(button("Mark complete: Pray daily"));
    await userEvent.click(button("Open journal: Pray daily"));
    await userEvent.type(screen.getByLabelText("Entry title"), "Today");
    await userEvent.type(screen.getByLabelText(/What did God do/), "Grace.");
    await act(async () => complete(changed({ status: "COMPLETED" })));
    expect(screen.getByRole("alert")).toHaveTextContent("“Pray daily” has been completed.");
    expect(screen.getByLabelText("Entry title")).toHaveValue("Today");
    // It is saved from here, and then the goal goes where finished ones are.
    await userEvent.click(button("Save entry"));
    expect(await screen.findByRole("heading", { name: "Today" })).toBeInTheDocument();
    await userEvent.click(button("Mark complete: Pray daily"));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "View completed goals (1)" })).toHaveFocus(),
    );
  });
});

describe("the list as a whole", () => {
  it("says when there are no goals, with a way to the finished ones if there are any", () => {
    show([], 0);
    expect(screen.getByText("No goals in progress. Create one above.")).toBeInTheDocument();
    cleanup();
    show([], 4);
    expect(screen.getByRole("link", { name: "completed goals" })).toHaveAttribute(
      "href",
      "/profile/goals/completed",
    );
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent ===
            "No goals in progress. Create one above or revisit your completed goals.",
      ),
    ).toBeInTheDocument();
  });

  it("says it could not be read, and never that there is nothing", () => {
    render(<GoalManager read={null} labels={labels} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/This page could not be loaded/);
    expect(screen.queryByText(/No goals in progress/)).not.toBeInTheDocument();
  });

  it("stays as it is when a refresh cannot read it, half-typed text and all", () => {
    const { rerender } = show([GOAL], 2);
    fireEvent.click(button("New goal"));
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: "Re" } });
    rerender(<GoalManager read={null} labels={labels} />);
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Re");
    expect(heading("Pray daily")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View completed goals (2)" })).toBeInTheDocument();
  });

  it("takes the server's count once a refresh lands, and counts nothing twice", async () => {
    server(() => changed({ status: "COMPLETED" }));
    const { rerender } = show([GOAL], 2);
    fireEvent.click(button("Mark complete: Pray daily"));
    await screen.findByRole("link", { name: "View completed goals (3)" });
    rerender(<GoalManager read={{ goals: [], completedCount: 3 }} labels={labels} />);
    expect(screen.getByRole("link", { name: "View completed goals (3)" })).toBeInTheDocument();
  });

  it("comes back as it was left: Back brings the page again as the server first made it", async () => {
    server(({ url }) =>
      url.endsWith("complete") ? changed({ status: "COMPLETED" }) : { body: {} },
    );
    const { read, unmount } = show([GOAL, { ...OTHER, checklist: [step("c5", "Examen")] }], 0);
    fireEvent.click(screen.getByRole("checkbox", { name: "Examen" }));
    fireEvent.click(button("Mark complete: Pray daily"));
    await screen.findByRole("link", { name: "View completed goals (1)" });
    unmount();
    render(<GoalManager read={read} labels={labels} />);
    expect(heading("Pray daily")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Examen" })).toBeChecked();
    expect(screen.getByRole("link", { name: "View completed goals (1)" })).toBeInTheDocument();
  });

  const countAndHeadings = () => [
    screen.getByRole("link", { name: /^View completed goals/ }).textContent,
    ...screen.getAllByRole("heading").map((h) => h.textContent),
  ];

  it("is all read again as long as nothing was touched, as when Back brings an old one", () => {
    const { rerender } = show([GOAL], 2);
    // Since it was read, that goal was finished, and two others deleted from their page.
    rerender(<GoalManager read={{ goals: [OTHER], completedCount: 1 }} labels={labels} />);
    expect(countAndHeadings()).toEqual(["View completed goals (1)", "Go to confession"]);
  });

  it("keeps a change made while it was read again, which that reading may not know of", async () => {
    server(() => changed({ status: "ARCHIVED" }));
    const { rerender } = show([GOAL, OTHER], 2);
    fireEvent.click(button("Archive: Pray daily"));
    await screen.findByRole("button", { name: "Archived (1)" });
    rerender(<GoalManager read={{ goals: [GOAL, OTHER], completedCount: 1 }} labels={labels} />);
    expect(countAndHeadings()).toEqual(["View completed goals (1)", "Go to confession"]);
    expect(button("Archived (1)")).toBeInTheDocument();
  });

  it("keeps a step half typed while it was read again, even in a goal finished elsewhere", () => {
    const { rerender } = show([GOAL], 2);
    fireEvent.input(screen.getByRole("textbox", { name: "Add step" }), {
      target: { value: "Ask Fr. Paul" },
    });
    rerender(<GoalManager read={{ goals: [], completedCount: 3 }} labels={labels} />);
    expect(countAndHeadings()).toEqual(["View completed goals (3)", "Pray daily"]);
    expect(screen.getByRole("textbox", { name: "Add step" })).toHaveValue("Ask Fr. Paul");
  });
});
