/**
 * Journals written without internet, and journals that the account did not take (1.4), through the
 * screen reader's tree: Save keeps them on this phone and closes the page, they stand in their
 * list with a word, they are opened, changed and deleted there, and go to the account once, by
 * themselves; what was changed, deleted or refused elsewhere says why, also when the page is
 * opened again, and offers the right way on; and no newer words are ever written over.
 */
import { router } from "expo-router";
import { act, screen, waitFor, within } from "expo-router/testing-library";
import { ActionSheetIOS } from "react-native";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { ApiError } from "@/api/errors";
import { usePlayer } from "@/audio";
import { refreshJournals } from "@/journal/actions";
import { JOURNAL_BODY_MAX } from "@/journal/model";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import { findJournal, forgetJournals, journalsHere, useJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";
import { resetSync, startAccountSync } from "@/sync/account";

import {
  acceptTheAgreement,
  AGREEMENT,
  answer,
  comeBack,
  landedOn,
  listen,
  openAt,
  press,
  question,
  quiet,
  said,
  settle,
  stayedInTheApp,
  type,
} from "./support/app";
import { GoalsServer, OFFLINE, TOO_MANY } from "./support/goals-server";
import { internet } from "./support/network";
import {
  back,
  CHANGES_HERE_NO_ANSWER,
  onFullPhone,
  ONLY_HERE_NO_ANSWER,
  SAVED_NO_ANSWER,
  TODAY,
} from "./support/waits";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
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

/**
 * The list page cannot be read anew: it says so once, after what has just been done. Round 4: no
 * answer while the phone tells of its network, so Via Fidei is not answering.
 */
const SHOWN_SAVED = "Via Fidei isn't answering right now. Showing what was saved on this device.";
const CHANGED =
  "This journal was changed elsewhere too. What you wrote is still here, and the newer version has not been replaced.";
const MISSING =
  "This journal is no longer in your account. What you wrote is still here, and you can save it as a new journal.";

const journals = () => useJournals.getState();
const titles = () => journalsHere(journals()).map((e) => e.title);

let server: GoalsServer;
let stopSync: () => void;
beforeEach(async () => {
  server = new GoalsServer();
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
    resetSync();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  stopSync();
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** An entry that the account has. */
const day = (id: string, title: string, date: string, body = "") =>
  server.write({ id, title, date, body });
/** Saved › Journals, as a member opens it. */
async function openList() {
  const app = await openAt("/saved/journals");
  quiet();
  return app;
}
/** The rows as they are spoken, in order. */
const rows = () =>
  within(screen.getByTestId("screen-journals"))
    .getAllByTestId(/^journal-(?!new$)[a-z0-9]+$/)
    .map((c) => c.props.accessibilityLabel as string);
/** Writes a new journal and saves it. */
async function write(title: string, body = "") {
  await press("journal-new");
  await settle();
  await type("journal-title", title);
  if (body) await type("journal-body", body);
  quiet();
  await press("journal-save");
  await settle();
}
/** Opens the row that says `title`. */
async function open(title: string) {
  const entry = journalsHere(journals()).find((e) => e.title === title)!;
  await press(`journal-${entry.id}`);
  await settle();
  return entry.id;
}
async function choose(option: "Edit" | "Delete") {
  const sheet = jest
    .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
    .mockImplementation(() => undefined);
  await press("journal-more");
  const [config, pick] = sheet.mock.lastCall!;
  await act(async () => pick((config.options as string[]).indexOf(option)));
  await settle();
}
/** Opens a journal and changes its title, without saving. */
async function edit(title: string, next: string) {
  const id = await open(title);
  await choose("Edit");
  await type("journal-title", next);
  quiet();
  return id;
}
const online = async () => {
  server.down = null;
  await internet(true);
  await settle();
};

describe("Save without internet", () => {
  it("keeps the journal, closes the page and says so; it stands in the list with a word", async () => {
    day("j1", "Retreat", "2026-11-20");
    const app = await openList();
    server.down = OFFLINE;
    await write("Gratitude", "Thank you, Lord.");
    expect(app.getPathname()).toBe("/saved/journals");
    expect(said()).toEqual([SAVED_NO_ANSWER, SHOWN_SAVED]);
    expect(rows()).toEqual([
      `Gratitude. ${TODAY}. Not in your account yet`,
      "Retreat. November 20, 2026",
    ]);
    // For the eye too, not by a sign alone.
    expect(screen.getByText("Not in your account yet")).toBeTruthy();
    expect(journals().drafts).toEqual({});
    expect(server.entries).toHaveLength(1);
    stayedInTheApp();
  });

  it("any number of them, and they go once, in their order, when the internet is back", async () => {
    await openList();
    server.down = OFFLINE;
    for (let i = 1; i <= 8; i++) await write(`Day ${i}`, `Words ${i}`);
    // The last one too says only that it is saved: that the phone is offline was said before.
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    expect(rows()).toHaveLength(8);
    server.log = [];
    await online();
    expect(server.entries.map((e) => [e.title, e.body])).toEqual(
      Array.from({ length: 8 }, (_, i) => [`Day ${i + 1}`, `Words ${i + 1}`]),
    );
    expect(server.asked("POST", "/me/journal")).toHaveLength(8);
    expect(rows().filter((r) => r.includes("Not in your account"))).toEqual([]);
    // Back in the app, nothing more is sent.
    await comeBack();
    await settle();
    expect(server.asked("POST", "/me/journal")).toHaveLength(8);
  });

  it("they also go on the return to the app, and after a pause while it stays open", async () => {
    await openList();
    server.down = OFFLINE;
    await write("Day 1");
    server.down = null;
    await comeBack();
    await settle();
    expect(server.entries).toHaveLength(1);
    server.down = OFFLINE;
    await write("Day 2");
    server.down = null;
    await settle(31_000);
    expect(server.entries).toHaveLength(2);
  });

  it("one whose answer was lost is written once, as it was written last", async () => {
    await openList();
    server.lose = 1;
    await write("Day 1", "Bread.");
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    expect(server.entries).toHaveLength(1);
    server.down = OFFLINE;
    await edit("Day 1", "The first day");
    await press("journal-save");
    await settle();
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    await online();
    expect(server.entries).toMatchObject([{ title: "The first day", body: "Bread." }]);
    expect(server.asked("POST", "/me/journal").length).toBeGreaterThan(1);
    expect(journals().waiting).toEqual([]);
  });

  it("it is read, changed and deleted here, with nothing of it in the account", async () => {
    const app = await openList();
    server.down = OFFLINE;
    await write("Gratitude", "Thank you, Lord.");
    server.log = [];
    quiet();
    const id = await open("Gratitude");
    expect(screen.getByRole("header", { name: "Gratitude" })).toBeTruthy();
    expect(screen.getByLabelText("Thank you, Lord.")).toBeTruthy();
    // That it waits is on its page, over the words; nothing is the matter, so nothing is said.
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(ONLY_HERE_NO_ANSWER);
    expect(said()).toEqual([]);
    expect(screen.queryByTestId("journal-retry")).toBeNull();
    await choose("Edit");
    expect(screen.getByTestId("journal-body")).toHaveDisplayValue("Thank you, Lord.");
    await type("journal-title", "Thanks");
    await press("journal-save");
    await settle();
    expect(app.getPathname()).toBe(`/saved/journals/${id}`);
    expect(screen.getByRole("header", { name: "Thanks" })).toBeTruthy();
    quiet();
    await choose("Delete");
    expect(question().title).toBe("Delete “Thanks”?");
    await answer("Delete");
    await settle();
    expect(app.getPathname()).toBe("/saved/journals");
    expect(said()).toEqual(["Journal deleted."]);
    expect(titles()).toEqual([]);
    await online();
    expect(server.entries).toEqual([]);
    expect(server.asked("POST")).toEqual(
      server.asked("POST").filter((l) => l === "POST /me/journal"),
    );
    expect(journals()).toMatchObject({ waiting: [], gone: [] });
  });

  it("one that goes while its page is open says so, and has nothing over it any more", async () => {
    await openList();
    server.down = OFFLINE;
    await write("Gratitude");
    await open("Gratitude");
    quiet();
    await online();
    expect(said()).toEqual(["Journal saved."]);
    expect(screen.queryByTestId("journal-waits")).toBeNull();
    expect(server.entries).toHaveLength(1);
  });

  // Round 8 repair (lane quiet): it went by itself (the internet back): never said over a prayer.
  it("one that goes while its page is open and Pray along prays: said once the prayer ends", async () => {
    await openList();
    server.down = OFFLINE;
    await write("Gratitude");
    await open("Gratitude");
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    try {
      quiet();
      await online();
      await settle(2000);
      expect(screen.queryByTestId("journal-waits")).toBeNull();
      expect(server.entries).toHaveLength(1);
      expect(said()).toEqual([]);
      await act(async () => usePlayer.setState({ state: "finished" } as never));
      await settle(2000);
      expect(said()).toEqual(["Journal saved."]);
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" } as never));
    }
    await settle(2000);
    expect(said()).toEqual(["Journal saved."]);
  });

  it("an older server gives it an id of its own: the page that is open on it goes on", async () => {
    const app = await openList();
    server.older = true;
    await write("Psalms");
    expect(app.getPathname()).toBe("/saved/journals");
    expect(said()).toEqual(["Journal saved."]);
    expect(rows()).toEqual([`Psalms. ${TODAY}`]);
    server.down = OFFLINE;
    await write("Gratitude");
    await open("Gratitude");
    quiet();
    await online();
    expect(said()).toEqual(["Journal saved."]);
    expect(screen.getByRole("header", { name: "Gratitude" })).toBeTruthy();
    expect(screen.queryByTestId("journal-waits")).toBeNull();
    await choose("Edit");
    await type("journal-title", "Thanks");
    await press("journal-save");
    await settle();
    expect(screen.getByRole("header", { name: "Thanks" })).toBeTruthy();
    expect(server.entries.map((e) => e.title)).toEqual(["Psalms", "Thanks"]);
    await choose("Delete");
    await answer("Delete");
    await settle();
    expect(app.getPathname()).toBe("/saved/journals");
    expect(server.entries.map((e) => e.title)).toEqual(["Psalms"]);
    expect(titles()).toEqual(["Psalms"]);
  });

  it("a change of a journal in the account waits too, and only what was changed is sent", async () => {
    const entry = day("j1", "Retreat", "2026-11-20", "Quiet days.");
    const app = await openList();
    server.down = OFFLINE;
    await edit("Retreat", "Silent retreat");
    await press("journal-save");
    await settle();
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    expect(app.getPathname()).toBe("/saved/journals/j1");
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(CHANGES_HERE_NO_ANSWER);
    await back();
    expect(rows()).toEqual([
      "Silent retreat. November 20, 2026. Your changes are not in your account yet",
    ]);
    const base = entry.updatedAt;
    await online();
    expect(server.sent("PATCH", "/me/journal/j1").at(-1)).toEqual({
      title: "Silent retreat",
      baseUpdatedAt: base,
    });
    expect(rows()).toEqual(["Silent retreat. November 20, 2026"]);
  });

  it("is counted in My Content, and stays in the list when the account's list is read", async () => {
    day("j1", "Retreat", "2026-11-20");
    await openList();
    server.down = OFFLINE;
    await write("Gratitude");
    server.down = null;
    // The list was asked for before it went, and comes after.
    server.held = true;
    expect(await refreshJournals()).toMatchObject({ ok: true });
    expect(titles()).toEqual(["Gratitude", "Retreat"]);
    await act(async () => router.navigate("/my-content"));
    await settle();
    expect(screen.getByTestId("saved-journals").props.accessibilityValue).toEqual({ text: "2" });
  });

  it("when the phone cannot keep it either, the page stays and says what to do", async () => {
    const words = /^This is not in your account yet, and this device cannot keep it right now\./;
    const app = await openList();
    await onFullPhone(async () => {
      server.down = OFFLINE;
      // Saved at once, before the phone had refused anything: it is asked first.
      await write("Gratitude", "Thank you.");
      await settle(3000);
      expect(app.getPathname()).toBe("/saved/journals/new");
      expect(screen.getByTestId("draft-not-kept")).toHaveTextContent(words);
      expect(said()).toEqual([expect.stringMatching(words)]);
      expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Gratitude");
      // Pressed again, it is said again.
      quiet();
      await press("journal-save");
      await settle(3000);
      expect(app.getPathname()).toBe("/saved/journals/new");
      expect(said()).toEqual([expect.stringMatching(words)]);
      // The internet is back: it goes, and the page closes as after any save.
      quiet();
      await online();
      expect(server.entries).toMatchObject([{ title: "Gratitude", body: "Thank you." }]);
      expect(app.getPathname()).toBe("/saved/journals");
      expect(said()).toEqual(["Journal saved."]);
    });
  });
});

describe("a save that the account refuses", () => {
  const REASONS = [
    ["too many", TOO_MANY, /^This is not in your account yet, because there were too many changes/],
    [
      "a fault of the server",
      new ApiError("server_error", 500),
      /^This is not in your account yet because of a problem on our side\./,
    ],
    ["no journals there yet", new ApiError("not_found", 404), /^Journals aren't available yet\./],
  ] as const;
  it.each(REASONS)(
    "%s: the words stay with the reason, also when the page is opened again",
    async (_name, down, words) => {
      await openList();
      server.down = down;
      await write("Gratitude", "Thank you.");
      expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Gratitude");
      expect(screen.getByTestId("journal-failure")).toHaveTextContent(words);
      expect(said()).toEqual([expect.stringMatching(words)]);
      // Left as it is: it stands in the list, and its page says the same.
      await back();
      expect(rows()).toEqual([`Gratitude. ${TODAY}. Not in your account yet`]);
      quiet();
      await open("Gratitude");
      expect(screen.getByTestId("journal-failure")).toHaveTextContent(words);
      expect(said()).toEqual([expect.stringMatching(words)]);
      expect(screen.getByLabelText("Thank you.")).toBeTruthy();
      // It goes by itself too: nothing of it is lost if nobody looks.
      server.down = null;
      await online();
      expect(server.entries).toMatchObject([{ title: "Gratitude", body: "Thank you." }]);
      expect(screen.queryByTestId("journal-failure")).toBeNull();
    },
  );

  it("Try again on its page sends it, and puts the reader on the heading", async () => {
    await openList();
    server.down = new ApiError("server_error", 500);
    await write("Gratitude");
    await back();
    await open("Gratitude");
    quiet();
    // The same again is said again, and the button keeps its place.
    await press("journal-retry");
    await settle();
    expect(said()).toEqual([expect.stringMatching(/a problem on our side/)]);
    expect(landedOn()).toBeUndefined();
    server.down = null;
    quiet();
    await press("journal-retry");
    await settle();
    expect(said()).toEqual(["Journal saved."]);
    expect(landedOn()).toBe("screen-title");
    expect(server.entries).toHaveLength(1);
  });

  it("the Terms & Conditions: they are shown, and accepted it is saved", async () => {
    const app = await openList();
    server.held = true;
    await write("Gratitude");
    expect(app.getPathname()).toBe("/account/agreement");
    const why =
      "This is not saved yet. Accept the current Terms & Conditions to save it. Your writing is still here.";
    expect(said()).toEqual([why]);
    // Put off: the list says that it has to be looked at, and why is on its page.
    quiet();
    await press("header-close");
    await settle();
    expect(landedOn()).toBe("journal-save");
    await back();
    expect(rows()).toEqual([`Gratitude. ${TODAY}. Not in your account. Open it to see why.`]);
    expect(said()).toEqual([]);
    await open("Gratitude");
    expect(said()).toEqual([why]);
    expect(screen.getByTestId("journal-retry").props.accessibilityLabel).toBe("Terms & Conditions");
    quiet();
    await press("journal-retry");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    expect(said()).toEqual([why]);
    quiet();
    await acceptTheAgreement();
    await settle();
    expect(server.entries).toMatchObject([{ title: "Gratitude" }]);
    expect(screen.queryByTestId("journal-failure")).toBeNull();
    expect(said()).toEqual(["You agreed to the Terms & Conditions.", "Journal saved."]);
  });

  it("the form left before the Terms & Conditions are asked for: they open there, and accepted it is saved", async () => {
    const app = await openList();
    server.held = true;
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await write("Gratitude");
    await back();
    expect(app.getPathname()).toBe("/saved/journals");
    expect(rows()).toEqual([expect.stringMatching(/^Gratitude\./)]);
    quiet();
    await act(async () => go());
    server.gate = null;
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    expect(said()).toEqual([expect.stringMatching(/^This is not saved yet\. Accept the current/)]);
    quiet();
    await acceptTheAgreement();
    // Accepted, then sent, then said.
    await settle(2000);
    await settle(2000);
    expect(app.getPathname()).toBe("/saved/journals");
    expect(said()).toEqual(["You agreed to the Terms & Conditions.", "Journal saved."]);
    expect(server.entries).toMatchObject([{ title: "Gratitude" }]);
    expect(journals()).toMatchObject({ drafts: {}, waiting: [] });
  });

  it("the form closes by itself when its words have gone meanwhile, and not over new ones", async () => {
    const app = await openList();
    server.down = TOO_MANY;
    await write("Gratitude");
    expect(screen.getByTestId("journal-failure")).toBeTruthy();
    quiet();
    server.down = null;
    await settle(61_000);
    await settle();
    expect(server.entries).toHaveLength(1);
    expect(app.getPathname()).toBe("/saved/journals");
    expect(said()).toEqual(["Journal saved."]);

    server.down = TOO_MANY;
    await write("Day two");
    await type("journal-body", "One more word");
    server.down = null;
    await settle(61_000);
    await settle();
    // It is there, and what was written since is not lost: Save changes the same one.
    expect(server.entries).toHaveLength(2);
    expect(app.getPathname()).toBe("/saved/journals/new");
    await press("journal-save");
    await settle();
    expect(server.entries).toMatchObject([
      { title: "Gratitude" },
      { title: "Day two", body: "One more word" },
    ]);
    expect(app.getPathname()).toBe("/saved/journals");
  });
});

describe("a journal that was changed elsewhere too", () => {
  beforeEach(() => {
    day("j1", "Retreat", "2026-11-20", "Quiet days.");
  });

  it.each([true, false])(
    "the same words: nothing is replaced, and the member chooses (a server that compares: %s)",
    async (versions) => {
      server.versions = versions;
      const app = await openList();
      await edit("Retreat", "Silent retreat");
      server.revise("j1", { title: "Retreat in Advent" });
      if (!versions) await act(async () => void (await refreshJournals()));
      await press("journal-save");
      await settle();
      expect(app.getPathname()).toBe("/saved/journals/j1/edit");
      expect(said()).toEqual([CHANGED]);
      expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Silent retreat");
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(
        `${CHANGED}Keep my version as a new journalOpen the newer version`,
      );
      expect(server.entries).toMatchObject([{ title: "Retreat in Advent" }]);
      quiet();
      await press("journal-keep-as-new");
      await settle();
      expect(said()).toEqual(["Journal saved."]);
      expect(app.getPathname()).toBe("/saved/journals/j1");
      expect(screen.getByRole("header", { name: "Retreat in Advent" })).toBeTruthy();
      expect(screen.queryByTestId("journal-waits")).toBeNull();
      expect(server.entries).toMatchObject([
        { id: "j1", title: "Retreat in Advent", body: "Quiet days." },
        { title: "Silent retreat", body: "Quiet days.", date: "2026-11-20" },
      ]);
    },
  );

  it("kept as a new one, which is refused: why, and Try again, from the heading", async () => {
    const app = await openList();
    await edit("Retreat", "Silent retreat");
    server.revise("j1", { title: "Retreat in Advent" });
    await press("journal-save");
    await settle();
    server.down = TOO_MANY;
    quiet();
    await press("journal-keep-as-new");
    await settle();
    // The buttons of the choice have gone: the screen reader is not left nowhere.
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([expect.stringMatching(/^This is not in your account yet, because/)]);
    expect(screen.queryByTestId("journal-keep-as-new")).toBeNull();
    server.down = null;
    quiet();
    await press("journal-retry");
    await settle();
    expect(said()).toEqual(["Journal saved."]);
    expect(app.getPathname()).toBe("/saved/journals/j1");
    expect(titles().sort()).toEqual(["Retreat in Advent", "Silent retreat"]);
    expect(server.entries).toMatchObject([
      { id: "j1", title: "Retreat in Advent" },
      { title: "Silent retreat", body: "Quiet days." },
    ]);
  });

  it("the newer one is opened and read; mine stays until the member lets go of it", async () => {
    const app = await openList();
    await edit("Retreat", "Silent retreat");
    server.revise("j1", { title: "Retreat in Advent", body: "Snow." });
    await press("journal-save");
    await settle();
    await press("journal-open-newer");
    await settle();
    expect(app.getPathname()).toBe("/saved/journals/j1");
    expect(screen.getByRole("header", { name: "Retreat in Advent" })).toBeTruthy();
    expect(screen.getByLabelText("Snow.")).toBeTruthy();
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(
      `${CHANGED}Open my versionKeep my version as a new journalDiscard what I wrote`,
    );
    await press("journal-open-mine");
    await settle();
    expect(app.getPathname()).toBe("/saved/journals/j1/edit");
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Silent retreat");
    expect(screen.getByTestId("journal-body")).toHaveDisplayValue("Quiet days.");
    await back();
    // It is asked first: what was written would be lost.
    await press("journal-discard-mine");
    expect(question()).toEqual({
      title: "Discard what you wrote?",
      body: "It is not in your account, so it will be lost.",
      buttons: [
        ["Cancel", "cancel"],
        ["Discard what I wrote", "destructive"],
      ],
    });
    expect(journals().waiting).toHaveLength(1);
    quiet();
    await answer("Discard what I wrote");
    await settle();
    expect(said()).toEqual(["What you wrote has been discarded."]);
    expect(landedOn()).toBe("screen-title");
    expect(screen.queryByTestId("journal-waits")).toBeNull();
    expect(journals().waiting).toEqual([]);
    expect(server.entries).toMatchObject([{ title: "Retreat in Advent", body: "Snow." }]);
  });

  it("written offline, and met later: the list says it, the page offers the ways", async () => {
    const app = await openList();
    server.down = OFFLINE;
    await edit("Retreat", "Silent retreat");
    await press("journal-save");
    await settle();
    await back();
    server.revise("j1", { title: "Retreat in Advent" });
    await online();
    expect(rows()).toEqual([
      "Retreat in Advent. November 20, 2026. Your changes are not in your account. Open it to see why.",
    ]);
    quiet();
    await open("Retreat in Advent");
    expect(said()).toEqual([CHANGED]);
    quiet();
    await press("journal-keep-as-new");
    await settle();
    expect(said()).toEqual(["Journal saved."]);
    expect(landedOn()).toBe("screen-title");
    await back();
    expect(app.getPathname()).toBe("/saved/journals");
    expect(titles().sort()).toEqual(["Retreat in Advent", "Silent retreat"]);
    expect(server.entries).toHaveLength(2);
  });

  it("other words, or only the heart: both stand, without a question", async () => {
    await openList();
    server.down = OFFLINE;
    await edit("Retreat", "Silent retreat");
    await press("journal-save");
    await settle();
    server.revise("j1", { body: "Quiet days, and snow.", isFavorite: true });
    await online();
    expect(screen.queryByTestId("journal-waits")).toBeNull();
    expect(server.entries).toMatchObject([
      { title: "Silent retreat", body: "Quiet days, and snow.", isFavorite: true },
    ]);
  });

  it("Save twice with one's own words only is no change elsewhere", async () => {
    await openList();
    await edit("Retreat", "Silent retreat");
    server.lose = 1;
    await press("journal-save");
    await settle();
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    await online();
    expect(journals().waiting).toEqual([]);
    expect(server.entries).toMatchObject([{ title: "Silent retreat" }]);
  });
});

describe("a journal that was deleted elsewhere", () => {
  it("while it was being changed: the words stay, and can be saved as a new one", async () => {
    const id = "caaaaaaaaaaaaaaaaaaaaaaaa";
    day(id, "Retreat", "2026-11-20", "Quiet days.");
    const app = await openList();
    await edit("Retreat", "Silent retreat");
    server.entries = [];
    await press("journal-save");
    await settle();
    expect(said()).toEqual([MISSING]);
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(
      `${MISSING}Save as a new journal`,
    );
    // Left: it stands in the list, and its page says the same.
    await back();
    expect(app.getPathname()).toBe(`/saved/journals/${id}`);
    expect(screen.getByRole("header", { name: "Silent retreat" })).toBeTruthy();
    await back();
    expect(rows()).toEqual([
      "Silent retreat. November 20, 2026. Not in your account. Open it to see why.",
    ]);
    await open("Silent retreat");
    quiet();
    await press("journal-as-new");
    await settle();
    expect(said()).toEqual(["Journal saved."]);
    expect(server.entries).toMatchObject([{ title: "Silent retreat", body: "Quiet days." }]);
    expect(findJournal(journals(), server.entries[0]!.id)).not.toHaveProperty("waits");
  });

  it("with words only typed and not saved: they are not lost with it", async () => {
    day("j1", "Retreat", "2026-11-20", "Quiet days.");
    await openList();
    await edit("Retreat", "Silent retreat");
    await back();
    expect(journals().drafts.j1).toMatchObject({ title: "Silent retreat" });
    server.entries = [];
    await act(async () => void (await refreshJournals()));
    expect(titles()).toEqual(["Silent retreat"]);
    expect(findJournal(journals(), "j1")).toMatchObject({
      body: "Quiet days.",
      waits: { is: "new", why: "missing" },
    });
  });

  it("with nothing written in it here, it goes from here too", async () => {
    day("j1", "Retreat", "2026-11-20");
    await openList();
    server.entries = [];
    await open("Retreat");
    expect(screen.getByTestId("journal-gone")).toBeTruthy();
    expect(titles()).toEqual([]);
  });
});

describe("how long a journal may be", () => {
  it("100,000 characters are saved whole; one more is named under the field, with the count", async () => {
    await openList();
    const whole = "가".repeat(JOURNAL_BODY_MAX);
    expect(JOURNAL_BODY_MAX).toBe(100_000);
    await press("journal-new");
    await settle();
    await type("journal-title", "All of it");
    await type("journal-body", `${whole}가`);
    await press("journal-save");
    await settle();
    expect(screen.getByTestId("journal-body").props.accessibilityLabel).toMatch(
      /100,?001.*100,?000/,
    );
    expect(server.asked("POST")).toEqual([]);
    await type("journal-body", whole);
    await press("journal-save");
    await settle();
    expect(server.entries[0]!.body).toHaveLength(100_000);
  });

  it("an older server takes less: the words stay, and what to do is said as it is", async () => {
    const words = /^This could not be saved as it is written\. What you wrote is still here\./;
    server.longest = 20_000;
    await openList();
    await write("Lent", "a".repeat(50_000));
    expect(said()).toEqual([expect.stringMatching(words)]);
    await back();
    expect(rows()).toEqual([`Lent. ${TODAY}. Not in your account. Open it to see why.`]);
    quiet();
    await open("Lent");
    expect(said()).toEqual([expect.stringMatching(words)]);
    // The way on is to change it.
    await press("journal-open-mine");
    await settle();
    expect(screen.getByTestId("journal-body")).toHaveDisplayValue("a".repeat(50_000));
    await type("journal-body", "a".repeat(20_000));
    await press("journal-save");
    await settle();
    expect(server.entries).toHaveLength(1);
    expect(journals().waiting).toEqual([]);
  });
});

it("a list that was asked before the save never takes the journal away again", async () => {
  day("j1", "Retreat", "2026-11-20");
  await openList();
  // The list is slow: it was made before the new journal was there.
  const old = await server.send("GET", "/me/journal?page=1&pageSize=100");
  let go!: () => void;
  const gate = new Promise<void>((resolve) => (go = resolve));
  mockSend.mockImplementationOnce(async () => {
    await gate;
    return old;
  });
  const asked = refreshJournals();
  await write("Gratitude");
  expect(server.entries).toHaveLength(2);
  await act(async () => {
    go();
    await asked;
  });
  await waitFor(() => expect(titles()).toEqual(["Gratitude", "Retreat"]));
  expect(rows()).toHaveLength(2);
});
