/**
 * The journal written for a goal (1.4, design D5): its entries on the goal's page with New
 * entry, each read, changed and deleted on pages of the Profile tab, as in Saved › Journals; and
 * what changed in the journal itself: an entry sent again is never written twice, the Agreement
 * that waits is said as it is and opened, a journal that could not be read or deleted does not
 * say that it was not saved, and an entry whose goal has gone is not lost.
 */
import { router } from "expo-router";
import { act, fireEvent, screen, waitFor, within } from "expo-router/testing-library";
import { ActionSheetIOS, Alert } from "react-native";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { signOut } from "@/account";
import { ApiError } from "@/api/errors";
import { refreshGoals } from "@/goals/actions";
import { translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import {
  deleteJournal,
  refreshGoalJournals,
  refreshJournals,
  saveJournal,
} from "@/journal/actions";
import type { JournalFields } from "@/journal/model";
import type { JournalDraft } from "@/journal/unsent";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import { draftToOpen, forgetJournals, NEW_DRAFT, newDraftKey, useJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";

import {
  acceptTheAgreement,
  AGREEMENT,
  answer,
  landedOn,
  listen,
  onDevice,
  openAt,
  press,
  pressOf,
  question,
  quiet,
  said,
  settle,
  stayedInTheApp,
  type,
} from "./support/app";
import { GoalsServer, OFFLINE, TOO_MANY } from "./support/goals-server";
import { holdThePage, letGo } from "./support/nav";
import { internet } from "./support/network";
import { stands } from "./support/reader";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/routes/nav", () => jest.requireActual("./support/nav").withHeldBack);
const mockSend = jest.fn();
const mockAccept = jest.fn(async () => undefined);
const mockAgreement = () => AGREEMENT;
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new Err("offline", 0);
      },
      store: async () => undefined,
      send: (...a: unknown[]) => mockSend(...a),
    }),
    getAccountApi: () => ({
      agreement: async () => mockAgreement(),
      agreementCheck: async () => ({ doc: mockAgreement(), state: "live" }),
      acceptAgreement: () => mockAccept(),
      me: async () => null,
      logout: async () => undefined,
      settings: async () => null,
      patchSettings: async () => null,
      favorites: async () => [],
      savedReadings: async () => [],
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

/** The signed-in member of signedInForTests(). */
const ME = "test-member";
const GOAL = "/profile/goals/g1";
const journals = () => useJournals.getState();

let server: GoalsServer;
beforeEach(async () => {
  server = new GoalsServer();
  server.add({ id: "g1", title: "Fast" });
  mockSend.mockReset().mockImplementation(server.send);
  mockAccept.mockReset().mockImplementation(async () => {
    server.held = false;
  });
  resetAgreementPrompt();
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
  });
});
afterEach(async () => {
  letGo();
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** The goal's page, opened from the list, as a member opens it. */
async function openGoal() {
  const app = await openAt("/profile/goals");
  await press("goal-g1");
  await settle();
  expect(app.getPathname()).toBe(GOAL);
  quiet();
  return app;
}
/** Saves a new entry as its form does. */
const write = (fields: JournalFields, id: string | null = null) =>
  saveJournal({
    ...{ fields, entry: null, id, goalId: null, key: NEW_DRAFT },
    opened: { title: "", body: "", date: fields.date },
  });
/** Chooses from a journal's ⋯ menu (iOS's own action sheet). */
async function choose(option: "Edit" | "Delete") {
  const sheet = jest
    .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
    .mockImplementation(() => undefined);
  await press("journal-more");
  const [config, pick] = sheet.mock.lastCall!;
  await act(async () => pick((config.options as string[]).indexOf(option)));
}

describe("on the goal's page", () => {
  it("its entries are cards, the newest first, after New entry; nobody else's are there", async () => {
    server.write({ id: "j1", title: "Day one", date: "2026-12-01", goalId: "g1" });
    server.write({ id: "j2", title: "Day two", date: "2026-12-02", goalId: "g1" });
    server.write({ id: "j3", title: "A quiet day", date: "2026-12-03" });
    await openGoal();
    const page = within(screen.getByTestId("screen-goal"));
    expect(page.getByRole("header", { name: "Journals" })).toBeTruthy();
    expect(page.getByTestId("goal-journal-new").props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "New entry",
      accessibilityHint: "Opens a blank journal to write in.",
    });
    expect(page.getAllByTestId(/^journal-j\d$/).map((c) => c.props.accessibilityLabel)).toEqual([
      "Day two. December 2, 2026",
      "Day one. December 1, 2026",
    ]);
    expect(page.queryByTestId("goal-journal-empty")).toBeNull();
    expect(mockSend).toHaveBeenCalledWith(
      "GET",
      "/me/journal?goalId=g1&page=1&pageSize=100",
      undefined,
      { auth: true },
    );
  });

  it("New entry is written for the goal, in the same tab, and Back is the goal", async () => {
    const app = await openGoal();
    await press("goal-journal-new");
    await settle();
    expect(app.getPathname()).toBe(`${GOAL}/journal/new`);
    expect(landedOn()).toBe("screen-title");
    expect(screen.getByRole("header", { name: "New entry" })).toBeTruthy();
    await type("journal-title", "Day one");
    await type("journal-body", "Bread and water.");
    quiet();
    await press("journal-save");
    await settle();
    expect(server.entries).toMatchObject([
      { title: "Day one", body: "Bread and water.", date: todayHere(), goalId: "g1" },
    ]);
    expect(app.getPathname()).toBe(GOAL);
    expect(said()).toEqual(["Journal saved."]);
    expect(landedOn()).toBe("goal-journal-new");
    expect(screen.getByTestId(`journal-${server.entries[0]!.id}`)).toBeTruthy();
    // It is in the member's journals too, as on the website.
    expect(journals().entries).toHaveLength(1);
    stayedInTheApp();
  });

  it("an entry opens, is changed and deleted, and each way back is where it was", async () => {
    server.write({ id: "j1", title: "Day one", body: "Bread.", date: "2026-12-01", goalId: "g1" });
    server.write({ id: "j2", title: "Day two", date: "2026-12-02", goalId: "g1" });
    const app = await openGoal();
    await press("journal-j2");
    await settle();
    expect(app.getPathname()).toBe(`${GOAL}/journal/j2`);
    expect(landedOn()).toBe("screen-title");
    await choose("Edit");
    await settle();
    expect(app.getPathname()).toBe(`${GOAL}/journal/j2/edit`);
    await type("journal-title", "The second day");
    await press("journal-save");
    await settle();
    expect(app.getPathname()).toBe(`${GOAL}/journal/j2`);
    expect(screen.getByRole("header", { name: "The second day" })).toBeTruthy();
    expect(server.entries.find((e) => e.id === "j2")).toMatchObject({ goalId: "g1" });
    quiet();
    await choose("Delete");
    expect(question().title).toBe("Delete “The second day”?");
    await answer("Delete");
    await settle();
    expect(app.getPathname()).toBe(GOAL);
    expect(said()).toEqual(["Journal deleted."]);
    expect(screen.queryByTestId("journal-j2")).toBeNull();
    // Its card has gone: on to the one after it.
    expect(landedOn()).toBe("journal-j1");
  });

  it("offline the entries are read from the phone", async () => {
    server.write({ id: "j1", title: "Day one", body: "Bread.", goalId: "g1" });
    await openGoal();
    server.down = OFFLINE;
    await press("journal-j1");
    await settle();
    expect(screen.getByLabelText("Bread.")).toBeTruthy();
  });

  it("an entry that is not on the phone opens by itself when the internet is back", async () => {
    server.write({ id: "j1", title: "Day one", body: "Bread.", goalId: "g1" });
    server.down = OFFLINE;
    await openAt(`${GOAL}/journal/j1`);
    expect(screen.getByTestId("load-problem")).toBeTruthy();
    server.down = null;
    quiet();
    await internet(true);
    await settle();
    expect(screen.getByRole("header", { name: "Day one" })).toBeTruthy();
    expect(landedOn()).toBe("screen-title");
  });

  it("an entry being deleted stays drawn as it was until its page has closed; busy meanwhile", async () => {
    server.write({ id: "j1", title: "Day one", body: "Bread.", goalId: "g1" });
    await openGoal();
    await press("journal-j1");
    await settle();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    expect(screen.getByTestId("journal-more")).toBeEnabled();
    await choose("Delete");
    await answer("Delete");
    await settle();
    // The answer is slow: the menu says it is busy, and cannot ask for it again.
    expect(stands(screen.getByTestId("journal-more"))).toMatchObject({ busy: true });
    expect(screen.getByTestId("journal-more")).toBeDisabled();
    expect(server.asked("DELETE")).toHaveLength(1);
    const closing = holdThePage();
    quiet();
    await act(async () => go());
    await settle();
    expect(closing()).toBe(1);
    const page = within(screen.getByTestId("screen-journal"));
    expect(page.getByRole("header", { name: "Day one" })).toBeTruthy();
    expect(page.getByLabelText("Bread.")).toBeTruthy();
    expect(page.queryByTestId("journal-gone")).toBeNull();
    expect(said()).toEqual(["Journal deleted."]);
    expect(server.entries).toEqual([]);
  });

  it("left while it is being deleted: the page in front stays, and the member is told", async () => {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    const app = await openGoal();
    await press("journal-j1");
    await settle();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await choose("Delete");
    await answer("Delete");
    await fireEvent.press(within(screen.getByTestId("screen-journal")).getByTestId("header-back"));
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe(GOAL);
    expect(said()).toEqual(["Journal deleted."]);
    expect(screen.queryByTestId("journal-j1")).toBeNull();
  });

  it("a double press on ⋯ opens one menu, and one on its Delete asks one question", async () => {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    await openGoal();
    await press("journal-j1");
    await settle();
    const twice = async (testID: string) => {
      const run = pressOf(screen.getByTestId(testID));
      await act(async () => {
        run();
        run();
      });
    };
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await twice("journal-more");
    expect(sheet).toHaveBeenCalledTimes(1);
    // Android has the app's own sheet.
    await onDevice({ os: "android", width: 412 }, async () => {
      await settle();
      await press("journal-more");
      await twice("journal-menu-delete");
      await settle();
      expect(Alert.alert).toHaveBeenCalledTimes(1);
    });
  });

  it("a completed goal keeps its entries to read, and takes no new one", async () => {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    await server.send("POST", "/me/goals/g1/complete");
    await openAt("/profile/goals?list=completed");
    await press("goal-g1");
    await settle();
    expect(screen.getByTestId("journal-j1")).toBeTruthy();
    expect(screen.queryByTestId("goal-journal-new")).toBeNull();
  });

  it("an entry of a goal in Saved is the same entry; its pages stay in the Saved tab", async () => {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    const app = await openAt("/saved/journals");
    await press("journal-j1");
    await settle();
    expect(app.getPathname()).toBe("/saved/journals/j1");
    await choose("Edit");
    await settle();
    expect(app.getPathname()).toBe("/saved/journals/j1/edit");
  });
});

describe("a save that does not work", () => {
  async function writeOne() {
    const app = await openGoal();
    await press("goal-journal-new");
    await settle();
    await type("journal-title", "Day one");
    quiet();
    return app;
  }

  it("a fault of the server: every word stays, and Try again writes the one entry as it is then", async () => {
    const app = await writeOne();
    server.down = new ApiError("server_error", 500);
    await press("journal-save");
    await settle();
    expect(app.getPathname()).toBe(`${GOAL}/journal/new`);
    expect(said()).toEqual([expect.stringMatching(/because of a problem on our side/)]);
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Day one");
    const [first] = server.bodies;
    server.down = null;
    // Changed before it is sent again: the one entry says what is written now.
    await type("journal-title", "The first day");
    await press("journal-retry");
    await settle();
    expect(app.getPathname()).toBe(GOAL);
    expect(server.entries).toMatchObject([
      { id: first!.body.id, title: "The first day", goalId: "g1" },
    ]);
    expect(journals()).toMatchObject({ drafts: {}, waiting: [] });
  });

  it("the same failure again is said again, and Try again keeps its place", async () => {
    await writeOne();
    server.down = new ApiError("server_error", 500);
    await press("journal-save");
    await settle();
    quiet();
    await press("journal-retry");
    await settle();
    expect(said()).toEqual([expect.stringMatching(/because of a problem on our side/)]);
    expect(screen.getByTestId("journal-retry")).toBeTruthy();
    expect(landedOn()).toBeUndefined();
  });

  it("pressed twice before the page draws again, one entry is written", async () => {
    await writeOne();
    const save = pressOf(screen.getByTestId("journal-save"));
    await act(async () => {
      save();
      save();
    });
    await settle();
    expect(server.entries).toHaveLength(1);
  });

  it("pressed again while the page is closing, nothing more is written", async () => {
    await writeOne();
    const closing = holdThePage();
    await press("journal-save");
    await settle();
    await press("journal-save");
    await settle();
    expect(closing()).toBe(1);
    expect(server.entries).toHaveLength(1);
    expect(server.asked("POST")).toHaveLength(1);
  });

  it("the Agreement waits: said as it is, opened, and the entry is saved once it is accepted", async () => {
    const app = await writeOne();
    server.held = true;
    await press("journal-save");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    expect(said()).toEqual([
      "This is not saved yet. Accept the current Terms & Conditions to save it. Your writing is still here.",
    ]);
    await acceptTheAgreement();
    await settle();
    expect(server.entries).toMatchObject([{ title: "Day one", goalId: "g1" }]);
    expect(app.getPathname()).toBe(GOAL);
    // Two pages have closed: what came of each is said, once the goal's page is named.
    expect(said().slice(-2)).toEqual(["You agreed to the Terms & Conditions.", "Journal saved."]);
  });

  it("the Agreement closed without accepting: the page says why it waits, and nothing is lost", async () => {
    const app = await writeOne();
    server.held = true;
    await press("journal-save");
    await settle();
    await press("header-close");
    await settle();
    expect(app.getPathname()).toBe(`${GOAL}/journal/new`);
    expect(landedOn()).toBe("journal-save");
    expect(screen.getByTestId("journal-failure")).toHaveTextContent(
      /^This is not saved yet\. Accept the current Terms & Conditions/,
    );
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Day one");
    expect(server.entries).toEqual([]);
    // Its button names what it opens; accepted there, the entry is saved.
    expect(screen.getByTestId("journal-retry").props.accessibilityLabel).toBe("Terms & Conditions");
    await press("journal-retry");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    await acceptTheAgreement();
    await settle();
    expect(server.entries).toMatchObject([{ title: "Day one" }]);
    expect(app.getPathname()).toBe(GOAL);
  });

  it("however slow the answer, Save is busy until it is there; the reader is back on it then", async () => {
    await writeOne();
    server.held = true;
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("journal-save");
    await settle(5000);
    expect(stands(screen.getByTestId("journal-save"))).toMatchObject({ busy: true });
    await press("journal-save");
    expect(server.asked("POST")).toHaveLength(1);
    await act(async () => go());
    await settle();
    await press("header-close");
    await settle();
    expect(landedOn()).toBe("journal-save");
    expect(screen.getByTestId("journal-save")).toBeEnabled();
  });

  it("its goal was deleted meanwhile: the entry is kept, and the member is told where it is", async () => {
    await writeOne();
    server.rows = [];
    await press("journal-save");
    await settle();
    expect(server.entries).toMatchObject([{ title: "Day one", goalId: null }]);
    expect(said()).toContain("Journal saved. Its goal is no longer here.");
    expect(journals().entries).toHaveLength(1);
  });

  it("the page was left while it was on its way: what is in front stays", async () => {
    const app = await writeOne();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("journal-save");
    await press("header-back");
    await settle();
    await act(async () => router.navigate("/profile/settings"));
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe("/profile/settings");
    expect(said()).toEqual(["Journal saved."]);
    expect(journals().drafts).toEqual({});
  });

  it("what was typed just before Save is not kept as unsaved while the answer is slow", async () => {
    await writeOne();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await type("journal-body", "Bread and water.");
    await press("journal-save");
    // Typing has rested meanwhile: its words are what is being saved.
    await settle(3000);
    expect(journals().drafts).toEqual({});
    await act(async () => go());
    await settle();
    expect(journals().drafts).toEqual({});
    await press("goal-journal-new");
    await settle();
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("");
  });

  it("in another tab when the answer comes: nothing moves there, and the page has closed when they are back", async () => {
    const app = await writeOne();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("journal-save");
    await press("tab-explore");
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(said()).toEqual(["Journal saved."]);
    expect(screen.getByTestId("tab-explore")).toBeSelected();
    await press("tab-profile");
    await settle();
    expect(app.getPathname()).toBe(GOAL);
    expect(screen.queryByTestId("screen-journal-new")).toBeNull();
    expect(server.entries).toHaveLength(1);
  });

  it("Discard empties the page, and puts the reader on its heading", async () => {
    await act(async () => {
      journals().claim(ME);
      journals().setDraft(newDraftKey("g1"), {
        title: "Half",
        body: "",
        date: "2026-12-01",
        opened: null,
      });
    });
    await openGoal();
    await press("goal-journal-new");
    await settle();
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Half");
    quiet();
    await press("journal-discard");
    await settle();
    expect(said()).toEqual(["Draft discarded."]);
    expect(landedOn()).toBe("screen-title");
    expect(journals().drafts).toEqual({});
  });
});

describe("the journal in Saved", () => {
  it("the Agreement waits: no longer a general error", async () => {
    const app = await openAt("/saved/journals/new");
    await type("journal-title", "Gratitude");
    server.held = true;
    await press("journal-save");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    expect(said()).toEqual([
      expect.stringMatching(/Accept the current Terms & Conditions to save it/),
    ]);
    await acceptTheAgreement();
    await settle();
    expect(server.entries).toMatchObject([{ title: "Gratitude", goalId: null }]);
    expect(app.getPathname()).not.toMatch(/agreement|new/);
  });

  it("a list that could not be read does not say that writing was not saved", async () => {
    server.down = new ApiError("server_error", 500);
    await openAt("/saved/journals");
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /^This page could not be loaded because of a problem on our side\. Nothing has been lost\./,
    );
    server.down = null;
    server.write({ id: "j1", title: "Day one" });
    await press("load-retry");
    await settle();
    expect(screen.getByTestId("journal-j1")).toBeTruthy();
    expect(landedOn()).toBe("screen-title");
  });

  it.each([
    // The phone stays online: Via Fidei gives no answer (round 4, round 2).
    ["offline", OFFLINE, translate("en", "noAnswer.nothingChanged")],
    ["too many changes", TOO_MANY, translate("en", "error.tooManyChanges")],
    ["a server error", new ApiError("server_error", 500), translate("en", "error.generic")],
  ] as const)(
    "%s: deleting says why on the page, not that it was not saved; Try again deletes it",
    async (_name, down, words) => {
      server.write({ id: "j1", title: "Day one" });
      const app = await openAt("/saved/journals");
      await press("journal-j1");
      await settle();
      await choose("Delete");
      server.down = down;
      quiet();
      await answer("Delete");
      await settle();
      expect(said()).toEqual([words]);
      expect(screen.getByTestId("journal-delete-failure")).toHaveTextContent(`${words}Try again`);
      expect(screen.getByRole("header", { name: "Day one" })).toBeTruthy();
      expect(journals().entries).toHaveLength(1);
      // The same again is said again, and the button keeps its place.
      quiet();
      await press("journal-delete-retry");
      await settle();
      expect(said()).toEqual([words]);
      expect(landedOn()).toBeUndefined();
      server.down = null;
      quiet();
      await press("journal-delete-retry");
      await settle();
      expect(app.getPathname()).toBe("/saved/journals");
      expect(said()).toEqual(["Journal deleted."]);
      expect(server.entries).toEqual([]);
    },
  );

  it.each([
    ["has gone", "gone"],
    ["was finished", "done"],
  ])("an entry left unsaved for a goal that %s comes up in a new journal", async (_why, goalId) => {
    server.add({ id: "done", title: "Sing", status: "completed" });
    await act(async () => {
      await refreshGoals("completed");
      journals().claim(ME);
      journals().setDraft(newDraftKey(goalId), {
        title: "Day three",
        body: "Almost.",
        date: "2026-12-03",
        opened: null,
      });
    });
    const app = await openAt("/saved/journals");
    await press("journal-new");
    await settle();
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Day three");
    expect(screen.getByTestId("journal-draft")).toBeTruthy();
    await press("journal-save");
    await settle();
    expect(server.entries).toMatchObject([{ title: "Day three", goalId: null }]);
    expect(journals().drafts).toEqual({});
    expect(app.getPathname()).toBe("/saved/journals");
  });
});

describe("the journals on the phone", () => {
  const words = (title: string): JournalFields => ({ title, body: "", date: "2026-12-06" });
  const draft = (title: string): JournalDraft => ({ ...words(title), opened: null });

  it("a goal's list replaces that goal's entries only", async () => {
    for (const [id, goalId] of [
      ["j1", "g1"],
      ["j2", "g1"],
      ["j3", null],
      ["j4", "g2"],
    ] as const) {
      server.write({ id, title: id, goalId });
    }
    expect(await refreshJournals()).toMatchObject({ ok: true });
    server.entries = server.entries.filter((e) => e.id !== "j1");
    expect(await refreshGoalJournals("g1")).toMatchObject({ ok: true });
    expect(
      journals()
        .entries.map((e) => e.id)
        .sort(),
    ).toEqual(["j2", "j3", "j4"]);
  });

  it("each goal has its own unsaved entry, and a new journal its own", () => {
    const drafts = {
      [NEW_DRAFT]: draft("mine"),
      [newDraftKey("g1")]: draft("for g1"),
      j1: draft("a change"),
    };
    const here = () => true;
    expect(draftToOpen(drafts, NEW_DRAFT, here)?.draft.title).toBe("mine");
    expect(draftToOpen(drafts, newDraftKey("g1"), here)?.draft.title).toBe("for g1");
    expect(draftToOpen(drafts, newDraftKey("g2"), here)).toBeNull();
    const { [NEW_DRAFT]: _mine, ...rest } = drafts;
    // Its goal is here: its own page opens it, not a blank journal.
    expect(draftToOpen(rest, NEW_DRAFT, here)).toBeNull();
    expect(draftToOpen(rest, NEW_DRAFT, () => false)).toEqual({
      key: newDraftKey("g1"),
      draft: draft("for g1"),
    });
    // Only a blank journal takes it up.
    expect(draftToOpen(rest, newDraftKey("g2"), () => false)).toBeNull();
  });

  it("an id that is another entry's is made anew, and the entry is saved all the same", async () => {
    const taken = jest.spyOn(server.taken, "has").mockReturnValueOnce(true);
    const saved = await write(words("Advent"));
    taken.mockRestore();
    const [first, second] = server.bodies.map((b) => b.body.id);
    expect(second).not.toBe(first);
    expect(saved).toMatchObject({ ok: true, value: { id: second, title: "Advent" } });
    expect(server.entries).toMatchObject([{ id: second, title: "Advent" }]);
    expect(journals().entries).toHaveLength(1);
  });

  it("sent again with the same words after a lost answer, nothing more is changed", async () => {
    server.lose = 1;
    const saved = await write(words("Advent"));
    expect(saved).toMatchObject({ ok: true, value: { waits: { is: "new", why: null } } });
    const { id } = (saved as { value: { id: string } }).value;
    expect(await write(words("Advent"), id)).toMatchObject({ ok: true, value: { id } });
    expect(server.entries).toHaveLength(1);
    expect(server.asked("PATCH")).toEqual([]);
    expect(journals().waiting).toEqual([]);
  });

  it("answers that come after the sign-out are for nobody", async () => {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    await refreshGoalJournals("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    const asked = [deleteJournal("j1"), refreshGoalJournals("g1"), write(words("x"))];
    // Log out gives what is on its way a moment, and no more.
    const leaving = signOut();
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    await leaving;
    server.down = OFFLINE;
    go();
    for (const result of await Promise.all(asked)) {
      expect(result).toEqual({ ok: false, failure: "signed_out" });
    }
    expect(journals()).toMatchObject({ owner: null, entries: [], drafts: {}, waiting: [] });
  });
});

it("Android's ⋯ menu edits a goal's entry in its own tab too", async () => {
  const { Platform } = jest.requireActual("react-native");
  const was = Platform.OS;
  Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
  try {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    const app = await openGoal();
    await press("journal-j1");
    await settle();
    await press("journal-more");
    await fireEvent.press(await screen.findByTestId("journal-menu-edit"));
    await settle();
    await waitFor(() => expect(app.getPathname()).toBe(`${GOAL}/journal/j1/edit`));
  } finally {
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
  }
});
