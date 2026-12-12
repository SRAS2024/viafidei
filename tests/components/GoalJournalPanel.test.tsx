/**
 * @vitest-environment jsdom
 */
/**
 * A goal's journal panel saves through the same route as the journal, and a journal entry
 * is never lost without a word here either. A lost connection used to throw out of the save
 * with nothing said, and maxLength cut pasted text at the limit, also with nothing said.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

import { GoalJournalPanel } from "@/app/profile/goals/GoalJournalPanel";
import { GoalManager } from "@/app/profile/goals/GoalManager";
import { goalJournalLabels, goalLabels } from "@/app/profile/goals/labels";
import { forgetJournalDraft } from "@/app/profile/journal/journal-save";
import { JOURNAL_BODY_MAX, JOURNAL_TITLE_MAX } from "@/app/profile/journal/limits";
import { localIsoDate } from "@/components/ui/useLocalToday";
import { CLIENT_ID } from "@/lib/content-shared/client-id";
import { createTranslator } from "@/lib/i18n/translator";

const labels = {
  ...goalJournalLabels(createTranslator("en"), "en"),
  titleTooLong: "Title is {count} of {max}.",
  bodyTooLong: "Entry is {count} of {max}.",
  signedOut: "Signed out.",
  logInNewTab: "Log in (opens in a new tab)",
  agreementNeeded: "Please accept the Agreement to keep using your account.",
  acceptNewTab: "Accept the Via Fidei Agreement (opens in a new tab)",
  rateLimited: "Too many saves.",
  saveFailed: "Could not save. Check your connection.",
  serverFailed: "Could not save, for a reason on our side.",
  draftBack: "Your unsaved writing is back.",
  leaveWarning: "Your writing is not saved. Leave now?",
  locale: "en",
};

const ORIGINAL_FETCH = globalThis.fetch;
const fetchMock = vi.fn();

const savedAnswer = () =>
  new Response(
    JSON.stringify({
      ok: true,
      entry: { id: "e1", title: "A title", body: "Some words.", createdAt: "2026-11-07" },
    }),
    { status: 200 },
  );

function browserWouldAsk(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  window.history.pushState({}, "", "/profile/goals");
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  cleanup();
  forgetJournalDraft("goal:g1");
  forgetJournalDraft("goal:g2");
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const titleField = () => screen.getByLabelText("Entry title");
const bodyField = () => screen.getByLabelText(/What did God do/);

function showPanel(goalId = "g1", extra: Partial<typeof labels> = {}) {
  return render(
    <GoalJournalPanel goalId={goalId} initialEntries={[]} open labels={{ ...labels, ...extra }} />,
  );
}

async function fillIn(title = "A title", body = "Some words.") {
  const user = userEvent.setup();
  showPanel();
  fireEvent.change(titleField(), { target: { value: title } });
  fireEvent.change(bodyField(), { target: { value: body } });
  return user;
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Save entry" }));

/** What each save carried. */
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

describe("GoalJournalPanel", () => {
  it("adds the saved entry and empties the form", async () => {
    fetchMock.mockResolvedValueOnce(savedAnswer());
    const user = await fillIn();
    await save(user);
    expect(await screen.findByRole("heading", { name: "A title" })).toBeInTheDocument();
    expect(titleField()).toHaveValue("");
    expect(titleField()).toHaveFocus();
    // So that Back to the journal page, which lists it too, does not bring the list without it.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("sends the entry against its goal", async () => {
    fetchMock.mockResolvedValueOnce(savedAnswer());
    const user = await fillIn();
    await save(user);
    await screen.findByRole("heading", { name: "A title" });
    expect(sent()).toEqual([
      {
        id: expect.stringMatching(CLIENT_ID),
        title: "A title",
        body: "Some words.",
        goalId: "g1",
        // The day it is where the reader is (tests/components/JournalEditor.test.tsx).
        date: localIsoDate(),
      },
    ]);
    expect(fetchMock.mock.calls[0]).toMatchObject(["/api/journal", { method: "POST" }]);
  });

  it("sends the words again under the same id, so that they are saved once", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Load failed"));
    fetchMock.mockImplementation(async () => savedAnswer());
    const user = await fillIn();
    await save(user);
    await screen.findByRole("alert");
    await save(user);
    expect(await screen.findAllByRole("heading", { name: "A title" })).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const [first, second] = sent();
    expect(second).toEqual(first);

    // The same words once more, after they were saved, are another entry.
    fireEvent.change(titleField(), { target: { value: "A title" } });
    fireEvent.change(bodyField(), { target: { value: "Some words." } });
    await save(user);
    await vi.waitFor(() => expect(sent()).toHaveLength(3));
    expect(sent()[2]!.id).not.toBe(first!.id);
  });

  it.each([
    [500, labels.serverFailed],
    [413, labels.serverFailed],
    [429, labels.rateLimited],
    [401, "Signed out."],
  ])("keeps the words on a %i, and says why", async (status, message) => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status }));
    const user = await fillIn();
    await save(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(titleField()).toHaveValue("A title");
    expect(bodyField()).toHaveValue("Some words.");
  });

  it("keeps the words when the connection is lost, and says so", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Load failed"));
    const user = await fillIn();
    await save(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(labels.saveFailed);
    expect(titleField()).toHaveValue("A title");
    expect(bodyField()).toHaveValue("Some words.");
  });

  it("sends a signed-out reader to log in and back to this page", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    const user = await fillIn();
    await save(user);
    const link = await screen.findByRole("link", { name: labels.logInNewTab });
    expect(link).toHaveAttribute("href", "/login?next=/profile/goals");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("does not save twice while a save is on its way", async () => {
    let finish: (res: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)));
    const user = await fillIn();
    await save(user);
    expect(screen.getByRole("button", { name: "Save entry" })).toHaveAttribute("aria-busy", "true");
    await save(user);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(savedAnswer());
    await screen.findByRole("heading", { name: "A title" });
  });

  describe("while a save is on its way", () => {
    async function saveHeldBack() {
      let finish: (res: Response) => void = () => {};
      fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)));
      const user = await fillIn();
      await save(user);
      return { user, finish: () => act(async () => finish(savedAnswer())) };
    }

    it("keeps what is written since, as words not yet saved", async () => {
      const { user, finish } = await saveHeldBack();
      await user.type(bodyField(), " And more.");
      await finish();
      expect(screen.getByRole("heading", { name: "A title" })).toBeInTheDocument();
      expect(titleField()).toHaveValue("A title");
      expect(bodyField()).toHaveValue("Some words. And more.");
      expect(bodyField()).toHaveFocus();
      expect(browserWouldAsk()).toBe(true);
      // Saved in their turn, they are an entry of their own.
      fetchMock.mockResolvedValueOnce(savedAnswer());
      await save(user);
      await vi.waitFor(() => expect(titleField()).toHaveValue(""));
      expect(sent()[1]).toMatchObject({ body: "Some words. And more." });
      expect(sent()[1]!.id).not.toBe(sent()[0]!.id);
      expect(browserWouldAsk()).toBe(false);
    });

    it("leaves a reader who has gone on to something else there", async () => {
      const { user, finish } = await saveHeldBack();
      const elsewhere = document.body.appendChild(document.createElement("input"));
      await user.type(elsewhere, "Ign");
      await finish();
      expect(titleField()).toHaveValue("");
      expect(elsewhere).toHaveFocus();
      // The count is live, and says it was saved.
      expect(screen.getByText(/^Journal · 1$/)).toHaveAttribute("aria-live", "polite");
    });
  });

  it("clears the form even if the answer cannot be read: the entry is saved", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ entries: [] }), { status: 200 }));
    const user = await fillIn();
    await save(user);
    await vi.waitFor(() => expect(titleField()).toHaveValue(""));
    expect(browserWouldAsk()).toBe(false);
    // The list is fetched again, so the entry shows.
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

describe("GoalJournalPanel, opening", () => {
  const panel = (open: boolean) => <GoalJournalPanel goalId="g1" open={open} labels={labels} />;
  const listed = (...entries: object[]) =>
    new Response(JSON.stringify({ entries }), { status: 200 });

  it("shows the goal's entries, each with its own day", async () => {
    // Late in the evening where the reader is, which is the next day in some places.
    const evening = (day: number) => new Date(2026, 10, day, 22).toISOString();
    fetchMock.mockResolvedValueOnce(
      listed(
        // Dated in an app, and written some days later.
        {
          id: "e2",
          title: "Dated",
          body: "Two.",
          createdAt: evening(20),
          entryDate: "2026-11-07T00:00:00.000Z",
        },
        { id: "e1", title: "Undated", body: "One.", createdAt: evening(5) },
      ),
    );
    render(panel(true));
    expect(await screen.findByRole("heading", { name: "Dated" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/journal?goalId=g1&sort=newest&take=200&skip=0",
    ]);
    expect(screen.getByText("Journal · 2")).toBeInTheDocument();
    expect(screen.getByText("Nov 7, 2026")).toBeInTheDocument();
    expect(screen.getByText("Nov 5, 2026")).toBeInTheDocument();
    expect(screen.queryByText("Nov 20, 2026")).not.toBeInTheDocument();
  });

  const entry = (n: number) => ({
    id: `e${n}`,
    title: `Day ${n}`,
    body: "Words",
    createdAt: "2026-11-07T12:00:00.000Z",
  });
  const days = (from: number, to: number) =>
    Array.from({ length: from - to + 1 }, (_, i) => entry(from - i));

  it("reads every one, however many requests that takes", async () => {
    const part = (nextSkip: number | null, entries: object[]) =>
      new Response(JSON.stringify({ entries, nextSkip }), { status: 200 });
    // One was written in an app between the first request and the second, and then come
    // entries so long that an answer holds only a few of them.
    fetchMock.mockResolvedValueOnce(part(200, days(450, 251)));
    fetchMock.mockResolvedValueOnce(part(203, days(251, 249)));
    fetchMock.mockResolvedValueOnce(part(null, days(248, 1)));
    render(panel(true));
    expect(await screen.findByText("Journal · 450")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url.split("&skip=")[1])).toEqual([
      "0",
      "200",
      "203",
    ]);
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(
      days(450, 1).map((day) => day.title),
    );
  });

  // The version of the site before this one still answers while a new one is put up.
  it.each([
    ["does not say where the rest begin", undefined],
    ["says it is where this part began", 0],
  ])("asks once when the answer %s", async (_, nextSkip) => {
    fetchMock.mockImplementation(async () => {
      if (fetchMock.mock.calls.length > 5) throw new Error("asked for ever");
      return Response.json({ entries: days(2, 1), nextSkip });
    });
    render(panel(true));
    expect(await screen.findByText("Journal · 2")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says there are none, or how many, only once it knows", async () => {
    let answer: (res: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
    render(panel(true));
    expect(screen.getByText("Journal")).toBeInTheDocument();
    expect(screen.queryByText(labels.noEntries)).not.toBeInTheDocument();
    answer(listed());
    expect(await screen.findByText(labels.noEntries)).toBeInTheDocument();
    expect(screen.getByText("Journal · 0")).toBeInTheDocument();
  });

  it("keeps an entry saved while the others were still on their way", async () => {
    let first: (res: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (first = resolve)));
    render(panel(true));
    fireEvent.change(titleField(), { target: { value: "A title" } });
    fireEvent.change(bodyField(), { target: { value: "Some words." } });
    fetchMock.mockResolvedValueOnce(savedAnswer());
    fetchMock.mockResolvedValueOnce(
      listed({ ...entry(2), id: "e1", title: "A title" }, { ...entry(1), id: "e0" }),
    );
    await save(userEvent.setup());
    expect(await screen.findByText("Journal · 2")).toBeInTheDocument();
    // The first list, read before it was saved, comes last.
    await act(async () => first(listed({ ...entry(1), id: "e0" })));
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "A title",
      "Day 1",
    ]);
  });

  it.each([
    ["the server fails", () => Promise.resolve(new Response("{}", { status: 500 }))],
    ["no answer comes", () => Promise.reject(new TypeError("Load failed"))],
  ])("says so when %s, and asks again the next time it is opened", async (_, answer) => {
    fetchMock.mockImplementationOnce(answer);
    const { rerender } = render(panel(true));
    expect(await screen.findByRole("alert")).toHaveTextContent(labels.loadFailed);
    expect(screen.queryByText(labels.noEntries)).not.toBeInTheDocument();
    rerender(panel(false));
    fetchMock.mockResolvedValueOnce(listed());
    rerender(panel(true));
    expect(await screen.findByText(labels.noEntries)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("GoalJournalPanel, at the limits", () => {
  it("puts no maxLength on the fields: a browser cuts pasted text at it without a word", () => {
    showPanel();
    expect(titleField()).not.toHaveAttribute("maxlength");
    expect(bodyField()).not.toHaveAttribute("maxlength");
  });

  it("keeps an over-long body whole, says why, and takes focus there, sending nothing", async () => {
    const body = "q".repeat(JOURNAL_BODY_MAX + 10);
    const user = await fillIn("A title", body);
    await save(user);
    expect(bodyField()).toHaveValue(body);
    expect(bodyField()).toHaveFocus();
    expect(bodyField()).toHaveAttribute("aria-invalid", "true");
    expect(bodyField()).toHaveAccessibleDescription("Entry is 100,010 of 100,000.");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps an over-long title whole, says why, and takes focus there", async () => {
    const title = "t".repeat(JOURNAL_TITLE_MAX + 1);
    const user = await fillIn(title, "Some words.");
    await save(user);
    expect(titleField()).toHaveValue(title);
    expect(titleField()).toHaveFocus();
    expect(titleField()).toHaveAccessibleDescription("Title is 201 of 200.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("drops the message as soon as its reason has gone", async () => {
    const user = await fillIn("A title", "q".repeat(JOURNAL_BODY_MAX + 1));
    await save(user);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(bodyField(), { target: { value: "q".repeat(JOURNAL_BODY_MAX) } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(bodyField()).not.toHaveAttribute("aria-invalid");
  });

  it("measures what will be sent, which is trimmed", async () => {
    fetchMock.mockResolvedValueOnce(savedAnswer());
    const user = await fillIn("A title", `${"q".repeat(JOURNAL_BODY_MAX)}   \n`);
    await save(user);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("writes a count in the page's language, not the browser's", async () => {
    const user = userEvent.setup();
    showPanel("g1", { locale: "es" });
    fireEvent.change(titleField(), { target: { value: "A title" } });
    fireEvent.change(bodyField(), { target: { value: "q".repeat(JOURNAL_BODY_MAX + 1) } });
    await save(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Entry is 100.001 of 100.000.");
  });

  it("has no obvious accessibility violations with its message showing", async () => {
    const user = await fillIn("t".repeat(JOURNAL_TITLE_MAX + 1), "q".repeat(JOURNAL_BODY_MAX + 1));
    await save(user);
    const container = document.body.firstElementChild as HTMLElement;
    expect((await axe(container)).violations).toEqual([]);
  });
});

describe("GoalJournalPanel, when the reader leaves", () => {
  it("asks before a link or a reload throws the words away, and only then", async () => {
    showPanel();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const link = document.createElement("a");
    link.href = "/prayers";
    link.addEventListener("click", (event) => event.preventDefault());
    document.body.appendChild(link);
    fireEvent.click(link);
    expect(confirm).not.toHaveBeenCalled();
    expect(browserWouldAsk()).toBe(false);

    fireEvent.change(bodyField(), { target: { value: "Some words." } });
    expect(fireEvent.click(link)).toBe(false);
    expect(confirm).toHaveBeenCalledWith(labels.leaveWarning);
    expect(browserWouldAsk()).toBe(true);
  });

  it("gives the words back when the page returns, with focus on what says so", async () => {
    await fillIn();
    cleanup();
    showPanel();
    const notice = await screen.findByText(labels.draftBack);
    await vi.waitFor(() => expect(notice).toHaveFocus());
    expect(titleField()).toHaveValue("A title");
    expect(bodyField()).toHaveValue("Some words.");
  });

  it("keeps each goal's words to itself", async () => {
    await fillIn();
    cleanup();
    showPanel("g2");
    expect(titleField()).toHaveValue("");
    expect(screen.queryByText(labels.draftBack)).not.toBeInTheDocument();
  });

  it("forgets them once saved", async () => {
    fetchMock.mockResolvedValueOnce(savedAnswer());
    const user = await fillIn();
    await save(user);
    await screen.findByRole("heading", { name: "A title" });
    expect(browserWouldAsk()).toBe(false);
    cleanup();
    showPanel();
    expect(titleField()).toHaveValue("");
  });

  it("opens the goal's panel when its words come back, in the goal's card", async () => {
    await fillIn();
    cleanup();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ entries: [] }), { status: 200 }));
    const goal = {
      id: "g1",
      title: "Pray daily",
      description: null,
      status: "ACTIVE",
      dueDate: null,
      checklist: [],
    };
    render(
      <GoalManager
        read={{ goals: [goal], completedCount: 0 }}
        labels={{ ...goalLabels(createTranslator("en"), "en"), journal: labels }}
      />,
    );
    const notice = await screen.findByText(labels.draftBack);
    await vi.waitFor(() => expect(notice).toHaveFocus());
    expect(bodyField()).toHaveValue("Some words.");
    expect(screen.getByRole("button", { name: "Hide journal: Pray daily" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
