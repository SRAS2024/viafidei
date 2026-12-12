/**
 * @vitest-environment jsdom
 */
/**
 * Changing a journal entry. What is written stays in the form whatever goes wrong, and it never
 * takes the place of newer words: the same entry may have been changed in an app meanwhile. The
 * server here keeps one entry by the rules of src/lib/data/journal.ts, and turns a change down
 * as the real one does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { JournalEntries, type JournalEntryView } from "@/app/profile/journal/JournalEntries";
import { forgetJournalDraft } from "@/app/profile/journal/journal-save";
import { journalLabels } from "@/app/profile/journal/labels";
import { JOURNAL_BODY_MAX } from "@/app/profile/journal/limits";
import { CLIENT_ID } from "@/lib/content-shared/client-id";
import { changedElsewhere, jsonError, jsonOk } from "@/lib/http/responses";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const labels = journalLabels(createTranslator("en"), "en", false);

type Entry = Pick<JournalEntryView, "id" | "title" | "body" | "updatedAt" | "goalId">;
const START = "2026-12-12T10:00:00.000Z";
const FIRST: Entry = {
  id: "e1",
  title: "A title",
  body: "Some words.",
  updatedAt: START,
  goalId: "g1",
};

/** The entry as the account has it; null once it is deleted. And those saved beside it. */
let stored: Entry | null;
let made: Entry[];
let clock: number;
const now = () => new Date((clock += 1000)).toISOString();

/** A change made in an app, or in another window. */
function elsewhere(change: Partial<Entry>): Entry {
  stored = { ...stored!, ...change, updatedAt: now() };
  return stored;
}

type Call = { method: string; url: string; body: Record<string, unknown> };
let calls: Call[];
/**
 * What becomes of the next requests, in turn: refused with a status, done but with the answer
 * lost on the way, or answered only once a promise has settled.
 */
let fates: (number | "lost" | Promise<void>)[];

function change({ baseUpdatedAt, ...words }: Record<string, unknown>): Response {
  if (!stored) return jsonError("not_found");
  const same = Object.entries(words).every(([name, value]) => stored![name as "body"] === value);
  if (!same) {
    if (stored.updatedAt > String(baseUpdatedAt)) return changedElsewhere({ entry: stored });
    stored = { ...stored, ...words, updatedAt: now() };
  }
  return jsonOk({ entry: stored });
}

function create({ id, title, body, goalId }: Record<string, unknown>): Response {
  const entry = { id, title, body, goalId: goalId ?? null, updatedAt: now() } as Entry;
  if (!made.some((e) => e.id === id)) made.push(entry);
  return jsonOk({ entry });
}

const view = (entry: Entry): JournalEntryView => ({
  ...entry,
  isFavorite: false,
  date: "2026-12-07",
  dateInWords: "December 7, 2026",
});

const page = (entries: Entry[], locale: Locale = "en") => (
  <JournalEntries
    draftKey="new:u1"
    filters={null}
    read={entries.map(view)}
    labels={journalLabels(createTranslator(locale), locale, false)}
  />
);

const button = (name: string) => screen.getByRole("button", { name });
const titleField = () => screen.getByLabelText("Title");
const bodyField = () => screen.getByLabelText("Body");
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(button("Save"));
const fill = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
/** What has been said where no focus goes. */
const said = () =>
  screen.getAllByRole("status").flatMap(({ textContent }) => (textContent ? [textContent] : []));

/** The page as the server read it, with the entry's form open. */
async function openEdit(entry: Entry = FIRST) {
  stored = entry;
  const user = userEvent.setup();
  const { container, rerender } = render(page([entry]));
  await user.click(button(`Edit: ${entry.title}`));
  return {
    user,
    container,
    /** The answer to a refresh: the entries as they are by then. */
    readAgain: (entries: Entry[] = stored ? [stored] : []) => rerender(page(entries)),
  };
}

/** Asks whether the browser's own "leave this page?" would come up now. */
function browserWouldAsk(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  refresh.mockReset();
  calls = [];
  fates = [];
  made = [];
  clock = Date.parse(START);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ method: init.method!, url, body });
    const fate = fates.shift();
    if (typeof fate === "number") return Response.json({ ok: false }, { status: fate });
    const answer = init.method === "POST" ? create(body) : change(body);
    if (fate === "lost") throw new TypeError("Load failed");
    await fate;
    return answer;
  });
});

afterEach(() => {
  cleanup();
  for (const key of ["new:u1", "entry:e1", "entry:e2"]) forgetJournalDraft(key);
  window.sessionStorage.clear();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("changing an entry", () => {
  it("sends what was changed alone, with the version it was changed on, and goes back to the button", async () => {
    const { user } = await openEdit();
    await user.type(bodyField(), " More.");
    await save(user);
    expect(calls).toEqual([
      {
        method: "PATCH",
        url: "/api/journal/e1",
        body: { body: "Some words. More.", baseUpdatedAt: START },
      },
    ]);
    expect(button("Edit: A title")).toHaveFocus();
    expect(said()).toEqual([]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("closes without a request when nothing was changed", async () => {
    const { user } = await openEdit();
    fill(titleField(), "A title ");
    await save(user);
    expect(button("Edit: A title")).toHaveFocus();
    expect(calls).toEqual([]);
  });

  // The apps keep an entry that is its title alone. Its Save button was off here until words
  // were added, so a slip in its title could not be corrected.
  it("corrects an entry that is its title alone, and asks for a title that shows", async () => {
    const { user } = await openEdit({ ...FIRST, title: "Thanksgiivng", body: "" });
    fill(titleField(), "Thanksgiving");
    await save(user);
    expect(stored).toMatchObject({ title: "Thanksgiving", body: "" });

    await user.click(button("Edit: Thanksgiving"));
    for (const nothing of ["", "  ", "​"]) {
      fill(titleField(), nothing);
      expect(button("Save")).toBeDisabled();
    }
  });

  describe("while a save is on its way", () => {
    async function saveHeldBack() {
      let finish = () => {};
      fates.push(new Promise<void>((resolve) => (finish = resolve)));
      const { user } = await openEdit();
      await user.type(bodyField(), " More.");
      await save(user);
      expect(said()).toEqual([]);
      return { user, finish: () => act(async () => finish()) };
    }

    it("keeps what is written since, as words not yet saved, and says what was", async () => {
      const { user, finish } = await saveHeldBack();
      await user.type(bodyField(), " And more.");
      await finish();
      expect(bodyField()).toHaveValue("Some words. More. And more.");
      expect(bodyField()).toHaveFocus();
      expect(said()).toEqual(["Entry saved."]);
      expect(browserWouldAsk()).toBe(true);
      const saved = stored!.updatedAt;
      await save(user);
      expect(button("Edit: A title")).toHaveFocus();
      // Said by the button itself this time, so no longer there.
      expect(said()).toEqual([]);
      expect(calls[1]!.body).toEqual({ body: "Some words. More. And more.", baseUpdatedAt: saved });
    });

    it("leaves a reader who has gone on to something else there, and tells them", async () => {
      const { user, finish } = await saveHeldBack();
      const other = document.body.appendChild(document.createElement("input"));
      await user.type(other, "Ign");
      await finish();
      expect(button("Edit: A title")).toBeInTheDocument();
      expect(other).toHaveFocus();
      expect(said()).toEqual(["Entry saved."]);
      await user.click(button("Edit: A title"));
      expect(said()).toEqual([]);
    });
  });

  it("closes once an entry is saved whose line breaks a text field writes differently", async () => {
    const { user } = await openEdit({ ...FIRST, body: "One.\r\nTwo." });
    await user.type(titleField(), "!");
    await save(user);
    expect(button("Edit: A title!")).toHaveFocus();
    expect(calls[0]!.body).toEqual({ title: "A title!", baseUpdatedAt: START });
  });

  it("keeps an over-long body, says why, and takes focus there, sending nothing", async () => {
    const { user } = await openEdit();
    const body = "x".repeat(JOURNAL_BODY_MAX + 1);
    fill(bodyField(), body);
    await save(user);
    expect(bodyField()).toHaveValue(body);
    expect(bodyField()).toHaveFocus();
    expect(bodyField()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(calls).toEqual([]);
    fill(bodyField(), "Shorter.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    [500, labels.serverFailed],
    [429, labels.rateLimited],
    [401, labels.signedOut],
    // Somebody else has logged in here since the page was opened.
    [403, labels.signedOut],
  ])("keeps the words on a %i and says why", async (status, message) => {
    fates.push(status);
    const { user } = await openEdit();
    await user.type(bodyField(), " More.");
    await save(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(bodyField()).toHaveValue("Some words. More.");
  });

  it("keeps the words when the connection is lost, and says so", async () => {
    fates.push("lost");
    const { user } = await openEdit();
    await user.type(bodyField(), " More.");
    await save(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(labels.saveFailed);
    expect(bodyField()).toHaveValue("Some words. More.");
  });

  it("asks before a reload throws away an unsaved change", async () => {
    await openEdit();
    expect(browserWouldAsk()).toBe(false);
    fill(bodyField(), "Changed.");
    expect(browserWouldAsk()).toBe(true);
  });

  it("asks nothing once a change has been taken back: the entry itself is safe", async () => {
    await openEdit();
    fill(bodyField(), "Changed.");
    fill(bodyField(), "Some words.");
    expect(browserWouldAsk()).toBe(false);
  });

  it("asks before a link takes the reader away from a change", async () => {
    await openEdit();
    fill(bodyField(), "Changed.");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const link = document.createElement("a");
    link.href = "/prayers";
    document.body.appendChild(link);
    expect(fireEvent.click(link)).toBe(false);
    expect(confirm).toHaveBeenCalledWith(labels.leaveWarning);
  });

  it("gives a change back when the page returns, with focus on what says so", async () => {
    await openEdit();
    fill(bodyField(), "Changed.");
    cleanup();
    render(page([FIRST]));
    expect(await screen.findByLabelText("Body")).toHaveValue("Changed.");
    await waitFor(() => expect(screen.getByText(labels.draftBack)).toHaveFocus());
  });

  it("forgets the change once saved or cancelled", async () => {
    const { user } = await openEdit();
    fill(bodyField(), "Changed.");
    await save(user);
    expect(browserWouldAsk()).toBe(false);

    await user.click(button("Edit: A title"));
    fill(bodyField(), "Changed again.");
    await user.click(button("Cancel"));
    expect(browserWouldAsk()).toBe(false);
  });

  it("keeps each entry's change to itself", async () => {
    await openEdit();
    fill(bodyField(), "Changed.");
    cleanup();
    render(page([{ ...FIRST, id: "e2", title: "Another" }]));
    expect(button("Edit: Another")).toBeInTheDocument();
    expect(screen.queryByLabelText("Body")).not.toBeInTheDocument();
  });

  // The form kept the words it was first given: opened again after the entry had been changed
  // in an app, it showed the old ones, and saving them undid that change.
  it("opens with the newest words there are: those just saved, or those the page has read since", async () => {
    const { user, readAgain } = await openEdit();
    fill(titleField(), "Mine");
    await save(user);
    await user.click(button("Edit: Mine"));
    expect(titleField()).toHaveValue("Mine");
    await user.click(button("Cancel"));

    elsewhere({ title: "From the app", body: "Written on the phone." });
    readAgain();
    await user.click(button("Edit: From the app"));
    expect(titleField()).toHaveValue("From the app");
    expect(bodyField()).toHaveValue("Written on the phone.");
  });
});

describe("an entry that was changed elsewhere while its form was open", () => {
  const notice = () => screen.findByText(labels.changedElsewhere);

  /** Both changed the same words, and Save was pressed here last. */
  async function bothChanged() {
    const opened = await openEdit();
    await opened.user.type(bodyField(), " Written here.");
    const newer = elsewhere({ body: "Written on the phone." });
    await save(opened.user);
    expect(await notice()).toHaveFocus();
    return { ...opened, newer };
  }

  it("leaves the newer words alone, keeps these in the form, and says both", async () => {
    const { container, newer, readAgain } = await bothChanged();
    expect(stored).toEqual(newer);
    expect(bodyField()).toHaveValue("Some words. Written here.");
    expect(browserWouldAsk()).toBe(true);
    expect(button(labels.saveAsNew)).toBeEnabled();
    expect(button(labels.newer.look)).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
    // The entry above the form is the newer one as soon as the page has been read again, and
    // that takes nothing away from what is written here.
    expect(refresh).toHaveBeenCalledTimes(1);
    readAgain();
    expect(screen.getByText("Written on the phone.")).toBeInTheDocument();
    expect(bodyField()).toHaveValue("Some words. Written here.");
  });

  it("says it again, in a notice of its own, when Save is pressed again without a look", async () => {
    const { user, newer } = await bothChanged();
    const first = await notice();
    await save(user);
    expect(first).not.toBeInTheDocument();
    expect(await notice()).toHaveFocus();
    expect(stored).toEqual(newer);
  });

  it("saves these as a new entry, on the same day and with the same goal, and says so", async () => {
    const { user, newer, readAgain } = await bothChanged();
    await user.click(button(labels.saveAsNew));
    expect(calls.at(-1)).toEqual({
      method: "POST",
      url: "/api/journal",
      body: {
        id: expect.stringMatching(CLIENT_ID),
        title: "A title",
        body: "Some words. Written here.",
        date: "2026-12-07",
        goalId: "g1",
      },
    });
    expect(stored).toEqual(newer);
    expect(screen.getByText("Saved as a new entry.")).toHaveFocus();
    expect(screen.queryByLabelText("Body")).not.toBeInTheDocument();
    expect(browserWouldAsk()).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(2);

    readAgain([made[0]!, stored!]);
    const titles = screen.getAllByRole("heading", { level: 2 });
    expect(titles.map((h) => h.textContent)).toEqual(["A title", "A title"]);
    // Opened again, the first is the newer one.
    await user.click(screen.getAllByRole("button", { name: "Edit: A title" })[1]!);
    expect(bodyField()).toHaveValue("Written on the phone.");
    expect(screen.queryByText(labels.changedElsewhere)).not.toBeInTheDocument();
  });

  it("makes one new entry of two presses, the answer to the first having been lost", async () => {
    const { user } = await bothChanged();
    fates.push("lost");
    await user.click(button(labels.saveAsNew));
    expect(await screen.findByRole("alert")).toHaveTextContent(labels.saveFailed);
    await user.click(button(labels.saveAsNew));
    expect(await screen.findByText("Saved as a new entry.")).toHaveFocus();
    expect(made).toHaveLength(1);
  });

  it("shows the newer version, and then saves over it, for now it has been seen", async () => {
    const { user, container, newer } = await bothChanged();
    const look = button(labels.newer.look);
    await user.click(look);
    expect(look).toHaveAttribute("aria-expanded", "true");
    expect(look).toHaveFocus();
    const shown = screen.getByRole("region", { name: "The newer version" });
    expect(document.getElementById(look.getAttribute("aria-controls")!)).toContainElement(shown);
    expect(shown).toHaveTextContent("A title");
    expect(shown).toHaveTextContent("Written on the phone.");
    expect(shown).toHaveTextContent("If you save now, what you wrote takes its place.");
    // However long it is, the keyboard can go through it.
    expect(shown).toHaveAttribute("tabindex", "0");
    expect((await axe(container)).violations).toEqual([]);

    await user.type(bodyField(), " And what the phone had.");
    await save(user);
    expect(calls.at(-1)!.body).toEqual({
      body: "Some words. Written here. And what the phone had.",
      baseUpdatedAt: newer.updatedAt,
    });
    expect(stored!.body).toBe("Some words. Written here. And what the phone had.");
    expect(button("Edit: A title")).toHaveFocus();
  });

  it("says it again when there is yet another version, which nobody here has seen", async () => {
    const { user } = await bothChanged();
    await user.click(button(labels.newer.look));
    const third = elsewhere({ body: "Written on the phone, twice." });
    await save(user);
    expect(await notice()).toHaveFocus();
    expect(stored).toEqual(third);
    expect(button(labels.newer.look)).toHaveAttribute("aria-expanded", "false");
    await user.click(button(labels.newer.look));
    expect(screen.getByRole("region", { name: "The newer version" })).toHaveTextContent("twice");
  });

  it("asks nothing where the two changed different words: both stay", async () => {
    const { user } = await openEdit();
    fill(titleField(), "Written here");
    const newer = elsewhere({ body: "Written on the phone." });
    await save(user);
    expect(button("Edit: Written here")).toHaveFocus();
    expect(stored).toMatchObject({ title: "Written here", body: "Written on the phone." });
    expect(calls.map(({ body }) => body)).toEqual([
      { title: "Written here", baseUpdatedAt: START },
      { title: "Written here", baseUpdatedAt: newer.updatedAt },
    ]);
  });

  it("puts the newer words in a field that was not changed here", async () => {
    const { user } = await openEdit();
    await user.type(bodyField(), " Written here.");
    elsewhere({ title: "From the app", body: "Written on the phone." });
    await save(user);
    await notice();
    expect(titleField()).toHaveValue("From the app");
    expect(bodyField()).toHaveValue("Some words. Written here.");
  });

  it("takes nothing it saved itself for somebody else's, though the answer was lost", async () => {
    const { user } = await openEdit();
    fates.push("lost");
    await user.type(bodyField(), " One.");
    await save(user);
    await screen.findByRole("alert");
    expect(stored!.body).toBe("Some words. One.");
    await user.type(bodyField(), " Two.");
    await save(user);
    expect(stored!.body).toBe("Some words. One. Two.");
    expect(button("Edit: A title")).toHaveFocus();
  });

  it("tells a reader who is somewhere else by then, and leaves them there", async () => {
    let finish = () => {};
    const { user } = await openEdit();
    await user.type(bodyField(), " Written here.");
    elsewhere({ body: "Written on the phone." });
    fates.push(new Promise<void>((resolve) => (finish = resolve)));
    await save(user);
    const other = document.body.appendChild(document.createElement("input"));
    await user.type(other, "Ign");
    await act(async () => finish());
    expect(other).toHaveFocus();
    expect(said()).toEqual([labels.changedElsewhere]);
  });

  it("gives unsaved words back onto the entry as it is by then, and still asks at Save", async () => {
    const { user } = await openEdit();
    await user.type(bodyField(), " Written here.");
    cleanup();
    const newer = elsewhere({ title: "From the app", body: "Written on the phone." });
    render(page([newer]));
    expect(await screen.findByLabelText("Body")).toHaveValue("Some words. Written here.");
    expect(titleField()).toHaveValue("From the app");
    await save(userEvent.setup());
    expect(await notice()).toHaveFocus();
    expect(calls).toEqual([]);
    expect(stored).toEqual(newer);
  });

  it("does the same after a reload, which leaves only what this tab has stored", async () => {
    window.sessionStorage.setItem(
      "vf-journal-draft:entry:e1",
      JSON.stringify({
        title: "A title",
        body: "Some words. Written here.",
        opened: { title: "A title", body: "Some words." },
      }),
    );
    stored = FIRST;
    render(page([elsewhere({ title: "From the app" })]));
    expect(await screen.findByLabelText("Title")).toHaveValue("From the app");
    await save(userEvent.setup());
    expect(stored).toMatchObject({ title: "From the app", body: "Some words. Written here." });
  });

  it("does not open a form for words that were saved after all", async () => {
    const { user } = await openEdit();
    fates.push("lost");
    await user.type(bodyField(), " Written here.");
    await save(user);
    await screen.findByRole("alert");
    cleanup();
    render(page([stored!]));
    expect(button("Edit: A title")).toBeInTheDocument();
    expect(screen.queryByLabelText("Body")).not.toBeInTheDocument();
    expect(browserWouldAsk()).toBe(false);
  });

  it.each(SUPPORTED_LOCALES)("speaks %s throughout", async (locale) => {
    stored = FIRST;
    const words = journalLabels(createTranslator(locale), locale, false);
    const { container } = render(page([FIRST], locale));
    const user = userEvent.setup();
    // The colon between the two is the language's own.
    await user.click(
      screen.getByRole("button", {
        name: (name) => name.startsWith(words.edit) && name.endsWith("A title"),
      }),
    );
    await user.type(screen.getByLabelText(words.body), " Written here.");
    elsewhere({ body: "Written on the phone." });
    await user.click(button(words.save));
    expect(await screen.findByText(words.changedElsewhere)).toHaveFocus();
    await user.click(button(words.newer.look));
    expect(screen.getByRole("region", { name: words.newer.heading })).toBeInTheDocument();
    if (locale === "en") return;
    for (const english of ["changed", "newer", "Save", "entry"]) {
      expect(container.textContent).not.toContain(english);
    }
  });
});

describe("an entry that was deleted elsewhere while its form was open", () => {
  async function deleted() {
    const opened = await openEdit();
    await opened.user.type(bodyField(), " Written here.");
    stored = null;
    await save(opened.user);
    expect(await screen.findByText(labels.goneElsewhere)).toHaveFocus();
    return opened;
  }

  it("keeps the words, says so, and saves them as a new one", async () => {
    const { user, container, readAgain } = await deleted();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: labels.newer.look })).not.toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
    // Not even a page read again takes them away.
    readAgain();
    expect(bodyField()).toHaveValue("Some words. Written here.");

    await user.click(button(labels.saveAsNew));
    expect(made).toMatchObject([{ title: "A title", body: "Some words. Written here." }]);
    expect(screen.getByText("Saved as a new entry.")).toHaveFocus();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    readAgain(made);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("A title");
  });

  it("lets them go with Cancel, and then the entry goes too", async () => {
    const { user } = await deleted();
    await user.click(button("Cancel"));
    expect(screen.getByText("“A title” has been deleted.")).toHaveFocus();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(browserWouldAsk()).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("an entry whose form holds unsaved words, when the page is read again without it", () => {
  const entry = (id: string): Entry => ({ ...FIRST, id, title: id });
  const titles = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

  // A new entry moves the last of a page to the next one, and one can be deleted in an app.
  it("stays where it was, with the reader in it, until they are saved", async () => {
    const user = userEvent.setup();
    const { rerender } = render(page([entry("e1"), entry("e2"), entry("e3")]));
    await user.click(button("Edit: e2"));
    await user.type(bodyField(), " Written here.");
    rerender(page([entry("e0"), entry("e1"), entry("e3")]));
    expect(titles()).toEqual(["e0", "e1", "e2", "e3"]);
    expect(bodyField()).toHaveValue("Some words. Written here.");
    expect(bodyField()).toHaveFocus();
    await user.click(button("Cancel"));
    rerender(page([entry("e0"), entry("e1"), entry("e3"), entry("e4")]));
    expect(titles()).toEqual(["e0", "e1", "e3", "e4"]);
  });
});
