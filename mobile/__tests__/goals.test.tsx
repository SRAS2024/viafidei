/**
 * Profile › Goals (1.4, design D5), through the whole app and the screen reader's tree, against
 * a server that answers as the API's document says: the filled toggle (In progress at the left,
 * Completed at the right) and the archived fold-out, one goal with its checklist, New goal and
 * Edit, Mark complete, Archive, Restore and Delete, what each says, where the screen reader is
 * after it, and what happens offline, held for the Agreement, refused, pressed twice, or with the
 * member gone meanwhile. A goal's journal is tested in goal-journal.test.tsx.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { Alert, StyleSheet } from "react-native";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { clearAccountDataHere, signOut } from "@/account";
import { ApiError } from "@/api/errors";
import { SUPPORTED_LOCALES, translate } from "@/i18n";
import { milestonesChanged } from "@/milestones/changed";
import { signedInForTests } from "@/onboarding/gate";
import { todayHere } from "@/reminders/useToday";
import { addDays, formatDate } from "@/screens/time";
import { useAccount } from "@/store/account";
import { forgetGoals, NEW_GOAL, useGoals } from "@/store/goals";
import { forgetJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";
import { startAccountSync } from "@/sync/account";
import { stackLabels } from "@/theme";

import {
  acceptTheAgreement,
  AGREEMENT,
  answer,
  comeBack,
  drawn,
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
import { GoalsServer, OFFLINE } from "./support/goals-server";
import { holdThePage, letGo } from "./support/nav";
import { internet } from "./support/network";

import { boxesIn, stands } from "./support/reader";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/routes/nav", () => jest.requireActual("./support/nav").withHeldBack);
const mockSend = jest.fn();
const mockAccept = jest.fn(async () => undefined);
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
const mockAgreement = () => AGREEMENT;
jest.mock("@/milestones/changed", () => ({ milestonesChanged: jest.fn() }));

// Whole journeys through the app: more than the default on a busy machine.
jest.setTimeout(60_000);

const LIST = "/profile/goals";
const dayFromNow = (days: number) => addDays(todayHere(), days);
const inWords = (date: string) =>
  new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric" }).format(
    new Date(`${date}T12:00:00`),
  );
const step = (id: string, label: string, isCompleted = false) => ({ id, label, isCompleted });
/** What is said when something that only the internet can do gets no answer. */
/** No answer while the phone is online (the website is down in these tests): round 4, round 2. */
const NOTHING_CHANGED = translate("en", "noAnswer.nothingChanged");

let server: GoalsServer;
let stopSync: () => void;
beforeEach(async () => {
  server = new GoalsServer();
  mockSend.mockReset().mockImplementation(server.send);
  mockAccept.mockClear();
  jest.mocked(milestonesChanged).mockClear();
  resetAgreementPrompt();
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
    // As the app does once it is open: what waits on the phone is sent.
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  letGo();
  stopSync();
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** The goal's own page, over the list, as a member opens it. */
async function openGoal(id: string) {
  const app = await openAt(LIST);
  await press(`goal-${id}`);
  await settle();
  expect(app.getPathname()).toBe(`${LIST}/${id}`);
  quiet();
  return app;
}
/** The drawn and focusable things of a page, in the order the screen reader meets them. */
function inOrder(testID: string): string[] {
  type Node = { props: Record<string, unknown>; children?: unknown[] };
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.props.accessibilityElementsHidden || n.props["aria-hidden"]) return;
    const id = n.props.testID as string | undefined;
    if (id && (n.props.accessible !== false || n.props.accessibilityRole)) out.push(id);
    for (const c of n.children ?? []) if (c && typeof c === "object") walk(c as Node);
  };
  walk(screen.getByTestId(testID) as unknown as Node);
  return [...new Set(out)];
}
/** New goal and the cards of the list (a goal made in the app has a long id). */
const cards = () =>
  inOrder("screen-goals").filter((id) => /^goal-(new|g\d|[a-z][a-z0-9]{19,39})$/.test(id));

describe("the list", () => {
  it("has the heading, the toggle over the whole width, New goal, then a card for each goal", async () => {
    server.add({ id: "g1", title: "Fast", dueDate: dayFromNow(-2) });
    server.add({
      id: "g2",
      title: "Pray the Rosary",
      dueDate: dayFromNow(5),
      checklist: [step("s1", "Find the beads", true), step("s2", "Learn the mysteries")],
    });
    server.add({ id: "g3", title: "Read Scripture" });
    const app = await openAt(LIST);
    expect(app.getPathname()).toBe(LIST);
    expect(landedOn()).toBe("screen-title");
    const toggle = screen.getByTestId("goals-list");
    expect(toggle.props).toMatchObject({
      accessibilityRole: "radiogroup",
      accessibilityLabel: "Goals to show",
    });
    const [left, right] = within(toggle).getAllByRole("button");
    expect(left!.props).toMatchObject({
      testID: "goals-list-current",
      accessibilityLabel: "In progress",
      accessibilityState: { selected: true },
    });
    expect(right!.props).toMatchObject({
      testID: "goals-list-completed",
      accessibilityLabel: "Completed",
      accessibilityState: { selected: false },
    });
    // The chosen half is filled in.
    const fill = (el: typeof left) => StyleSheet.flatten(el!.props.style).backgroundColor;
    expect(fill(left)).not.toBe(fill(right));

    // Latest change first, as on the website.
    expect(cards()).toEqual(["goal-new", "goal-g3", "goal-g2", "goal-g1"]);
    expect(screen.getByTestId("goal-new").props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "New goal",
    });
    expect(screen.getByTestId("goal-g3").props.accessibilityLabel).toBe("Read Scripture");
    expect(screen.getByTestId("goal-g2").props).toMatchObject({
      accessibilityRole: "link",
      accessibilityLabel: `Pray the Rosary. Due ${inWords(dayFromNow(5))}. 1 of 2 steps done`,
      accessibilityHint: "Opens this goal.",
    });
    expect(screen.getByTestId("goal-g1").props.accessibilityLabel).toBe(
      `Fast. Overdue, due ${inWords(dayFromNow(-2))}`,
    );
    // Both lists are asked for, so a switch is answered at once.
    expect(server.asked("GET", "/goals")).toHaveLength(2);
  });

  it("the toggle shows the completed goals, says how many, and keeps the screen reader on it", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Retreat", status: "completed" });
    server.add({ id: "g3", title: "Novena", status: "completed" });
    await openAt(LIST);
    quiet();
    await press("goals-list-completed");
    await settle();
    expect(said()).toEqual(["2 completed goals"]);
    expect(landedOn()).toBeUndefined();
    expect(screen.getByTestId("goals-list-completed").props.accessibilityState).toMatchObject({
      selected: true,
    });
    // The latest finished first; nothing here starts a goal.
    expect(cards()).toEqual(["goal-g3", "goal-g2"]);
    expect(screen.getByTestId("goal-g3").props.accessibilityLabel).toMatch(
      /^Novena\. Completed December 1, 2026$/,
    );
    await press("goals-list-current");
    await settle();
    expect(said()).toEqual(["2 completed goals", "1 goal in progress"]);
    expect(cards()).toEqual(["goal-new", "goal-g1"]);
    // The half that is already chosen says nothing again.
    await press("goals-list-current");
    await settle();
    expect(said()).toHaveLength(2);
  });

  it("says when there is none, on either half", async () => {
    await openAt(LIST);
    expect(screen.getByTestId("goals-empty")).toHaveTextContent("No goals in progress yet.");
    quiet();
    await press("goals-list-completed");
    await settle();
    expect(screen.getByTestId("goals-empty")).toHaveTextContent("No completed goals yet.");
    expect(said()).toEqual(["No completed goals yet."]);
    expect(screen.queryByTestId("goal-new")).toBeNull();
  });

  it("folds the archived goals at the end of In progress, with how many there are", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Sing", status: "archived" });
    server.add({ id: "g3", title: "Walk", status: "archived" });
    await openAt(LIST);
    const fold = screen.getByTestId("goals-archived");
    expect(fold.props.accessibilityLabel).toBe("Archived (2)");
    expect(stands(fold)).toEqual({ expanded: false });
    expect(screen.queryByTestId("goal-g2")).toBeNull();
    const all = inOrder("screen-goals");
    expect(all.indexOf("goals-archived")).toBeGreaterThan(all.indexOf("goal-g1"));
    await press("goals-archived");
    expect(cards()).toEqual(["goal-new", "goal-g1", "goal-g3", "goal-g2"]);
    await press("goals-list-completed");
    expect(screen.queryByTestId("goals-archived")).toBeNull();
  });

  it("a link to the finished goals opens on Completed", async () => {
    server.add({ id: "g1", title: "Retreat", status: "completed" });
    await openAt(`${LIST}?list=completed`);
    expect(screen.getByTestId("goals-list-completed").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(cards()).toEqual(["goal-g1"]);
  });

  // Round 4: the phone tells of its network, so no answer is Via Fidei not answering.
  it("with no answer it shows what was saved and says so; Try again says it again, or brings the list", async () => {
    server.add({ id: "g1", title: "Fast" });
    await openAt(LIST);
    server.add({ id: "g2", title: "Pray" });
    server.down = OFFLINE;
    await comeBack();
    await settle();
    expect(cards()).toEqual(["goal-new", "goal-g1"]);
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /Via Fidei isn't answering right now\. Showing what was saved/,
    );
    quiet();
    await press("load-retry");
    await settle();
    expect(said()).toEqual([
      expect.stringMatching(/Via Fidei isn't answering right now\. Showing what was saved/),
    ]);
    expect(landedOn()).toBeUndefined();
    server.down = null;
    quiet();
    await press("load-retry");
    await settle();
    // The notice goes, and its button with it: what came is said, on the toggle.
    expect(screen.queryByTestId("load-problem")).toBeNull();
    expect(said()).toEqual(["2 goals in progress"]);
    expect(landedOn()).toBe("goals-list-current");
    expect(cards()).toEqual(["goal-new", "goal-g2", "goal-g1"]);
  });

  it("with nothing saved and no answer it says why, and never that there are none", async () => {
    server.down = OFFLINE;
    await openAt(LIST);
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /hasn't been saved on this device yet/,
    );
    expect(screen.queryByTestId("goals-empty")).toBeNull();
    expect(said()).toEqual([expect.stringMatching(/hasn't been saved on this device yet/)]);
    quiet();
    // The other half is as unknown: its own notice is the answer to the switch.
    await press("goals-list-completed");
    await settle();
    expect(screen.queryByTestId("goals-empty")).toBeNull();
    expect(said()).toEqual([expect.stringMatching(/hasn't been saved on this device yet/)]);
    quiet();
    server.down = new ApiError("server_error", 500);
    await press("load-retry");
    await settle();
    const words = translate("en", "error.notLoaded");
    expect(screen.getByTestId("load-problem")).toHaveTextContent(words, { exact: false });
    expect(said()).toEqual([words]);
    quiet();
    server.down = null;
    await press("load-retry");
    await settle();
    // Once, though it answers the switch as well as Try again.
    expect(said()).toEqual(["No completed goals yet."]);
    expect(landedOn()).toBe("goals-list-completed");
  });

  it("the other half chosen while Try again is on its way: that one is answered, once", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Retreat", status: "completed" });
    await openAt(LIST);
    server.down = OFFLINE;
    await comeBack();
    await settle();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(/Showing what was saved/);
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    server.down = null;
    quiet();
    await press("load-retry");
    await press("goals-list-completed");
    await settle();
    expect(said()).toEqual(["1 completed goal"]);
    quiet();
    await act(async () => go());
    await settle();
    expect(screen.queryByTestId("load-problem")).toBeNull();
    expect(said()).toEqual([]);
    expect(landedOn()).toBeUndefined();
  });

  it("left while Try again is on its way: nothing is said of it on the page that is in front", async () => {
    server.down = OFFLINE;
    await openAt(LIST);
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("load-retry");
    await act(async () => router.navigate("/profile/settings"));
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(said()).toEqual([]);
    expect(landedOn()).toBeUndefined();
  });

  it("when the internet is back, what could not be had is asked for again by itself", async () => {
    server.down = OFFLINE;
    await openAt(LIST);
    expect(screen.getByTestId("load-problem")).toBeTruthy();
    // Why has been heard by then.
    await settle();
    server.add({ id: "g1", title: "Fast" });
    server.log = [];
    await internet(false);
    expect(server.log).toEqual([]);
    server.down = null;
    await internet(true);
    await settle();
    expect(screen.queryByTestId("load-problem")).toBeNull();
    expect(cards()).toEqual(["goal-new", "goal-g1"]);
    // Nothing is missing any more: it is not asked for each time the connection changes.
    server.log = [];
    await internet(true);
    expect(server.log).toEqual([]);
  });

  it("a server from before the goals says calmly that they are not available yet", async () => {
    server.older = true;
    await openAt(LIST);
    expect(screen.getByTestId("goals-unavailable")).toHaveTextContent(
      "Goals aren't available yet.",
    );
    expect(said()).toEqual(["Goals aren't available yet."]);
    for (const id of ["goals-list", "goal-new", "load-problem", "goals-empty"]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    // Asked again as the app comes back: they are there now.
    server.older = false;
    server.add({ id: "g1", title: "Fast" });
    await comeBack();
    await settle();
    expect(cards()).toEqual(["goal-new", "goal-g1"]);
  });

  it("Back from a goal returns to its card, and Back again to the row it was opened from", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Pray" });
    const app = await openAt("/profile");
    await press("profile-goals");
    await settle();
    await press("goal-g1");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(landedOn()).toBe("screen-title");
    await fireEvent.press(within(screen.getByTestId("screen-goal")).getByTestId("header-back"));
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(landedOn()).toBe("goal-g1");
    await fireEvent.press(within(screen.getByTestId("screen-goals")).getByTestId("header-back"));
    await settle();
    expect(app.getPathname()).toBe("/profile");
    expect(landedOn()).toBe("profile-goals");
    stayedInTheApp();
  });
});

describe("a double press", () => {
  /** Two presses before the page draws again. */
  const twice = async (testID: string) => {
    const run = pressOf(screen.getByTestId(testID));
    await act(async () => {
      run();
      run();
    });
  };
  beforeEach(() => {
    server.add({ id: "g2", title: "Pray" });
    server.add({
      id: "g1",
      title: "Fast",
      checklist: [step("s1", "Fish"), step("s2", "Water"), step("s3", "Bread")],
    });
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
  });

  it("opens one page: Back is where it was pressed", async () => {
    const app = await openAt(LIST);
    const opensOne = async (testID: string, page: string) => {
      const from = app.getPathname();
      await twice(testID);
      await settle();
      expect(app.getPathname()).toBe(page);
      await press("header-back");
      await settle();
      expect(app.getPathname()).toBe(from);
      expect(landedOn()).toBe(testID);
    };
    await opensOne("goal-new", `${LIST}/new`);
    await opensOne("goal-g1", `${LIST}/g1`);
    await press("goal-g1");
    await settle();
    await opensOne("goal-edit", `${LIST}/g1/edit`);
    await opensOne("goal-journal-new", `${LIST}/g1/journal/new`);
    await opensOne("journal-j1", `${LIST}/g1/journal/j1`);
  });

  it.each([["goal-complete"], ["goal-delete"]])("on %s asks one question", async (testID) => {
    await openGoal("g1");
    await twice(testID);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    await answer("Cancel");
    await settle();
    await press(testID);
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it("on Archive archives: its second half does not restore", async () => {
    await openGoal("g1");
    await press("goal-archive");
    await settle(200);
    expect(screen.getByTestId("goal-archive").props.accessibilityLabel).toBe("Restore");
    await press("goal-archive");
    await settle();
    expect(server.goal("g1")!.status).toBe("archived");
    expect(said()).toEqual(["Goal archived. It is under “Archived” on the Goals page."]);
  });

  it("on Remove removes one step, not the one that comes up in its place", async () => {
    await openGoal("g1");
    await press("step-remove-s1");
    await settle(200);
    expect(screen.queryByTestId("step-s1")).toBeNull();
    await press("step-remove-s2");
    await settle();
    expect(server.goal("g1")!.checklist.map((s) => s.id)).toEqual(["s2", "s3"]);
    await press("step-remove-s2");
    await settle();
    expect(server.goal("g1")!.checklist.map((s) => s.id)).toEqual(["s3"]);
  });

  it("on Add step adds one, and does not find the field empty", async () => {
    await openGoal("g1");
    await type("step-new", "Salt");
    await press("step-add");
    await settle(200);
    expect(screen.getByTestId("step-new")).toHaveDisplayValue("");
    await press("step-add");
    await settle();
    expect(server.goal("g1")!.checklist).toHaveLength(4);
    expect(screen.getByTestId("step-new").props.accessibilityLabel).toBe("New step");
    expect(said()).toEqual(["Step added: Salt"]);
  });

  it("on Try again tries once, though the answer is there at once", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    await press("goal-archive");
    await settle();
    quiet();
    await press("goal-retry");
    await settle(200);
    await press("goal-retry");
    await settle();
    expect(said()).toEqual([NOTHING_CHANGED]);
  });

  it("on Remove due date does not start the goal, whose button comes up in its place", async () => {
    await openAt(`${LIST}/new`);
    await type("goal-form-title", "Read");
    await press("goal-form-due");
    await press(`day-${dayFromNow(0)}`);
    await settle();
    await press("goal-form-due-remove");
    await settle(200);
    await press("goal-start");
    await settle();
    expect(server.asked("POST")).toEqual([]);
    await press("goal-start");
    await settle();
    expect(server.rows.map((g) => g.title)).toContain("Read");
  });

  it("on Already Completed asks one question", async () => {
    await openAt(`${LIST}/new`);
    await type("goal-form-title", "Read");
    await twice("goal-already");
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });
});

describe("one goal", () => {
  it("reads in order: title, when it is due, its words, the checklist, what can be done, its journal", async () => {
    server.add({
      id: "g1",
      title: "Fast",
      description: "Fridays, as a family.",
      dueDate: dayFromNow(-1),
      checklist: [step("s1", "Fish", true), step("s2", "Water")],
    });
    await openGoal("g1");
    const page = within(screen.getByTestId("screen-goal"));
    expect(page.getByTestId("screen-title").props).toMatchObject({
      accessibilityRole: "header",
      accessibilityLabel: "Fast",
    });
    expect(page.getByTestId("goal-when")).toHaveTextContent(
      `Overdue, due ${inWords(dayFromNow(-1))}`,
    );
    expect(page.getByTestId("goal-description")).toHaveTextContent("Fridays, as a family.");
    // The checklist's heading says how far it is, as one stop.
    expect(page.getByRole("header", { name: "Checklist, 1 of 2 steps done" })).toBeTruthy();
    expect(page.getByTestId("step-s1").props).toMatchObject({
      accessibilityLabel: "Fish",
      accessibilityValue: { text: "checkbox, checked" },
    });
    expect(stands(page.getByTestId("step-s2"))).toMatchObject({ checked: false });
    expect(page.getByTestId("step-remove-s1").props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Remove: Fish",
    });
    expect(
      inOrder("screen-goal").filter((id) =>
        /^(header-back|screen-title|goal-(?!checklist)|step-)/.test(id),
      ),
    ).toEqual([
      "header-back",
      "screen-title",
      "goal-when",
      "goal-description",
      "step-s1",
      "step-remove-s1",
      "step-s2",
      "step-remove-s2",
      "step-new",
      "step-add",
      "goal-complete",
      "goal-edit",
      "goal-archive",
      "goal-delete",
      "goal-journal-new",
      "goal-journal-empty",
    ]);
    for (const [id, name] of [
      ["goal-complete", "Mark complete"],
      ["goal-edit", "Edit"],
      ["goal-archive", "Archive"],
      ["goal-delete", "Delete"],
    ] as const) {
      expect(page.getByTestId(id).props).toMatchObject({
        accessibilityRole: "button",
        accessibilityLabel: name,
      });
    }
  });

  it("without a due date, words or steps it draws none of them", async () => {
    server.add({ id: "g1", title: "Fast" });
    await openGoal("g1");
    expect(screen.queryByTestId("goal-when")).toBeNull();
    expect(screen.queryByTestId("goal-description")).toBeNull();
    expect(screen.getByRole("header", { name: "Checklist" })).toBeTruthy();
  });

  it("left open overnight, it is overdue as soon as the app is back, before the server answers", async () => {
    const due = inWords(dayFromNow(0));
    server.add({ id: "g1", title: "Fast", dueDate: dayFromNow(0) });
    await openGoal("g1");
    expect(screen.getByTestId("goal-when")).toHaveTextContent(`Due ${due}`);
    server.gate = new Promise(() => undefined);
    const now = Date.now();
    try {
      jest.setSystemTime(now + 24 * 3_600_000);
      await comeBack();
      expect(screen.getByTestId("goal-when")).toHaveTextContent(`Overdue, due ${due}`);
      await press("header-back");
      await settle();
      expect(screen.getByTestId("goal-g1").props.accessibilityLabel).toBe(
        `Fast. Overdue, due ${due}`,
      );
    } finally {
      jest.setSystemTime(now);
    }
  });

  it("opens from its own address, and says when it is no longer there", async () => {
    await openAt(`${LIST}/gone`);
    const page = within(screen.getByTestId("screen-goal"));
    expect(page.getByTestId("goal-gone")).toHaveTextContent("This goal is no longer here.");
    expect(said()).toEqual(["This goal is no longer here."]);
    expect(landedOn()).toBe("screen-title");
  });

  it("offline, from its own address, it says why and opens once Try again brings it", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.down = OFFLINE;
    await openAt(`${LIST}/g1`);
    expect(screen.queryByTestId("goal-gone")).toBeNull();
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /hasn't been saved on this device yet/,
    );
    server.down = null;
    quiet();
    await press("load-retry");
    await settle();
    expect(screen.getByRole("header", { name: "Fast" })).toBeTruthy();
    expect(landedOn()).toBe("screen-title");
  });

  it("offline, it opens by itself when the internet is back, on its heading", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.down = OFFLINE;
    await openAt(`${LIST}/g1`);
    expect(said()).toEqual([expect.stringMatching(/hasn't been saved on this device yet/)]);
    server.down = null;
    quiet();
    await internet(true);
    await settle();
    expect(screen.getByRole("header", { name: "Fast" })).toBeTruthy();
    expect(screen.getByTestId("goal-complete")).toBeTruthy();
    expect(landedOn()).toBe("screen-title");
  });

  it("deleted on the website while it is open: the page says so, on its heading", async () => {
    server.add({ id: "g1", title: "Fast" });
    await openGoal("g1");
    server.rows = [];
    await comeBack();
    await settle();
    expect(screen.getByTestId("goal-gone")).toHaveTextContent("This goal is no longer here.");
    expect(said()).toEqual(["This goal is no longer here."]);
    expect(landedOn()).toBe("screen-title");
    expect(screen.queryByTestId("goal-complete")).toBeNull();
  });
});

describe("the checklist", () => {
  beforeEach(() => {
    server.add({
      id: "g1",
      title: "Fast",
      checklist: [step("s1", "Fish"), step("s2", "Water"), step("s3", "Bread")],
    });
  });
  const ticked = () => server.goal("g1")!.checklist.map((s) => s.isCompleted);

  it("a step is ticked at once, and sent", async () => {
    await openGoal("g1");
    await press("step-s2");
    expect(stands(screen.getByTestId("step-s2"))).toMatchObject({ checked: true });
    expect(screen.getByRole("header", { name: "Checklist, 1 of 3 steps done" })).toBeTruthy();
    await settle();
    expect(ticked()).toEqual([false, true, false]);
    expect(screen.queryByTestId("ticks-waiting")).toBeNull();
    // The box says its own new state; nothing is spoken over it.
    expect(said()).toEqual([]);
  });

  it("offline the tick stays, the page says it waits, and it is sent as the app comes back", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    await press("step-s1");
    await settle();
    expect(stands(screen.getByTestId("step-s1"))).toMatchObject({ checked: true });
    expect(screen.getByTestId("ticks-waiting")).toHaveTextContent(
      "What you checked is kept on this device until it can be sent.",
    );
    expect(ticked()).toEqual([false, false, false]);
    server.down = null;
    await comeBack();
    await settle();
    expect(ticked()).toEqual([true, false, false]);
    expect(screen.queryByTestId("ticks-waiting")).toBeNull();
  });

  it("what waits is said once, and goes as soon as the internet is back, on any page", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    await press("step-s1");
    await settle(2000);
    expect(said()).toEqual(["What you checked is kept on this device until it can be sent."]);
    await press("step-s3");
    await settle(2000);
    expect(said()).toHaveLength(1);
    await act(async () => router.navigate("/profile/settings"));
    await settle();
    server.down = null;
    await internet(true);
    await settle();
    expect(ticked()).toEqual([true, false, true]);
    expect(useGoals.getState().ticks).toEqual([]);
  });

  it("one the server refuses goes back, and the page says why", async () => {
    await openGoal("g1");
    server.goal("g1")!.checklist.splice(1, 1);
    await press("step-s2");
    await settle();
    await settle();
    expect(screen.queryByTestId("step-s2")).toBeNull();
    // The step went under the screen reader: it is put on the next one.
    expect(landedOn()).toBe("step-s3");
    expect(screen.getByTestId("tick-refused")).toHaveTextContent(/step.*no longer/i);
    expect(said()).toEqual(["That step is no longer in this goal."]);
    // It is told once: not again the next time the goal is opened.
    await press("header-back");
    await settle();
    await press("goal-g1");
    await settle();
    expect(screen.queryByTestId("tick-refused")).toBeNull();
  });

  it("Add step adds what is typed, says so, and leaves the field ready for the next", async () => {
    await openGoal("g1");
    await type("step-new", " Salt ");
    await press("step-add");
    await settle();
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual([
      "Fish",
      "Water",
      "Bread",
      "Salt",
    ]);
    expect(said()).toEqual(["Step added: Salt"]);
    expect(screen.getByTestId("step-new")).toHaveDisplayValue("");
    // The button that was pressed is still there: the reader keeps its place.
    expect(landedOn()).toBeUndefined();
  });

  it("an empty step is refused at the field, which says why; correcting it clears that", async () => {
    await openGoal("g1");
    await press("step-add");
    await settle(300);
    expect(landedOn()).toBe("step-new");
    expect(screen.getByTestId("step-new").props.accessibilityLabel).toBe(
      "New step, Write the step first.",
    );
    expect(server.asked("POST")).toEqual([]);
    await type("step-new", "x".repeat(201));
    expect(screen.getByTestId("step-new").props.accessibilityLabel).toMatch(/201.*200/);
    await type("step-new", "Salt");
    expect(screen.getByTestId("step-new").props.accessibilityLabel).toBe("New step");
  });

  it("offline Add step: it stands in the goal at once, says where it is, and goes by itself once", async () => {
    await openGoal("g1");
    await type("step-new", "Salt");
    // It arrives, and the answer does not.
    server.lose = 1;
    await press("step-add");
    await settle();
    expect(said()).toEqual([
      "Step added: Salt. Saved on this device. It goes to your account once Via Fidei answers again.",
    ]);
    expect(screen.getByTestId("step-new")).toHaveDisplayValue("");
    const { id } = useGoals.getState().waitingSteps[0]!;
    const step = screen.getByTestId(`step-${id}`);
    expect(boxesIn(screen)).toContain(step);
    expect(stands(step)).toMatchObject({ checked: false });
    expect(step.props.accessibilityLabel).toBe("Salt. Not in your account yet");
    // For the eye too.
    expect(screen.getByTestId(`step-${id}`)).toHaveTextContent("SaltNot in your account yet");
    expect(screen.getByRole("header", { name: "Checklist, 0 of 4 steps done" })).toBeTruthy();
    expect(screen.queryByTestId("goal-failure")).toBeNull();
    quiet();
    await internet(true);
    await settle();
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual([
      ...["Fish", "Water", "Bread", "Salt"],
    ]);
    expect(screen.getByTestId(`step-${id}`).props.accessibilityLabel).toBe("Salt");
    expect(said()).toEqual(["Goal saved."]);
    expect(landedOn()).toBeUndefined();
  });

  it("offline, one step after another: each waits, in its order, and can be removed again", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    for (const label of ["Salt", "Oil", "Ash"]) {
      await type("step-new", label);
      await press("step-add");
      await settle();
    }
    const [salt, oil, ash] = useGoals.getState().waitingSteps;
    quiet();
    await press(`step-remove-${oil!.id}`);
    await settle();
    expect(said()).toEqual(["Step removed: Oil"]);
    expect(landedOn()).toBe(`step-${ash!.id}`);
    expect(screen.queryByTestId(`step-${oil!.id}`)).toBeNull();
    await press(`step-${salt!.id}`);
    expect(stands(screen.getByTestId(`step-${salt!.id}`))).toMatchObject({ checked: true });
    server.down = null;
    await internet(true);
    await settle(2000);
    expect(server.goal("g1")!.checklist.slice(3)).toMatchObject([
      { label: "Salt", isCompleted: true },
      { label: "Ash", isCompleted: false },
    ]);
    expect(useGoals.getState()).toMatchObject({ waitingSteps: [], ticks: [], gone: [] });
  });

  it("a step that the website did not take says why, and Try again adds it once", async () => {
    await openGoal("g1");
    server.down = new ApiError("server_error", 500);
    await type("step-new", "Salt");
    await press("step-add");
    await settle();
    const why = translate("en", "waits.server");
    expect(said()).toEqual([why]);
    expect(screen.getByTestId("goal-words-failure")).toHaveTextContent(`${why}Try again`);
    // What is typed next is the next step.
    await type("step-new", "Oil");
    server.down = null;
    quiet();
    await press("goal-words-retry");
    await settle();
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual([
      ...["Fish", "Water", "Bread", "Salt"],
    ]);
    expect(said()).toEqual(["Goal saved."]);
    expect(screen.queryByTestId("goal-words-failure")).toBeNull();
    // Try again has gone with its notice: the page is named.
    expect(landedOn()).toBe("screen-title");
    expect(screen.getByTestId("step-new")).toHaveDisplayValue("Oil");
  });

  it("pressed twice before the page draws again, one step is added", async () => {
    await openGoal("g1");
    await type("step-new", "Salt");
    const add = pressOf(screen.getByTestId("step-add"));
    await act(async () => {
      add();
      add();
    });
    await settle();
    expect(server.goal("g1")!.checklist).toHaveLength(4);
    // The second press is the same press: nothing is sent or said for it.
    expect(server.asked("POST")).toHaveLength(1);
    expect(said()).toEqual(["Step added: Salt"]);
  });

  it("Done on the keyboard while a step is on its way asks nothing more", async () => {
    await openGoal("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await type("step-new", "Salt");
    await press("step-add");
    await settle(5000);
    await type("step-new", "Oil");
    await fireEvent(screen.getByTestId("step-new"), "submitEditing");
    await act(async () => go());
    await settle();
    expect(server.asked("POST")).toHaveLength(1);
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toContain("Salt");
    expect(said()).toEqual(["Step added: Salt"]);
    // What was typed after it is the next step, still to be added.
    expect(screen.getByTestId("step-new")).toHaveDisplayValue("Oil");
  });

  it("another page opened while a step is being removed keeps the screen reader", async () => {
    await openGoal("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("step-remove-s2");
    await press("goal-journal-new");
    await settle();
    expect(landedOn()).toBe("screen-title");
    quiet();
    await act(async () => go());
    await settle();
    expect(said()).toEqual(["Step removed: Water"]);
    expect(landedOn()).toBeUndefined();
  });

  it("Remove takes the step away, says so, and goes on to the next one", async () => {
    await openGoal("g1");
    await press("step-remove-s2");
    await settle();
    expect(screen.queryByTestId("step-s2")).toBeNull();
    expect(said()).toEqual(["Step removed: Water"]);
    expect(landedOn()).toBe("step-s3");
    await press("step-remove-s3");
    await settle();
    expect(landedOn()).toBe("step-s1");
    // The last one: on to New step.
    await press("step-remove-s1");
    await settle();
    expect(landedOn()).toBe("step-new");
    expect(server.goal("g1")!.checklist).toEqual([]);
  });
});

describe("Mark complete", () => {
  beforeEach(() => {
    server.add({ id: "g3", title: "Sing" });
    server.add({ id: "g2", title: "Pray" });
    server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish")] });
  });

  it("asks first; then the goal is finished, the list says so, and the next goal is in hand", async () => {
    const app = await openGoal("g1");
    await press("goal-complete");
    expect(question()).toEqual({
      title: "Mark “Fast” complete?",
      body: expect.stringMatching(/milestone/),
      buttons: [["Cancel", "cancel"], ["Mark complete"]],
    });
    expect(server.asked("POST")).toEqual([]);
    await answer("Mark complete");
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(server.goal("g1")!.status).toBe("completed");
    expect(said()).toEqual(["“Fast” is finished. It is under “Completed” and in your milestones."]);
    expect(cards()).toEqual(["goal-new", "goal-g2", "goal-g3"]);
    expect(landedOn()).toBe("goal-g2");
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
    await press("goals-list-completed");
    expect(cards()).toEqual(["goal-g1"]);
  });

  it("Cancel leaves the goal as it is", async () => {
    const app = await openGoal("g1");
    await press("goal-complete");
    await answer("Cancel");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(server.goal("g1")!.status).toBe("active");
  });

  it("the last goal in progress: back to the toggle", async () => {
    server.rows = server.rows.filter((g) => g.id === "g1");
    await openGoal("g1");
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    expect(cards()).toEqual(["goal-new"]);
    expect(landedOn()).toBe("goals-list-current");
  });

  it("offline it says why, by the buttons; Try again finishes it, once", async () => {
    const app = await openGoal("g1");
    server.lose = 1;
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(said()).toEqual([NOTHING_CHANGED]);
    expect(screen.getByTestId("goal-failure")).toHaveTextContent(`${NOTHING_CHANGED}Try again`);
    // It failed again: said again, and the button keeps its place.
    server.down = OFFLINE;
    quiet();
    await press("goal-retry");
    await settle();
    expect(said()).toEqual([NOTHING_CHANGED]);
    expect(screen.getByTestId("goal-retry")).toBeTruthy();
    server.down = null;
    await press("goal-retry");
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(server.milestones).toHaveLength(1);
  });

  it("changed between the refusal and Try again, the goal is shown and named as it is now", async () => {
    const app = await openGoal("g1");
    server.down = OFFLINE;
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    // Ticked here, and given other words on the website, before it is tried again.
    await press("step-s1");
    server.down = null;
    server.goal("g1")!.title = "Fast on Fridays";
    await comeBack();
    await settle();
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    quiet();
    await press("goal-retry");
    expect(screen.getByTestId("screen-title")).toHaveTextContent("Fast on Fridays");
    expect(stands(screen.getByTestId("step-s1"))).toMatchObject({ checked: true });
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(said()).toEqual([
      "“Fast on Fridays” is finished. It is under “Completed” and in your milestones.",
    ]);
  });

  it("when it could not be done, the page is as usable as before", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    await press("step-s1");
    expect(stands(screen.getByTestId("step-s1"))).toEqual({ checked: true });
  });

  it("done while another page is in front: back on the goal's page, it is a finished goal", async () => {
    const app = await openGoal("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-complete");
    await answer("Mark complete");
    await press("goal-journal-new");
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1/journal/new`);
    expect(said()).toEqual(["“Fast” is finished. It is under “Completed” and in your milestones."]);
    await act(async () => router.back());
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(screen.getByTestId("goal-when")).toHaveTextContent(/^Completed /);
    expect(screen.queryByTestId("goal-complete")).toBeNull();
  });

  it("a step ticked just before is in the finished goal", async () => {
    await openGoal("g1");
    const tick = pressOf(screen.getByTestId("step-s1"));
    await act(async () => tick());
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    expect(server.goal("g1")).toMatchObject({
      status: "completed",
      checklist: [step("s1", "Fish", true)],
    });
  });

  it("finished on the website meanwhile: nothing is lost, and the goal is under Completed", async () => {
    const app = await openGoal("g1");
    await server.send("POST", "/me/goals/g1/complete");
    await press("goal-archive");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(said()).toEqual([expect.stringMatching(/already completed/)]);
    expect(screen.getByTestId("goal-failure")).toHaveTextContent(/already completed/);
    expect(screen.queryByTestId("goal-retry")).toBeNull();
    // Archive has gone from a finished goal: the reader is on the heading, not on nothing.
    expect(screen.queryByTestId("goal-archive")).toBeNull();
    expect(landedOn()).toBe("screen-title");
  });

  it("too many requests are said as they are", async () => {
    await openGoal("g1");
    server.limited = true;
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    expect(said()).toEqual([expect.stringMatching(/too many changes/)]);
  });

  it("leaving the page while it is on its way leaves what is in front alone", async () => {
    const app = await openGoal("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-complete");
    await answer("Mark complete");
    await press("header-back");
    await settle();
    await act(async () => router.navigate("/profile/settings"));
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe("/profile/settings");
    expect(said()).toEqual(["“Fast” is finished. It is under “Completed” and in your milestones."]);
    expect(landedOn()).toBeUndefined();
  });

  it("a refusal that comes when another page is in front is said there, and moves nothing", async () => {
    const app = await openGoal("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-archive");
    await press("goal-journal-new");
    await settle();
    server.finish("g1");
    quiet();
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1/journal/new`);
    expect(said()).toEqual([expect.stringMatching(/already completed/)]);
    expect(landedOn()).toBeUndefined();
  });
});

describe("Archive, Restore and Delete", () => {
  beforeEach(() => {
    server.add({ id: "g2", title: "Pray" });
    server.add({
      id: "g1",
      title: "Fast",
      dueDate: dayFromNow(-3),
      checklist: [step("s1", "Fish")],
    });
  });

  it("Archive puts the goal away and says so; the same button restores it", async () => {
    await openGoal("g1");
    await press("goal-archive");
    await settle();
    expect(server.goal("g1")!.status).toBe("archived");
    expect(said()).toEqual(["Goal archived. It is under “Archived” on the Goals page."]);
    expect(landedOn()).toBeUndefined();
    const page = within(screen.getByTestId("screen-goal"));
    expect(page.getByTestId("goal-archived")).toHaveTextContent("Archived");
    // A goal put away is not overdue, and takes no new steps until it is back.
    expect(page.getByTestId("goal-when")).toHaveTextContent(`Due ${inWords(dayFromNow(-3))}`);
    for (const id of ["goal-complete", "goal-edit", "step-new", "step-add"]) {
      expect(page.queryByTestId(id)).toBeNull();
    }
    expect(page.getByTestId("step-s1")).toBeTruthy();
    const restore = page.getByTestId("goal-archive");
    expect(restore.props.accessibilityLabel).toBe("Restore");
    quiet();
    await press("goal-archive");
    await settle();
    expect(server.goal("g1")!.status).toBe("active");
    expect(said()).toEqual(["Goal restored. It is in progress again."]);
    expect(page.getByTestId("goal-archive").props.accessibilityLabel).toBe("Archive");
    expect(page.getByTestId("goal-complete")).toBeTruthy();
  });

  it("Back from a goal that was archived goes to the next card", async () => {
    await openGoal("g1");
    await press("goal-archive");
    await settle();
    await press("header-back");
    await settle();
    expect(cards()).toEqual(["goal-new", "goal-g2"]);
    expect(landedOn()).toBe("goal-g2");
    expect(screen.getByTestId("goals-archived").props.accessibilityLabel).toBe("Archived (1)");
  });

  it("finished elsewhere before Try again: it says so, and the screen reader is on the heading", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    await press("goal-archive");
    await settle();
    server.down = null;
    server.finish("g1");
    quiet();
    await press("goal-retry");
    await settle();
    expect(said()).toEqual([expect.stringMatching(/already completed/)]);
    // Nothing is to be tried again: the button has gone.
    expect(screen.queryByTestId("goal-retry")).toBeNull();
    expect(landedOn()).toBe("screen-title");
  });

  it("offline Archive says why; Try again does it and returns to the button", async () => {
    await openGoal("g1");
    server.down = OFFLINE;
    await press("goal-archive");
    await settle();
    expect(said()).toEqual([NOTHING_CHANGED]);
    expect(server.goal("g1")!.status).toBe("active");
    server.down = null;
    quiet();
    await press("goal-retry");
    await settle();
    expect(server.goal("g1")!.status).toBe("archived");
    expect(said()).toEqual(["Goal archived. It is under “Archived” on the Goals page."]);
    expect(landedOn()).toBe("goal-archive");
  });

  it("Delete asks first, in the website's words, and goes back to the list", async () => {
    const app = await openGoal("g1");
    await press("goal-delete");
    const asked = question();
    expect(asked.body).toMatch(/Fast/);
    expect(asked.body).not.toMatch(/journal|milestone/i);
    expect(asked.buttons).toEqual([
      ["Cancel", "cancel"],
      ["Delete", "destructive"],
    ]);
    await answer("Cancel");
    expect(server.goal("g1")).toBeTruthy();
    await press("goal-delete");
    await answer("Delete");
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(server.goal("g1")).toBeUndefined();
    expect(said()).toEqual(["Goal deleted."]);
    expect(landedOn()).toBe("goal-g2");
  });

  it("the question says what stays: the entries of the goal, and a finished one's milestone", async () => {
    server.write({ id: "j1", title: "Day one", goalId: "g1" });
    await server.send("POST", "/me/goals/g1/complete");
    await openAt(`${LIST}?list=completed`);
    await press("goal-g1");
    await settle();
    await press("goal-delete");
    expect(question().body).toMatch(/journal/i);
    expect(question().body).toMatch(/milestone/i);
  });

  it.each([
    ["deleted", "goal-delete", "Delete", "Goal deleted."],
    ["finished", "goal-complete", "Mark complete", expect.stringMatching(/^“Fast” is finished\./)],
  ])(
    "a goal being %s stays drawn as it was until its page has closed",
    async (_how, id, yes, words) => {
      await openGoal("g1");
      let go!: () => void;
      server.gate = new Promise<void>((resolve) => (go = resolve));
      await press(id);
      await answer(yes);
      expect(stands(screen.getByTestId(id))).toMatchObject({ busy: true });
      // Nothing is ticked any more on a goal that is about to go.
      expect(screen.getByTestId("step-s1").props.accessibilityState).toMatchObject({
        disabled: true,
      });
      // The page that is closing: it is still there while the one under it comes.
      const closing = holdThePage();
      await act(async () => go());
      await settle();
      expect(closing()).toBe(1);
      const page = within(screen.getByTestId("screen-goal"));
      expect(page.getByRole("header", { name: "Fast" })).toBeTruthy();
      expect(page.getByTestId("step-s1")).toBeTruthy();
      expect(page.getByTestId("goal-archive")).toBeTruthy();
      expect(page.queryByTestId("goal-gone")).toBeNull();
      expect(said()).toEqual([words]);
    },
  );
});

describe("a completed goal", () => {
  beforeEach(() => {
    server.add({
      id: "g1",
      title: "Retreat",
      description: "A quiet week.",
      status: "completed",
      checklist: [step("s1", "Book it", true), step("s2", "Pack")],
    });
  });

  it("is a record: the steps can be read and not changed, and it can only be deleted", async () => {
    await openAt(`${LIST}?list=completed`);
    await press("goal-g1");
    await settle();
    const page = within(screen.getByTestId("screen-goal"));
    expect(page.getByTestId("goal-when")).toHaveTextContent(/^Completed December/);
    expect(page.getByTestId("step-s1").props).toMatchObject({
      accessibilityValue: { text: "checkbox, checked" },
      accessibilityState: { disabled: true },
    });
    expect(stands(page.getByTestId("step-s2"))).toMatchObject({
      checked: false,
      disabled: true,
    });
    for (const id of [
      "step-remove-s1",
      "step-new",
      "goal-complete",
      "goal-edit",
      "goal-archive",
      "goal-journal-new",
      // Nothing was written for it, and nothing can be now.
      "goal-journal-empty",
    ]) {
      expect(page.queryByTestId(id)).toBeNull();
    }
    expect(page.getByTestId("goal-delete")).toBeTruthy();
  });

  it("cannot be edited from a link either", async () => {
    await openAt(LIST);
    await act(async () => router.navigate(`${LIST}/g1/edit`));
    await settle();
    expect(screen.getByTestId("goal-finished")).toHaveTextContent(/already completed/);
    expect(screen.queryByTestId("goal-save")).toBeNull();
  });
});

describe("New goal", () => {
  async function openForm() {
    const app = await openAt(LIST);
    await press("goal-new");
    await settle();
    quiet();
    return app;
  }

  it("has a title, a description, a due date that may be left out, and the two ways to save", async () => {
    const app = await openForm();
    expect(app.getPathname()).toBe(`${LIST}/new`);
    expect(
      inOrder("screen-goal-new").filter((id) => /^(header-back|screen-title|goal-)/.test(id)),
    ).toEqual([
      "header-back",
      "screen-title",
      "goal-form-title",
      "goal-form-description",
      "goal-form-due",
      "goal-start",
      "goal-already",
    ]);
    expect(screen.getByTestId("goal-form-title").props.accessibilityLabel).toBe("Title");
    expect(screen.getByTestId("goal-form-due").props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Due date (optional)",
      accessibilityValue: { text: "No due date" },
      accessibilityHint: "Opens a calendar to choose the date.",
    });
    expect(screen.getByTestId("goal-start").props.accessibilityLabel).toBe("Start Goal");
    expect(screen.getByTestId("goal-already").props.accessibilityLabel).toBe("Already Completed");
  });

  it("Start Goal makes it and opens it, so that steps can be added; Back is the list", async () => {
    const app = await openForm();
    await type("goal-form-title", " Fast ");
    await type("goal-form-description", "Fridays");
    await press("goal-start");
    await settle();
    const { id } = server.rows[0]!;
    expect(server.rows).toMatchObject([
      { title: "Fast", description: "Fridays", dueDate: null, status: "active" },
    ]);
    expect(app.getPathname()).toBe(`${LIST}/${id}`);
    expect(screen.getByTestId("step-new")).toBeTruthy();
    expect(said()).toEqual(["Goal started."]);
    expect(landedOn()).toBe("screen-title");
    expect(useGoals.getState().drafts).toEqual({});
    await fireEvent.press(within(screen.getByTestId("screen-goal")).getByTestId("header-back"));
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(cards()).toEqual(["goal-new", `goal-${id}`]);
  });

  it("Already Completed asks first, then the goal is under Completed and the list says so", async () => {
    const app = await openForm();
    await type("goal-form-title", "Retreat");
    await press("goal-already");
    expect(question()).toMatchObject({
      title: "Mark “Retreat” complete?",
      buttons: [["Cancel", "cancel"], ["Mark complete"]],
    });
    await answer("Mark complete");
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(server.rows).toMatchObject([{ title: "Retreat", status: "completed" }]);
    expect(said()).toEqual([
      "“Retreat” is finished. It is under “Completed” and in your milestones.",
    ]);
    expect(landedOn()).toBe("goal-new");
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
  });

  it("a title is needed: the field is focused and says so; nothing is asked or sent", async () => {
    await openForm();
    for (const button of ["goal-start", "goal-already"]) {
      quiet();
      await press(button);
      await settle();
      expect(landedOn()).toBe("goal-form-title");
      expect(screen.getByTestId("goal-form-title").props.accessibilityLabel).toBe(
        "Title, Add a title to save this goal.",
      );
      expect(said()).toEqual([]);
    }
    expect(server.asked("POST")).toEqual([]);
    await type("goal-form-title", "Fast");
    expect(screen.getByTestId("goal-form-title").props.accessibilityLabel).toBe("Title");
  });

  it("words over the website's limits are named with their count, at their field", async () => {
    await openForm();
    await type("goal-form-title", "Fast");
    await type("goal-form-description", "x".repeat(4001));
    await press("goal-start");
    await settle();
    expect(landedOn()).toBe("goal-form-description");
    // "4001" or "4,001": how a figure is written is decided for the whole app, not here.
    expect(screen.getByTestId("goal-form-description").props.accessibilityLabel).toMatch(
      /^Description \(optional\), This is 4,?001 characters long and the limit is 4,?000\./,
    );
    expect(server.asked("POST")).toEqual([]);
  });

  it("the due date opens the calendar on this month; a day chosen is the date, and can be removed", async () => {
    await openForm();
    await press("goal-form-due");
    const first = `${todayHere().slice(0, 8)}01`;
    const day = await screen.findByLabelText(new RegExp(`^${formatDate(first, "en")}`));
    expect(day.props.accessibilityState?.selected).not.toBe(true);
    quiet();
    await fireEvent.press(day);
    await settle();
    const due = () => screen.getByTestId("goal-form-due").props.accessibilityValue.text;
    expect(due()).toBe(inWords(first));
    expect(landedOn()).toBe("goal-form-due");
    quiet();
    await press("goal-form-due-remove");
    await settle();
    expect(due()).toBe("No due date");
    expect(said()).toEqual(["Due date removed."]);
    expect(screen.queryByTestId("goal-form-due-remove")).toBeNull();
    expect(landedOn()).toBe("goal-form-due");
  });

  it("offline the goal is saved here, its page opens, and it goes by itself, once", async () => {
    const app = await openForm();
    await type("goal-form-title", "Fast");
    await type("goal-form-description", "Fridays");
    // It arrives, and the answer does not.
    server.lose = 1;
    await press("goal-start");
    await settle();
    const { id } = useGoals.getState().waiting[0]!;
    expect(app.getPathname()).toBe(`${LIST}/${id}`);
    expect(said()).toEqual([translate("en", "noAnswer.waits.saved")]);
    expect(landedOn()).toBe("screen-title");
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(
      translate("en", "noAnswer.waits.newPage"),
    );
    quiet();
    await internet(true);
    await settle();
    expect(server.rows).toMatchObject([{ id, title: "Fast", description: "Fridays" }]);
    expect(said()).toEqual(["Goal saved."]);
    expect(screen.queryByTestId("goal-words-waits")).toBeNull();
  });

  it("pressed twice before the page draws again, one goal is made", async () => {
    await openForm();
    await type("goal-form-title", "Fast");
    const start = pressOf(screen.getByTestId("goal-start"));
    await act(async () => {
      start();
      start();
    });
    await settle();
    expect(server.rows).toHaveLength(1);
    expect(server.asked("POST", "/goals")).toHaveLength(1);
  });

  it("pressed again while the form is closing, no second goal is made", async () => {
    await openForm();
    await type("goal-form-title", "Fast");
    const closing = holdThePage();
    await press("goal-already");
    await answer("Mark complete");
    await settle();
    await press("goal-start");
    await settle();
    expect(closing()).toBe(1);
    expect(server.rows).toHaveLength(1);
    expect(server.asked("POST")).toHaveLength(1);
  });

  it("left while it is on its way: the page in front stays, and the member is told", async () => {
    const app = await openForm();
    await type("goal-form-title", "Fast");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-start");
    await fireEvent.press(within(screen.getByTestId("screen-goal-new")).getByTestId("header-back"));
    await settle();
    expect(app.getPathname()).toBe(LIST);
    quiet();
    await act(async () => go());
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(cards()).toEqual(["goal-new", `goal-${server.rows[0]!.id}`]);
    expect(said()).toEqual(["Goal started."]);
    expect(landedOn()).toBeUndefined();
    expect(useGoals.getState().drafts).toEqual({});
  });

  it("in another tab when the answer comes: nothing moves there, and the form has closed when they are back", async () => {
    const app = await openForm();
    await type("goal-form-title", "Fast");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-start");
    await press("tab-explore");
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    expect(said()).toEqual(["Goal started."]);
    expect(screen.getByTestId("tab-explore")).toBeSelected();
    await press("tab-profile");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/${server.rows[0]!.id}`);
    expect(screen.queryByTestId("screen-goal-new")).toBeNull();
    expect(server.rows).toHaveLength(1);
  });

  it("what was typed is back when the form is opened again; Discard empties it", async () => {
    await openForm();
    await type("goal-form-title", "Fast");
    await press("header-back");
    await settle();
    expect(useGoals.getState().drafts[NEW_GOAL]).toMatchObject({ fields: { title: "Fast" } });
    await press("goal-new");
    await settle();
    expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast");
    expect(screen.getByTestId("goal-form-draft")).toHaveTextContent(/unsaved writing is back/);
    quiet();
    await press("goal-form-discard");
    await settle();
    expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("");
    expect(screen.queryByTestId("goal-form-draft")).toBeNull();
    expect(said()).toEqual(["Draft discarded."]);
    expect(landedOn()).toBe("screen-title");
    expect(useGoals.getState().drafts).toEqual({});
  });

  it("typing that rests is kept on the phone, should the app be closed", async () => {
    await openForm();
    await type("goal-form-title", "Fast");
    expect(useGoals.getState().drafts).toEqual({});
    await settle(700);
    expect(useGoals.getState().drafts[NEW_GOAL]).toMatchObject({ fields: { title: "Fast" } });
  });

  it("the form open as the member signs out leaves nothing on the phone", async () => {
    await openForm();
    await type("goal-form-title", "Private");
    await act(async () => signOut());
    await waitFor(() => expect(screen.queryByTestId("goal-form-title")).toBeNull());
    await settle();
    expect(useGoals.getState()).toMatchObject({ owner: null, drafts: {}, current: [] });
    expect(said()).toEqual([]);
  });
});

describe("Edit", () => {
  beforeEach(() => {
    server.add({ id: "g1", title: "Fast", description: "Fridays", dueDate: "2027-03-19" });
  });

  it("has the goal's words; Save sends what changed and returns to the goal, on Edit", async () => {
    const app = await openGoal("g1");
    await press("goal-edit");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1/edit`);
    expect(screen.getByRole("header", { name: "Edit goal" })).toBeTruthy();
    expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast");
    expect(screen.getByTestId("goal-form-description")).toHaveDisplayValue("Fridays");
    expect(screen.getByTestId("goal-form-due").props.accessibilityValue.text).toBe(
      "March 19, 2027",
    );
    quiet();
    const baseUpdatedAt = server.goal("g1")!.updatedAt;
    await type("goal-form-title", "Fast well");
    await press("goal-form-due-remove");
    await settle();
    await press("goal-save");
    await settle();
    expect(server.bodies).toEqual([
      { at: "PATCH /me/goals/g1", body: { title: "Fast well", dueDate: null, baseUpdatedAt } },
    ]);
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(said()).toEqual(["Due date removed.", "Goal saved."]);
    expect(landedOn()).toBe("goal-edit");
    expect(screen.getByRole("header", { name: "Fast well" })).toBeTruthy();
  });

  it("deleted on the website while it is being changed: the words stay, and where they are", async () => {
    const app = await openGoal("g1");
    await press("goal-edit");
    await settle();
    await type("goal-form-title", "Fast well");
    server.rows = [];
    await press("goal-save");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1/edit`);
    expect(screen.getByTestId("goal-form-title")).toHaveDisplayValue("Fast well");
    const gone = translate("en", "waits.missing.goal");
    expect(screen.getByTestId("goal-form-waits")).toHaveTextContent(`${gone}Save as a new goal`);
    expect(screen.queryByTestId("goal-form-retry")).toBeNull();
    // The goal's own page, under it, has them too, and says the same when it is come back to.
    quiet();
    await fireEvent.press(
      within(screen.getByTestId("screen-goal-edit")).getByTestId("header-back"),
    );
    await settle();
    expect(screen.getByRole("header", { name: "Fast well" })).toBeTruthy();
    expect(screen.getByTestId("goal-words-waits")).toHaveTextContent(`${gone}Save as a new goal`);
    expect(said()).toEqual([gone]);
  });

  it("deleted on the website, with nothing written for it here: its page says so", async () => {
    await openGoal("g1");
    server.rows = [];
    await comeBack();
    await settle();
    expect(screen.getByTestId("goal-gone")).toHaveTextContent("This goal is no longer here.");
    expect(said()).toEqual(["This goal is no longer here."]);
    expect(landedOn()).toBe("screen-title");
  });
});

describe("the Agreement waits", () => {
  const held = () => {
    server.held = true;
    mockAccept.mockImplementation(async () => {
      server.held = false;
    });
  };

  it("Start Goal opens it, keeps the words, and starts the goal once it is accepted", async () => {
    const app = await openAt(LIST);
    await press("goal-new");
    await settle();
    await type("goal-form-title", "Fast");
    held();
    quiet();
    await press("goal-start");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    expect(said()).toEqual([
      "This is not saved yet. Accept the current Terms & Conditions to save it. Your writing is still here.",
    ]);
    await acceptTheAgreement();
    await settle();
    expect(server.rows).toMatchObject([{ title: "Fast" }]);
    expect(app.getPathname()).toBe(`${LIST}/${server.rows[0]!.id}`);
    expect(said()).toContain("Goal started.");
  });

  it("Mark complete opens it each time it is asked, and is done once it is accepted", async () => {
    server.add({ id: "g1", title: "Fast" });
    const app = await openGoal("g1");
    held();
    await press("goal-complete");
    await answer("Mark complete");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    // Closed without accepting: the page says why the goal is not finished, at the same button.
    quiet();
    await press("header-close");
    await settle();
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(landedOn()).toBe("goal-complete");
    expect(screen.getByTestId("goal-failure")).toHaveTextContent(
      /^To change your goals, accept the current Terms & Conditions first\./,
    );
    expect(server.goal("g1")!.status).toBe("active");
    // Asked again: it is shown again, and never answered by nothing. The button says what opens.
    expect(screen.getByTestId("goal-retry").props.accessibilityLabel).toBe("Terms & Conditions");
    await press("goal-retry");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    await acceptTheAgreement();
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(server.goal("g1")!.status).toBe("completed");
    expect(said()).toContain("“Fast” is finished. It is under “Completed” and in your milestones.");
    // The goal has left In progress, the last one there: on to the toggle.
    expect(landedOn()).toBe("goals-list-current");
  });

  it.each([
    ["the button", false],
    ["Try again, on a notice that goes with it", true],
  ])(
    "asked for with %s, it is done once it is accepted: the reader is on the button, then told",
    async (_name, fromNotice) => {
      server.add({ id: "g1", title: "Fast" });
      const app = await openGoal("g1");
      if (fromNotice) {
        server.down = OFFLINE;
        await press("goal-archive");
        await settle();
        server.down = null;
      }
      held();
      quiet();
      await press(fromNotice ? "goal-retry" : "goal-archive");
      await settle();
      expect(app.getPathname()).toBe("/account/agreement");
      expect(said()).toEqual([
        "To change your goals, accept the current Terms & Conditions first.",
      ]);
      quiet();
      await acceptTheAgreement();
      await settle(2000);
      expect(app.getPathname()).toBe(`${LIST}/g1`);
      expect(server.goal("g1")!.status).toBe("archived");
      // The Agreement's page says in its own words that it was accepted.
      expect(said()).toEqual([
        expect.any(String),
        "Goal archived. It is under “Archived” on the Goals page.",
      ]);
      expect(landedOn()).toBe("goal-archive");
    },
  );

  it.each([
    ["a goal's page", `${LIST}/g1`, "goal-archive"],
    ["New goal", `${LIST}/new`, "goal-start"],
  ])(
    "%s: closed without accepting, the reader is back on what was pressed, however slow the answer was",
    async (_name, url, control) => {
      server.add({ id: "g1", title: "Fast" });
      const app = await openAt(url);
      if (control === "goal-start") await type("goal-form-title", "Pray");
      held();
      let go!: () => void;
      server.gate = new Promise<void>((resolve) => (go = resolve));
      await press(control);
      await settle(5000);
      // Pressed again meanwhile, nothing more is asked.
      expect(stands(screen.getByTestId(control))).toMatchObject({ busy: true });
      await press(control);
      expect(server.asked("POST")).toHaveLength(1);
      await act(async () => go());
      await settle();
      expect(app.getPathname()).toBe("/account/agreement");
      await press("header-close");
      await settle();
      expect(app.getPathname()).toBe(url);
      expect(landedOn()).toBe(control);
    },
  );

  it("a step ticked as it begins to wait: the page says so and stays; the next one opens it, and both are sent after", async () => {
    server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish"), step("s2", "Water")] });
    const app = await openGoal("g1");
    held();
    quiet();
    await press("step-s1");
    await settle(5000);
    // The account said it to the app, not to a press: it is asked for at a calm moment.
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(useAccount.getState().agreementRequired).toBe(true);
    const waits = "What you checked is kept on this device until it can be sent.";
    expect(screen.getByTestId("ticks-waiting")).toHaveTextContent(waits);
    expect(said()).toEqual([waits]);
    await press("step-s2");
    await settle();
    expect(app.getPathname()).toBe("/account/agreement");
    await acceptTheAgreement();
    await settle(2000);
    expect(app.getPathname()).toBe(`${LIST}/g1`);
    expect(server.goal("g1")!.checklist.map((s) => s.isCompleted)).toEqual([true, true]);
    expect(screen.queryByTestId("ticks-waiting")).toBeNull();
  });

  it("deleting a goal never waits for it", async () => {
    server.add({ id: "g1", title: "Fast" });
    const app = await openGoal("g1");
    held();
    await press("goal-delete");
    await answer("Delete");
    await settle();
    expect(app.getPathname()).toBe(LIST);
    expect(server.rows).toEqual([]);
  });
});

describe("the member goes meanwhile", () => {
  it("an answer that comes after the sign-out says nothing and opens nothing", async () => {
    server.add({ id: "g1", title: "Fast" });
    await openGoal("g1");
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    await press("goal-archive");
    await act(async () => signOut());
    await act(async () => go());
    // The landing is drawn, and then it is named.
    for (let i = 0; i < 5; i++) await settle();
    expect(landedOn()).toBe("landing-heading");
    expect(said()).toEqual([]);
    expect(useGoals.getState()).toMatchObject({ owner: null, current: [], completed: [] });
    expect(screen.queryByTestId("screen-goal")).toBeNull();
  });

  // Drawn without the sign-in wall, a page stays after the login has ended: this is what the eye
  // and the screen reader meet in the moment before the landing has taken over.
  const staysUntilTheLanding = async (file: string, url: string, words?: string) => {
    const route = jest.requireActual(`../app/(tabs)/${file}`);
    const path = file.replace(/^\(\w+\)\//, "");
    for (const leave of [signOut, clearAccountDataHere]) {
      await act(async () => signedInForTests());
      const page = await renderRouter({ [path]: route.default }, { initialUrl: url });
      await settle();
      // What waits to be sent is drawn too.
      if (url.endsWith("/g1")) {
        server.down = OFFLINE;
        await press("step-s1");
        await type("step-new", "Salt");
        await settle(2000);
        expect(screen.getByTestId("ticks-waiting")).toBeTruthy();
      }
      if (words) expect(screen.getByTestId(words)).toBeTruthy();
      const before = drawn();
      expect(before.length).toBeGreaterThan(10);
      expect(screen.queryByTestId("load-problem")).toBeNull();
      quiet();
      await act(async () => leave());
      expect(useAccount.getState().user).toBeNull();
      // Every word is gone from where a page could show it.
      expect(useGoals.getState()).toMatchObject({
        ...{ owner: null, current: [], completed: [], steps: {}, ticks: [] },
      });
      expect(drawn()).toEqual(before);
      await settle();
      expect(drawn()).toEqual(before);
      expect(said()).toEqual([]);
      expect(landedOn()).toBeUndefined();
      server.down = null;
      await page.unmount();
    }
  };

  it.each([
    ["(profile)/profile/goals/index", "/profile/goals"],
    ["(profile)/profile/goals/index", "/profile/goals?list=completed"],
    ["(profile)/profile/goals/new", "/profile/goals/new"],
    ["(profile)/profile/goals/[id]/index", "/profile/goals/g1"],
    ["(profile)/profile/goals/[id]/index", "/profile/goals/g3"],
    ["(profile)/profile/goals/[id]/edit", "/profile/goals/g1/edit"],
    ["(profile)/profile/goals/[id]/edit", "/profile/goals/g3/edit"],
    ["(profile)/profile/goals/[id]/journal/new", "/profile/goals/g1/journal/new"],
    ["(profile)/profile/goals/[id]/journal/[entry]/index", "/profile/goals/g1/journal/j1"],
    ["(profile)/profile/goals/[id]/journal/[entry]/edit", "/profile/goals/g1/journal/j1/edit"],
    ["(content)/saved/journals/index", "/saved/journals"],
    ["(content)/saved/journals/[id]/index", "/saved/journals/j1"],
  ])("%s at %s stays as it is until the landing is there", async (file, url) => {
    server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish"), step("s2", "Water")] });
    server.add({ id: "g2", title: "Pray", status: "archived" });
    server.add({ id: "g3", title: "Retreat", status: "completed" });
    server.write({ id: "j1", title: "Day one", body: "Bread and water.", goalId: "g1" });
    await staysUntilTheLanding(file, url);
  });

  it.each([
    ["(profile)/profile/goals/index", "/profile/goals", "goals-empty"],
    ["(profile)/profile/goals/index", "/profile/goals?list=completed", "goals-empty"],
    ["(content)/saved/journals/index", "/saved/journals", "journals-empty"],
  ])("%s at %s goes on saying that there are none", staysUntilTheLanding);
});

describe("large text, tablets and Android", () => {
  const column = (testID: string) => {
    type Node = { type?: unknown; props: Record<string, unknown>; children?: unknown[] };
    const scroller = (n: Node): Node | null => {
      if (n.type === "RCTScrollView") return n;
      for (const c of n.children ?? []) {
        const hit = typeof c === "object" && c ? scroller(c as Node) : null;
        if (hit) return hit;
      }
      return null;
    };
    return StyleSheet.flatten(
      scroller(screen.getByTestId(testID) as unknown as Node)!.props.contentContainerStyle as never,
    ) as { width?: number; marginLeft?: number };
  };
  const laidOut = (testID: string, width: number) =>
    act(async () => {
      screen.getByTestId(testID).props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width, height: 1180 } },
      });
    });

  it("on a phone the two halves share the whole width, In progress at the left, in every language", async () => {
    await onDevice({ width: 390, height: 844 }, async () => {
      await openAt(LIST);
      expect(StyleSheet.flatten(screen.getByTestId("goals-list").props.style).flexDirection).toBe(
        "row",
      );
      for (const id of ["goals-list-current", "goals-list-completed"]) {
        expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({
          flexGrow: 1,
          flexBasis: 0,
        });
      }
    });
    for (const locale of SUPPORTED_LOCALES) {
      const halves = [translate(locale, "goals.inProgress"), translate(locale, "goals.completed")];
      expect([locale, stackLabels(1, halves)]).toEqual([locale, false]);
    }
  });

  it("at the largest sizes the two halves stand one under the other, in whole words", async () => {
    await onDevice({ width: 390, height: 844, fontScale: 3.1 }, async () => {
      server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish")] });
      await openAt(LIST);
      const style = StyleSheet.flatten(screen.getByTestId("goals-list").props.style);
      expect(style.flexDirection).toBe("column");
      for (const id of ["goals-list-current", "goals-list-completed"]) {
        const half = screen.getByTestId(id);
        expect(
          within(half).getByText(half.props.accessibilityLabel).props.numberOfLines,
        ).toBeUndefined();
      }
      await press("goal-g1");
      await settle();
      const label = within(screen.getByTestId("step-s1")).getByText("Fish");
      expect(label.props.numberOfLines).toBeUndefined();
    });
  });

  it.each([
    ["an iPad", "ios", 1032],
    ["a large Android tablet", "android", 1280],
  ] as const)("%s keeps every page in the centred column", async (_name, os, width) => {
    server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish")] });
    await onDevice({ os, width }, async () => {
      await openAt(LIST);
      await laidOut("screen-goals", width);
      const centred = { width: 736, marginLeft: (width - 736) / 2 };
      expect(column("screen-goals")).toMatchObject(centred);
      await press("goal-g1");
      await settle();
      await laidOut("screen-goal", width);
      expect(column("screen-goal")).toMatchObject(centred);
      await press("goal-edit");
      await settle();
      await laidOut("screen-goal-edit", width);
      expect(column("screen-goal-edit")).toMatchObject(centred);
    });
  });

  it("on Android a step, its Remove and every button are at least 48 dp", async () => {
    server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish")] });
    await onDevice({ os: "android", width: 412, height: 915 }, async () => {
      await openGoal("g1");
      for (const id of [
        "step-s1",
        "step-remove-s1",
        "step-add",
        "goal-complete",
        "goal-edit",
        "goal-archive",
        "goal-delete",
        "goal-journal-new",
      ]) {
        const style = StyleSheet.flatten(
          typeof screen.getByTestId(id).props.style === "function"
            ? screen.getByTestId(id).props.style({ pressed: false })
            : screen.getByTestId(id).props.style,
        );
        expect(Math.max(style.minHeight ?? 0, style.height ?? 0)).toBeGreaterThanOrEqual(48);
      }
    });
  });
});

it("every page and action stays in the app: nothing opens the website", async () => {
  server.add({ id: "g1", title: "Fast", checklist: [step("s1", "Fish")] });
  await openGoal("g1");
  for (const id of ["step-s1", "goal-edit"]) await press(id);
  await settle();
  stayedInTheApp();
});
