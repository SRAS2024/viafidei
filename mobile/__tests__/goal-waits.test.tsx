/**
 * Goals written without internet, and goals that the account did not take (1.4), through the
 * screen reader's tree: Start Goal, Already Completed and Save keep them on this phone and close
 * the page; they stand in their list with a word, with their steps and their journal; they go to
 * the account once, by themselves, each after what it belongs to; what was changed, finished,
 * deleted or refused elsewhere says why, also when the page is opened again, and offers the
 * right way on; and no newer words are ever written over.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, within } from "expo-router/testing-library";
import { Platform } from "react-native";

import { signOut } from "@/account";
import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { ApiError } from "@/api/errors";
import { translate } from "@/i18n";
import { refreshGoals } from "@/goals/actions";
import { milestonesChanged } from "@/milestones/changed";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetGoals, goalsHere, NEW_GOAL, useGoals } from "@/store/goals";
import { forgetJournals, useJournals } from "@/store/journals";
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
import { boxesIn } from "./support/reader";
import { routesOn } from "./support/routes";
import { GoalsServer, OFFLINE, TOO_MANY } from "./support/goals-server";
import { internet } from "./support/network";
import {
  back,
  CHANGES_HERE_NO_ANSWER,
  NOTHING_CHANGED,
  onFullPhone,
  ONLY_HERE,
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
jest.mock("@/milestones/changed", () => ({ milestonesChanged: jest.fn() }));

jest.setTimeout(60_000);

const LIST = "/profile/goals";
/** A goal's id as the website makes them. */
const G = "cgggggggggggggggggggggggg";
const CHANGED = translate("en", "waits.changed.goal");
const MISSING = translate("en", "waits.missing.goal");
/** Polish lane data, round 3: kept by 1.4, and the account has it (src/waiting/listed.ts). */
const UNSURE =
  "This goal is in your account, but this device can't tell whether it was changed there after you wrote this. What you wrote is still here, and the version in your account has not been replaced.";
const COMPLETED = translate("en", "waits.completed");
const SERVER = /^This is not in your account yet because of a problem on our side\./;
/** The steps' ids, as the website makes them. */
const [FISH, WATER] = ["csssssssssssssssssssssss1", "csssssssssssssssssssssss2"];
const step = (id: string, label: string, isCompleted = false) => ({ id, label, isCompleted });

const goals = () => useGoals.getState();
const shown = () => goalsHere(goals());

let server: GoalsServer;
let stopSync: () => void;
beforeEach(async () => {
  server = new GoalsServer();
  mockSend.mockReset().mockImplementation(server.send);
  mockAccept.mockReset().mockImplementation(async () => {
    server.held = false;
  });
  jest.mocked(milestonesChanged).mockClear();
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

/** Profile › Goals, as a member opens it. */
async function openList() {
  const app = await openAt(LIST);
  quiet();
  return app;
}
/** The goals of the list as they are spoken, in order. */
const rows = () =>
  within(screen.getByTestId("screen-goals"))
    .queryAllByTestId(/^goal-(?!new$)[a-z0-9]+$/)
    .map((c) => c.props.accessibilityLabel as string);
/** Writes a new goal and presses `button`. */
async function write(title: string, description = "", button = "goal-start") {
  await press("goal-new");
  await settle();
  await type("goal-form-title", title);
  if (description) await type("goal-form-description", description);
  quiet();
  await press(button);
  if (button === "goal-already") await answer("Mark complete");
  await settle();
}
/** Opens the goal that says `title`. */
async function open(title: string) {
  const { current, completed } = shown();
  const goal = [...current, ...completed].find((g) => g.title === title)!;
  await press(`goal-${goal.id}`);
  await settle();
  return goal.id;
}
/** Opens a goal and changes its title, without saving. */
async function edit(title: string, next: string) {
  const id = await open(title);
  await press("goal-edit");
  await settle();
  await type("goal-form-title", next);
  quiet();
  return id;
}
async function addStep(label: string) {
  await type("step-new", label);
  await press("step-add");
  await settle();
}
/** The checkbox of the step that says `label`. */
const box = (label: string) =>
  boxesIn(within(screen.getByTestId("goal-checklist"))).find((b) =>
    String(b.props.accessibilityLabel).startsWith(label),
  )!;
const online = async (ms = 2000) => {
  server.down = null;
  await internet(true);
  await settle(ms);
};

describe("New goal without internet", () => {
  it("is saved here, opens, and stands first in the list, with a word", async () => {
    server.add({ id: G, title: "Read Scripture" });
    const app = await openList();
    server.down = OFFLINE;
    await write("Fast", "On Fridays.");
    const { id } = shown().current[0]!;
    expect(app.getPathname()).toBe(`${LIST}/${id}`);
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    expect(screen.getByRole("header", { name: "Fast" })).toBeTruthy();
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(ONLY_HERE_NO_ANSWER);
    expect(screen.queryByTestId("goal-words-retry")).toBeNull();
    await back();
    expect(rows()).toEqual(["Fast. Not in your account yet", "Read Scripture"]);
    // For the eye too, not by a sign alone.
    expect(screen.getByText("Not in your account yet")).toBeTruthy();
    expect(goals().drafts).toEqual({});
    expect(server.rows).toHaveLength(1);
    stayedInTheApp();
  });

  /**
   * Round 4, round 3 (verifier, nit): the goal page's own words follow the phone's network where
   * they stand (useWaits draws again as it changes), and none of it is said: online, it goes once
   * Via Fidei answers again; offline, when the phone is online again.
   */
  it("its page's words follow the network where they stand, said by nobody (round 4, round 3)", async () => {
    await openList();
    server.down = OFFLINE;
    await write("Fast", "On Fridays.");
    const notice = () => screen.getByTestId("goal-words-waits");
    const waitsSaid = () => said().filter((s) => s === ONLY_HERE || s === ONLY_HERE_NO_ANSWER);
    expect(notice()).toHaveTextContent(ONLY_HERE_NO_ANSWER);
    quiet();
    await internet(false);
    await settle(3000);
    expect(notice()).toHaveTextContent(ONLY_HERE);
    expect(waitsSaid()).toEqual([]);
    quiet();
    await internet(true);
    await settle(3000);
    expect(notice()).toHaveTextContent(ONLY_HERE_NO_ANSWER);
    expect(waitsSaid()).toEqual([]);
  });

  it("any number of them, and they go once, in their order, when the internet is back", async () => {
    await openList();
    server.down = OFFLINE;
    for (let i = 1; i <= 6; i++) {
      await write(`Goal ${i}`);
      await back();
    }
    expect(rows()).toEqual([6, 5, 4, 3, 2, 1].map((i) => `Goal ${i}. Not in your account yet`));
    server.log = [];
    await online();
    expect(server.rows.map((g) => g.title)).toEqual([1, 2, 3, 4, 5, 6].map((i) => `Goal ${i}`));
    expect(server.asked("POST", "/me/goals")).toHaveLength(6);
    expect(rows()).toEqual([6, 5, 4, 3, 2, 1].map((i) => `Goal ${i}`));
    await comeBack();
    await settle();
    expect(server.asked("POST", "/me/goals")).toHaveLength(6);
  });

  it("one whose answer was lost is made once, as it was written last", async () => {
    await openList();
    server.lose = 1;
    await write("Fast");
    expect(server.rows).toHaveLength(1);
    server.down = OFFLINE;
    await press("goal-edit");
    await settle();
    await type("goal-form-title", "Fast well");
    quiet();
    await press("goal-save");
    await settle();
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    await online();
    expect(server.rows).toMatchObject([{ title: "Fast well" }]);
    expect(goals().waiting).toEqual([]);
  });

  it("its steps and its journal go after it, in their order", async () => {
    const app = await openList();
    server.down = OFFLINE;
    await write("Fast");
    const id = app.getPathname().split("/").at(-1)!;
    await addStep("Fish");
    expect(said().at(-1)).toBe(`Step added: Fish. ${SAVED_NO_ANSWER}`);
    await addStep("Bread");
    await fireEvent.press(box("Fish"));
    await press("goal-journal-new");
    await settle();
    await type("journal-title", "The first day");
    quiet();
    await press("journal-save");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${id}`);
    expect(said()).toEqual([translate("en", "waits.savedAfterGoal")]);
    const entry = useJournals.getState().waiting[0]!;
    expect(screen.getByTestId(`journal-${entry.id}`).props.accessibilityLabel).toBe(
      `The first day. ${TODAY}. Not in your account yet`,
    );
    await press(`journal-${entry.id}`);
    await settle();
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(
      translate("en", "waits.afterGoal"),
    );
    await back();

    server.log = [];
    await online();
    const writes = server.log.filter((l) => !l.startsWith("GET"));
    const { checklist } = server.goal(id)!;
    expect(writes[0]).toBe("POST /me/goals");
    expect([...writes].sort()).toEqual(
      [
        "POST /me/goals",
        ...[`POST /me/goals/${id}/checklist`, `POST /me/goals/${id}/checklist`],
        `PATCH /me/goals/${id}/checklist/${checklist[0]!.id}`,
        "POST /me/journal",
      ].sort(),
    );
    expect(checklist).toMatchObject([
      { label: "Fish", isCompleted: true },
      { label: "Bread", isCompleted: false },
    ]);
    expect(server.entries).toMatchObject([{ title: "The first day", goalId: id }]);
    expect(screen.getByTestId(`journal-${entry.id}`).props.accessibilityLabel).toBe(
      `The first day. ${TODAY}`,
    );
    expect(screen.queryByText("Not in your account yet")).toBeNull();
  });

  it("Already Completed: it is under Completed at once, and a milestone once it is there", async () => {
    const app = await openList();
    server.down = OFFLINE;
    await write("Novena", "", "goal-already");
    expect(app.getPathname()).toBe(LIST);
    // Not that it is in the milestones: that is not so yet.
    expect(said()[0]).toBe(SAVED_NO_ANSWER);
    expect(rows()).toEqual([]);
    await press("goals-list-completed");
    await settle();
    expect(rows()).toEqual([`Novena. Completed ${TODAY}. Not in your account yet`]);
    // It can still be put right while only this phone has it.
    await open("Novena");
    await press("goal-edit");
    await settle();
    await type("goal-form-title", "A novena");
    await press("goal-save");
    await settle();
    expect(screen.getByRole("header", { name: "A novena" })).toBeTruthy();
    expect(milestonesChanged).not.toHaveBeenCalled();
    await online();
    expect(server.rows).toMatchObject([{ title: "A novena", status: "completed" }]);
    expect(server.milestones).toMatchObject([{ title: "A novena" }]);
    expect(milestonesChanged).toHaveBeenCalled();
    // It is a record now.
    expect(screen.queryByTestId("goal-edit")).toBeNull();
  });

  it("is deleted here without internet, and never reaches the account", async () => {
    const app = await openList();
    server.down = OFFLINE;
    await write("Fast");
    await addStep("Fish");
    quiet();
    await press("goal-delete");
    expect(question().body).toMatch(/Fast/);
    await answer("Delete");
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(said()[0]).toBe("Goal deleted.");
    expect(rows()).toEqual([]);
    await online();
    expect(server.rows).toEqual([]);
    expect(goals()).toMatchObject({ waiting: [], waitingSteps: [], gone: [], ticks: [] });
  });

  it("Mark complete brings it there first, whole, and finishes it there", async () => {
    await openList();
    server.down = OFFLINE;
    await write("Fast");
    await addStep("Fish");
    quiet();
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    expect(said()).toEqual([NOTHING_CHANGED]);
    expect(shown().current).toHaveLength(1);
    server.down = null;
    quiet();
    await press("goal-retry");
    await settle();
    expect(server.rows).toMatchObject([
      { title: "Fast", status: "completed", checklist: [{ label: "Fish" }] },
    ]);
    expect(said()).toEqual(["“Fast” is finished. It is under “Completed” and in your milestones."]);
  });

  it("a server that has no goals yet: it says so, keeps what was written, and takes it later", async () => {
    const none = "Goals aren't available yet.";
    await openList();
    server.down = new ApiError("not_found", 404);
    await write("Fast");
    expect(screen.getByTestId("goal-form-failure")).toHaveTextContent(none);
    expect(said()).toEqual([none]);
    await back();
    expect(screen.getByTestId("goals-unavailable")).toHaveTextContent(none);
    expect(rows()).toEqual(["Fast. Not in your account yet"]);
    quiet();
    await open("Fast");
    expect(screen.getByTestId("goal-words-failure")).toHaveTextContent(none);
    expect(said()).toEqual([none]);
    await online();
    expect(server.rows).toMatchObject([{ title: "Fast" }]);
    expect(screen.queryByTestId("goal-words-failure")).toBeNull();
  });

  it("when the phone cannot keep it either, the form stays and says what to do", async () => {
    const words = translate("en", "noAnswer.waits.notKept");
    const app = await openList();
    await onFullPhone(async () => {
      server.down = OFFLINE;
      await write("Fast");
      await settle(3000);
      expect(app.getPathname()).toBe(`${LIST}/new`);
      expect(screen.getByTestId("draft-not-kept")).toHaveTextContent(words);
      expect(said()).toEqual([words]);
      quiet();
      await online();
      expect(server.rows).toMatchObject([{ title: "Fast" }]);
      expect(app.getPathname()).toBe(`${LIST}/${server.rows[0]!.id}`);
      expect(said()).toEqual(["Goal started."]);
    });
  });
});

describe("a goal that the account has", () => {
  beforeEach(() => {
    server.add({
      id: G,
      title: "Fast",
      description: "On Fridays.",
      checklist: [step(FISH, "Fish")],
    });
  });

  it("Edit without internet: the change waits, and only what was changed is sent", async () => {
    const app = await openList();
    const base = server.goal(G)!.updatedAt;
    server.down = OFFLINE;
    await edit("Fast", "Fast well");
    await press("goal-save");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(said()).toEqual([SAVED_NO_ANSWER]);
    expect(landedOn()).toBe("goal-edit");
    expect(screen.getByRole("header", { name: "Fast well" })).toBeTruthy();
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(CHANGES_HERE_NO_ANSWER);
    await back();
    expect(rows()).toEqual([
      "Fast well. 0 of 1 step done. Your changes are not in your account yet",
    ]);
    await online();
    expect(server.sent("PATCH", `/me/goals/${G}`).at(-1)).toEqual({
      title: "Fast well",
      baseUpdatedAt: base,
    });
    expect(rows()).toEqual(["Fast well. 0 of 1 step done"]);
    expect(server.goal(G)).toMatchObject({ description: "On Fridays." });
  });

  it.each([
    ["Archive", "goal-archive", null],
    ["Delete", "goal-delete", "Delete"],
    ["Mark complete", "goal-complete", "Mark complete"],
  ])("%s needs the internet, says so, and changes nothing", async (_name, button, yes) => {
    const app = await openList();
    await open("Fast");
    server.down = OFFLINE;
    quiet();
    await press(button);
    if (yes) await answer(yes);
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(said()).toEqual([NOTHING_CHANGED]);
    expect(screen.getByTestId("goal-retry")).toBeTruthy();
    await online();
    expect(server.goal(G)).toMatchObject({ title: "Fast", status: "active" });
  });

  it("left while it is being saved: nothing is kept as unsaved, and the form opens clean", async () => {
    const app = await openList();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await edit("Fast", "Fast well");
    await press("goal-save");
    await settle(700);
    await back();
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(goals().drafts).toEqual({});
    await act(async () => go());
    await settle();
    expect(server.goal(G)!.title).toBe("Fast well");
    await press("goal-edit");
    await settle();
    expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
    expect(screen.queryByTestId("goal-form-draft")).toBeNull();
  });

  it("a form that is open for one member saves nothing for the next", async () => {
    await openList();
    await edit("Fast", "Emma's words");
    const { user } = useAccount.getState();
    await act(async () => {
      useAccount.setState({ user: { ...user!, id: "another" } });
      forgetGoals();
    });
    server.log = [];
    await settle(700);
    const button = screen.queryByTestId("goal-save");
    if (button) await fireEvent.press(button);
    await settle();
    expect(server.log.filter((l) => !l.startsWith("GET"))).toEqual([]);
    expect(goals()).toMatchObject({ drafts: {}, waiting: [] });
    expect(goals().drafts[NEW_GOAL]).toBeUndefined();
  });

  it.each([
    ["too many", TOO_MANY, /^This is not in your account yet, because there were too many changes/],
    ["a fault of the server", new ApiError("server_error", 500), SERVER],
  ])(
    "%s: the words stay with the reason, in the form, the page and again",
    async (_name, down, why) => {
      const app = await openList();
      await edit("Fast", "Fast well");
      // The change alone is refused; the goal is still read.
      const { send } = server;
      mockSend.mockImplementation(async (method: string, ...rest: unknown[]) => {
        if (method === "PATCH") throw down;
        return send(method, ...(rest as [string, unknown]));
      });
      quiet();
      await press("goal-save");
      await settle();
      expect(app.getPathname()).toBe(`${LIST}/${G}/edit`);
      expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
      expect(screen.getByTestId("goal-form-failure")).toHaveTextContent(why);
      expect(said()).toEqual([expect.stringMatching(why)]);
      quiet();
      await back();
      expect(screen.getByRole("header", { name: "Fast well" })).toBeTruthy();
      expect(screen.getByTestId("goal-words-failure")).toHaveTextContent(why);
      expect(said()).toEqual([expect.stringMatching(why)]);
      // Opened again, the form says it too, with the words.
      quiet();
      await press("goal-edit");
      await settle();
      expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
      expect(screen.getByTestId("goal-form-failure")).toHaveTextContent(why);
      expect(said()).toEqual([expect.stringMatching(why)]);
      mockSend.mockImplementation(send);
      quiet();
      await press("goal-form-retry");
      await settle();
      expect(app.getPathname()).toBe(`${LIST}/${G}`);
      expect(said()).toEqual(["Goal saved."]);
      expect(server.goal(G)!.title).toBe("Fast well");
    },
  );

  it("the form left before the Terms & Conditions are asked for: they open there, and accepted it is saved", async () => {
    const app = await openList();
    server.held = true;
    let go!: () => void;
    await edit("Fast", "Fast well");
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-save");
    await settle();
    await back();
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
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
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(said()).toEqual(["You agreed to the Terms & Conditions.", "Goal saved."]);
    expect(server.goal(G)!.title).toBe("Fast well");
    expect(goals()).toMatchObject({ drafts: {}, waiting: [] });
  });

  it("the Terms & Conditions, put off: the list says to look, and the page shows them again", async () => {
    const app = await openList();
    await edit("Fast", "Fast well");
    server.held = true;
    await press("goal-save");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    await press("header-close");
    await settle();
    await back();
    await back();
    expect(rows()).toEqual([
      "Fast well. 0 of 1 step done. Your changes are not in your account. Open it to see why.",
    ]);
    await open("Fast well");
    expect(screen.getByTestId("goal-words-failure")).toHaveTextContent(
      /Accept the current Terms & Conditions to save it\./,
    );
    await press("goal-words-retry");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    quiet();
    await acceptTheAgreement();
    await settle(2000);
    expect(server.goal(G)!.title).toBe("Fast well");
    expect(screen.queryByTestId("goal-words-failure")).toBeNull();
    expect(said()).toEqual(["You agreed to the Terms & Conditions.", "Goal saved."]);
  });
});

describe("a goal that was changed elsewhere too", () => {
  beforeEach(() => {
    server.add({ id: G, title: "Fast", description: "On Fridays." });
  });
  const clash = async () => {
    const app = await openList();
    await edit("Fast", "Fast well");
    server.reword(G, { title: "Fast in Lent", description: "Bread and water." });
    await press("goal-save");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${G}/edit`);
    expect(said()).toEqual([CHANGED]);
    expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(
      `${CHANGED}Keep my versionOpen the newer version`,
    );
    expect(server.goal(G)!.title).toBe("Fast in Lent");
    quiet();
    return app;
  };

  it("Keep my version: my words go over the newer ones; the rest stays as it is there", async () => {
    const app = await clash();
    await press("goal-form-keep-mine");
    await settle();
    expect(said()).toEqual(["Goal saved."]);
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(server.goal(G)).toMatchObject({ title: "Fast well", description: "Bread and water." });
    expect(goals().waiting).toEqual([]);
  });

  it("Keep my version, and the server is in trouble then: why, and Try again, from the heading", async () => {
    await clash();
    const { send } = server;
    const trouble = async (method: string, ...rest: unknown[]) => {
      if (method === "PATCH") throw new ApiError("server_error", 500);
      return send(method, ...(rest as [string, unknown]));
    };
    mockSend.mockImplementation(trouble);
    // In the form: the buttons of the choice have gone, and the screen reader is not left nowhere.
    await press("goal-form-keep-mine");
    await settle();
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([expect.stringMatching(SERVER)]);
    expect(screen.queryByTestId("goal-form-keep-mine")).toBeNull();
    expect(screen.getByTestId("goal-form-retry")).toBeTruthy();
    // On the goal's page: what was chosen stands, and it goes over the newer words.
    await back();
    quiet();
    await press("goal-words-retry");
    await settle();
    expect(landedOn()).toBeUndefined();
    expect(said()).toEqual([expect.stringMatching(SERVER)]);
    server.reword(G, { title: "Fast on Fridays" });
    mockSend.mockImplementation(send);
    quiet();
    await press("goal-words-retry");
    await settle();
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([CHANGED]);
    expect(screen.queryByTestId("goal-words-retry")).toBeNull();
    mockSend.mockImplementation(trouble);
    quiet();
    await press("goal-words-keep-mine");
    await settle();
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([expect.stringMatching(SERVER)]);
    mockSend.mockImplementation(send);
    await press("goal-words-retry");
    await settle();
    expect(server.goal(G)).toMatchObject({ title: "Fast well", description: "Bread and water." });
  });

  it("Open the newer version: it is read; then mine, or the newer one", async () => {
    const app = await clash();
    await press("goal-form-open-newer");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(screen.getByRole("header", { name: "Fast in Lent" })).toBeTruthy();
    expect(screen.getByTestId("goal-description")).toHaveTextContent("Bread and water.");
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
      `${CHANGED}Open my versionKeep my versionKeep the newer version`,
    );
    await press("goal-words-open-mine");
    await settle();
    expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
    expect(screen.getByTestId("goal-form-description")).toHaveDisplayValue("On Fridays.");
    await back();
    await press("goal-words-discard-mine");
    expect(question()).toMatchObject({
      title: "Discard what you wrote?",
      body: "It is not in your account, so it will be lost.",
    });
    expect(goals().waiting).toHaveLength(1);
    quiet();
    await answer("Discard what I wrote");
    await settle();
    expect(said()).toEqual(["What you wrote has been discarded."]);
    expect(landedOn()).toBe("screen-title");
    expect(goals().waiting).toEqual([]);
    expect(server.goal(G)!.title).toBe("Fast in Lent");
  });

  it("changed without internet, and met when it is back: the list and the page say it", async () => {
    await openList();
    server.down = OFFLINE;
    await edit("Fast", "Fast well");
    await press("goal-save");
    await settle();
    await back();
    server.reword(G, { title: "Fast in Lent" });
    await online();
    expect(rows()).toEqual([
      "Fast in Lent. Your changes are not in your account. Open it to see why.",
    ]);
    quiet();
    await open("Fast in Lent");
    expect(said()).toEqual([CHANGED]);
    await press("goal-words-keep-mine");
    await settle();
    expect(server.goal(G)!.title).toBe("Fast well");
    expect(screen.getByRole("header", { name: "Fast well" })).toBeTruthy();
    expect(screen.queryByTestId("goal-words-waits")).toBeNull();
  });

  it("another field changed there: both stand, and nothing is asked", async () => {
    await openList();
    server.down = OFFLINE;
    await edit("Fast", "Fast well");
    await press("goal-save");
    await settle();
    server.reword(G, { description: "Bread and water.", dueDate: "2027-03-19" });
    await online();
    expect(server.goal(G)).toMatchObject({
      ...{ title: "Fast well", description: "Bread and water.", dueDate: "2027-03-19" },
    });
    expect(goals().waiting).toEqual([]);
  });

  it("a server that does not compare: what the list has brought is never written over", async () => {
    server.versions = false;
    await openList();
    server.down = OFFLINE;
    await edit("Fast", "Fast well");
    await press("goal-save");
    await settle();
    server.reword(G, { title: "Fast in Lent" });
    server.down = null;
    await act(async () => void (await refreshGoals("current")));
    await online();
    expect(server.goal(G)!.title).toBe("Fast in Lent");
    expect(goals().waiting).toMatchObject([{ why: "changed", fields: { title: "Fast well" } }]);
  });
});

describe("a goal that has gone from the account, or was finished there", () => {
  beforeEach(() => {
    server.add({
      ...{ id: G, title: "Fast", description: "On Fridays." },
      checklist: [step(FISH, "Fish", true), step(WATER, "Water")],
    });
  });

  it("deleted there: the words and the steps stay, and can be saved as a new goal", async () => {
    const app = await openList();
    await edit("Fast", "Fast well");
    server.rows = [];
    await press("goal-save");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${G}/edit`);
    expect(said()).toEqual([MISSING]);
    expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(`${MISSING}Save as a new goal`);
    await back();
    expect(screen.getByRole("header", { name: "Fast well" })).toBeTruthy();
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
      `${MISSING}Save as a new goal`,
    );
    // It is not there: it cannot be finished or put away.
    expect(screen.queryByTestId("goal-complete")).toBeNull();
    expect(screen.queryByTestId("goal-archive")).toBeNull();
    quiet();
    await press("goal-words-as-new");
    await settle();
    expect(said()).toEqual(["Goal saved."]);
    expect(server.rows).toMatchObject([
      {
        ...{ title: "Fast well", description: "On Fridays.", status: "active" },
        checklist: [{ label: "Fish" }, { label: "Water" }],
      },
    ]);
    await online();
    expect(server.rows[0]!.checklist.map((s) => s.isCompleted)).toEqual([true, false]);
    expect(screen.queryByTestId("goal-words-waits")).toBeNull();
  });

  describe.each(["ios", "android"] as const)("on %s", (os) => {
    const was = Platform.OS;
    beforeEach(() => Object.defineProperty(Platform, "OS", { value: os, configurable: true }));
    afterEach(() => Object.defineProperty(Platform, "OS", { value: was, configurable: true }));

    it.each([
      [
        "a fault of the server",
        new ApiError("server_error", 500),
        "Something went wrong. Please try again.",
      ],
      [
        "too many at once",
        TOO_MANY,
        "That was too many changes in a short time. Wait a minute, then try again.",
      ],
    ] as const)(
      "deleted there, and Save as a new goal while the look-up is refused for %s: it stays, and says once why (polish lane data)",
      async (_, refusal, words) => {
        // The app as this system has it (VoiceOver, TalkBack), at the list of goals.
        await renderRouter(routesOn(os), { initialUrl: "/" });
        await settle();
        await act(async () => router.navigate(LIST));
        await settle();
        quiet();
        await edit("Fast", "Fast well");
        server.rows = [];
        await press("goal-save");
        await settle();
        await back();
        expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
          `${MISSING}Save as a new goal`,
        );
        server.down = refusal;
        quiet();
        await press("goal-words-as-new");
        await settle();
        expect(said()).toEqual([words]);
        expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
          `${MISSING}Save as a new goal`,
        );
        expect(goals().waiting).toMatchObject([{ id: G, why: "missing" }]);
        expect(server.rows).toEqual([]);
        server.down = null;
        quiet();
        await press("goal-words-as-new");
        await settle();
        expect(said()).toEqual(["Goal saved."]);
        expect(server.rows).toMatchObject([{ title: "Fast well" }]);
      },
    );

    it("kept by 1.4, and Save as a new goal finds it in the account: nothing is sent; the page says once only what is known (polish lane data, round 3)", async () => {
      await renderRouter(routesOn(os), { initialUrl: "/" });
      await settle();
      await act(async () => router.navigate(LIST));
      await settle();
      quiet();
      await edit("Fast", "Fast well");
      // The website is down: its answers say the goal is not there (as 1.4 read them).
      const kept = server.rows;
      server.rows = [];
      await press("goal-save");
      await settle();
      await back();
      // Back, with the goal as it was; this phone's copy as 1.4 kept it, without the account's
      // time of what it was written over.
      server.rows = kept;
      server.log = [];
      await act(async () =>
        useGoals.setState((s) => ({
          waiting: s.waiting.map(({ was: _was, seen: _seen, ...w }) => w),
        })),
      );
      expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
        `${MISSING}Save as a new goal`,
      );
      quiet();
      await press("goal-words-as-new");
      await settle();
      expect(said()).toEqual([UNSURE]);
      // The member chooses: the words say nothing of a change elsewhere, nor of a newer version.
      expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
        `${UNSURE}Open my versionKeep my versionKeep the version in your account`,
      );
      expect(screen.getByTestId("goal-words-waits")).not.toHaveTextContent(
        /changed elsewhere|newer/,
      );
      expect(screen.getByRole("header", { name: "Fast" })).toBeTruthy();
      expect(server.asked("PATCH", `/me/goals/${G}`)).toEqual([]);
      expect(server.goal(G)).toMatchObject({ title: "Fast", description: "On Fridays." });
      expect(server.rows).toHaveLength(1);
      // Open my version: the form has the member's words, and the way back to the account's.
      quiet();
      await press("goal-words-open-mine");
      await settle();
      // The form says once why it waits, as it opens.
      expect(said()).toEqual([UNSURE]);
      expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
      expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(
        `${UNSURE}Keep my versionOpen the version in your account`,
      );
      await press("goal-form-open-account");
      await settle();
      expect(screen.getByRole("header", { name: "Fast" })).toBeTruthy();
      // Keep my version: the member's words go, once.
      quiet();
      await press("goal-words-keep-mine");
      await settle();
      expect(said()).toEqual(["Goal saved."]);
      expect(server.asked("PATCH", `/me/goals/${G}`)).toEqual([`PATCH /me/goals/${G}`]);
      expect(server.goal(G)).toMatchObject({ title: "Fast well", description: "On Fridays." });
      expect(goals().waiting).toEqual([]);
    });

    /**
     * Fast, changed to Fast well while the website was down (its answers said the goal was not
     * there, as 1.4 read them); back on the goal's page with the website back (kept as 1.4 kept
     * it, `by14`), and its form opened again with Edit: the member's words, with Save as a new
     * goal under them, said once as it opens (on Android once what was said before has been heard).
     */
    async function goneOnItsForm(by14 = false) {
      await renderRouter(routesOn(os), { initialUrl: "/" });
      await settle();
      await act(async () => router.navigate(LIST));
      await settle();
      quiet();
      await edit("Fast", "Fast well");
      const kept = server.rows;
      server.rows = [];
      await press("goal-save");
      await settle();
      await back();
      server.rows = kept;
      server.log = [];
      if (by14) {
        await act(async () =>
          useGoals.setState((s) => ({
            waiting: s.waiting.map(({ was: _was, seen: _seen, ...w }) => w),
          })),
        );
      }
      quiet();
      await press("goal-edit");
      for (let n = 0; n < 15 && !said().length; n++) await settle(1000);
      expect(said()).toEqual([MISSING]);
      expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
      expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(
        `${MISSING}Save as a new goal`,
      );
    }

    it.each([
      ["Save as a new goal", "goal-form-as-new"],
      ["Save", "goal-save"],
    ])(
      "kept by 1.4, %s on its form finds it in the account: nothing is sent; the form says once only what is known (polish lane data, round 4)",
      async (_, button) => {
        await goneOnItsForm(true);
        quiet();
        await press(button);
        await settle(3000);
        expect(said()).toEqual([UNSURE]);
        // The form stays, with the member's words, and their choice.
        expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
        expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(
          `${UNSURE}Keep my versionOpen the version in your account`,
        );
        expect(server.log).toEqual([`GET /me/goals/${G}`]);
        expect(server.rows).toHaveLength(1);
        expect(server.goal(G)).toMatchObject({ title: "Fast", description: "On Fridays." });
        expect(goals().waiting).toMatchObject([
          { id: G, fields: { title: "Fast well" }, why: "unsure" },
        ]);
      },
    );

    it.each([
      ["Save as a new goal", "goal-form-as-new"],
      ["Save", "goal-save"],
    ])(
      "%s on its form, the account has it: the form's words arrive as a change, and it is said once (polish lane data, round 4)",
      async (_, button) => {
        await goneOnItsForm();
        await type("goal-form-description", "On Fridays in Lent.");
        quiet();
        await press(button);
        await settle(3000);
        expect(said()).toEqual(["Goal saved."]);
        expect(server.log[0]).toBe(`GET /me/goals/${G}`);
        expect(server.asked("POST", "/me/goals")).toEqual([]);
        expect(server.rows).toHaveLength(1);
        expect(server.goal(G)).toMatchObject({
          ...{ title: "Fast well", description: "On Fridays in Lent." },
          checklist: [{ label: "Fish" }, { label: "Water" }],
        });
        expect(goals().waiting).toEqual([]);
      },
    );

    it.each([
      ["Save as a new goal", "goal-form-as-new"],
      ["Save", "goal-save"],
    ])(
      "%s on its form without the internet: it still waits as gone, with the form's words, and says once that it needs the internet (polish lane data, round 4)",
      async (_, button) => {
        await goneOnItsForm();
        await type("goal-form-description", "On Fridays in Lent.");
        server.down = OFFLINE;
        quiet();
        await press(button);
        await settle(3000);
        expect(said()).toEqual([NOTHING_CHANGED]);
        expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(
          `${MISSING}Save as a new goal`,
        );
        expect(goals().waiting).toMatchObject([
          {
            ...{ id: G, why: "missing", base: null },
            fields: { title: "Fast well", description: "On Fridays in Lent." },
          },
        ]);
        // Online again, the list is read: the words go, as a change; nothing is made anew.
        server.down = null;
        await act(async () => void (await refreshGoals("current")));
        await settle(3000);
        expect(server.rows).toHaveLength(1);
        expect(server.goal(G)).toMatchObject({
          title: "Fast well",
          description: "On Fridays in Lent.",
        });
        expect(server.asked("POST", "/me/goals")).toEqual([]);
        expect(goals().waiting).toEqual([]);
      },
    );

    it.each([
      [
        "a fault of the server",
        new ApiError("server_error", 500),
        "Something went wrong. Please try again.",
      ],
      [
        "too many at once",
        TOO_MANY,
        "That was too many changes in a short time. Wait a minute, then try again.",
      ],
    ] as const)(
      "Save on its form while the look-up is refused for %s: it stays, and says once why, never that it goes by itself (polish lane data, round 4)",
      async (_, refusal, words) => {
        await goneOnItsForm();
        server.down = refusal;
        quiet();
        await press("goal-save");
        await settle(3000);
        expect(said()).toEqual([words]);
        expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(
          `${MISSING}Save as a new goal`,
        );
        expect(goals().waiting).toMatchObject([{ id: G, why: "missing" }]);
        expect(server.log).toEqual([`GET /me/goals/${G}`]);
        // Answered again, pressed again: the words arrive.
        server.down = null;
        quiet();
        await press("goal-save");
        await settle(3000);
        expect(said()).toEqual(["Goal saved."]);
        expect(server.rows).toHaveLength(1);
        expect(server.goal(G)).toMatchObject({ title: "Fast well" });
        expect(server.asked("POST", "/me/goals")).toEqual([]);
      },
    );
  });

  it("finished there: the page says so, with what was written, which can be a journal", async () => {
    const app = await openList();
    await open("Fast");
    server.down = OFFLINE;
    await addStep("Bread");
    await press("goal-edit");
    await settle();
    await type("goal-form-description", "On Fridays, and on Wednesdays.");
    server.down = null;
    server.finish(G);
    quiet();
    await press("goal-save");
    await settle();
    // The form has nothing more to offer: its page does.
    expect(app.getPathname()).toBe(`${LIST}/${G}`);
    expect(said()).toEqual([COMPLETED]);
    const left = "On Fridays, and on Wednesdays.\n\n- Bread";
    expect(screen.getByTestId("goal-words-written").props.children).toBe(`Fast\n\n${left}`);
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
      /Save as a journalDiscard what I wrote$/,
    );
    quiet();
    await press("goal-words-as-journal");
    await settle();
    expect(said()).toEqual(["Journal saved."]);
    expect(server.entries).toMatchObject([{ title: "Fast", body: left, goalId: G }]);
    expect(screen.queryByTestId("goal-words-waits")).toBeNull();
    expect(goals()).toMatchObject({ waiting: [], waitingSteps: [], drafts: {}, steps: {} });
    expect(screen.getByTestId(`journal-${server.entries[0]!.id}`)).toBeTruthy();
  });

  it("finished there: what was written can be let go of, when it is asked", async () => {
    await openList();
    server.down = OFFLINE;
    await edit("Fast", "Fast well");
    await press("goal-save");
    await settle();
    server.finish(G);
    await online();
    expect(screen.getByTestId("goal-words-waits")).toBeTruthy();
    quiet();
    await press("goal-words-discard-mine");
    await answer("Discard what I wrote");
    await settle();
    expect(said()).toEqual(["What you wrote has been discarded."]);
    expect(goals().waiting).toEqual([]);
    expect(server.goal(G)).toMatchObject({ title: "Fast", status: "completed" });
  });
});

it("Log out with a form open leaves nothing of it here", async () => {
  server.add({ id: G, title: "Fast" });
  await openList();
  await edit("Fast", "Fast well");
  const leaving = signOut();
  await settle(5000);
  await leaving;
  await settle();
  expect(goals()).toMatchObject({ owner: null, drafts: {}, waiting: [], current: [] });
});
