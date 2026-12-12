/**
 * The member's goals on the phone (src/store/goals.ts), what is asked of the server
 * (src/goals/actions.ts) and the steps ticked offline (src/sync/account.ts), against a server
 * that answers as the API's document says: nothing is made twice after a lost answer, nothing
 * typed is lost, an old answer never undoes a change, what was ticked waits and is sent in
 * order, and everything leaves the phone with the account.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";

import { onAgreementPrompt, resetAgreementPrompt } from "@/account/agreementPrompt";
import { ApiError } from "@/api/errors";
import {
  addStep,
  completeGoal,
  createGoal,
  deleteGoal,
  keepGoalDraft,
  loadGoal,
  refreshGoals,
  removeStep,
  saveGoal,
  setArchived,
  tickStep,
  writeStep,
} from "@/goals/actions";
import { fieldsOf, NO_FIELDS, type Goal, type GoalFields } from "@/goals/model";
import { milestonesChanged } from "@/milestones/changed";
import { useAccount } from "@/store/account";
import {
  findGoal,
  forgetGoals,
  GOALS_STORAGE_KEY,
  goalGone,
  NEW_GOAL,
  settleWaiting,
  useGoals,
} from "@/store/goals";
import { forgetJournals, useJournals } from "@/store/journals";
import { sendGoalTicks, startAccountSync, syncGoalTicks, syncNow } from "@/sync/account";

import { APP_ID, GoalsServer, OFFLINE } from "./support/goals-server";
import { internet } from "./support/network";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
const mockSend = jest.fn();
jest.mock("@/api/index", () => ({
  getApiClient: () => ({ send: (...a: unknown[]) => mockSend(...a) }),
  getAccountApi: () => ({ logout: async () => undefined }),
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));
jest.mock("@/milestones/changed", () => ({ milestonesChanged: jest.fn() }));

// eslint-disable-next-line import/first
import { clearAccountDataHere, handOver, signOut } from "@/account";
// eslint-disable-next-line import/first
import { forgetShelf } from "@/account/shelf";

const EMMA = { id: "u1", email: "emma@example.org", firstName: "Emma", lastName: "Dawson" };
const MARCUS = { id: "u2", email: "marcus@example.org", firstName: "Marcus", lastName: "Bryan" };

const state = () => useGoals.getState();
const here = (id: string) => findGoal(state(), id);
const title = (text: string, more: Partial<GoalFields> = {}): GoalFields => ({
  ...NO_FIELDS,
  title: text,
  ...more,
});
/** A server's answer that is let go when the test says. */
function heldBack() {
  let go!: () => void;
  const gate = new Promise<void>((resolve) => (go = resolve));
  return { gate, go };
}

let server: GoalsServer;
let asked: string[];
beforeEach(async () => {
  server = new GoalsServer();
  mockSend.mockReset().mockImplementation(server.send);
  jest.mocked(milestonesChanged).mockClear();
  resetAgreementPrompt();
  asked = [];
  onAgreementPrompt((why) => asked.push(why));
  forgetGoals();
  forgetJournals();
  useAccount.setState({ user: EMMA as never, agreementRequired: false, previous: null });
});
afterEach(() => {
  onAgreementPrompt(null);
  jest.restoreAllMocks();
});

describe("the two lists", () => {
  it("each comes whole, in the server's order, and is kept for the member who asked", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Pray", status: "archived" });
    server.add({ id: "g3", title: "Retreat", status: "completed" });
    expect(state().fetched).toEqual({ current: false, completed: false });
    expect(await refreshGoals("current")).toMatchObject({ ok: true });
    expect(await refreshGoals("completed")).toMatchObject({ ok: true });
    expect(state()).toMatchObject({ owner: "u1", fetched: { current: true, completed: true } });
    expect(state().current.map((g) => g.id)).toEqual(["g2", "g1"]);
    expect(state().completed.map((g) => g.id)).toEqual(["g3"]);
  });

  it("of any length: none of a long life's goals is left out", async () => {
    for (let i = 1; i <= 2101; i++) {
      server.add({ id: `g${i}`, title: `Goal ${i}`, status: "completed" });
    }
    expect(await refreshGoals("completed")).toMatchObject({ ok: true });
    expect(state().completed).toHaveLength(2101);
    expect(server.asked("GET")).toHaveLength(22);
  });

  it("offline, and when the server fails, what was here stays", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    server.down = OFFLINE;
    expect(await refreshGoals("current")).toEqual({ ok: false, failure: "offline" });
    server.down = new ApiError("server_error", 500);
    expect(await refreshGoals("current")).toEqual({ ok: false, failure: "server" });
    expect(here("g1")).not.toBeNull();
    expect(state().unavailable).toBe(false);
  });

  it("a server without goals says so, until it has them", async () => {
    server.older = true;
    expect(await refreshGoals("current")).toEqual({ ok: false, failure: "unavailable" });
    expect(state()).toMatchObject({ unavailable: true, fetched: { current: false } });
    server.older = false;
    await refreshGoals("current");
    expect(state().unavailable).toBe(false);
  });

  it("a goal finished elsewhere is in one list only", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    await server.send("POST", "/me/goals/g1/complete");
    await refreshGoals("completed");
    expect(state().current).toEqual([]);
    expect(state().completed.map((g) => g.id)).toEqual(["g1"]);
  });

  // The list is asked for as the page opens; a goal archived before it answers stays archived.
  it("an answer asked for before a change is asked for again", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    const old = JSON.parse(JSON.stringify(await server.send("GET", "/me/goals?list=current")));
    const { gate, go } = heldBack();
    mockSend.mockImplementationOnce(async () => {
      await gate;
      return old;
    });
    const asking = refreshGoals("current");
    await setArchived("g1", true);
    expect(here("g1")?.status).toBe("archived");
    go();
    await asking;
    expect(here("g1")?.status).toBe("archived");
  });

  it("one goal is read by its own address; one that is gone leaves the phone, its entries stay", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    server.goal("g1")!.title = "Fast on Fridays";
    expect(await loadGoal("g1")).toMatchObject({ ok: true });
    expect(here("g1")?.title).toBe("Fast on Fridays");
    useJournals.setState({
      owner: "u1",
      entries: [server.write({ id: "j1", title: "Day one", goalId: "g1" })],
    });
    server.rows = [];
    expect(await loadGoal("g1")).toEqual({ ok: false, failure: "missing" });
    expect(here("g1")).toBeNull();
    expect(useJournals.getState().entries).toMatchObject([{ id: "j1", goalId: null }]);
  });
});

describe("a new goal", () => {
  it("is sent with an id the app made, and its words stay until the server has it", async () => {
    const { gate, go } = heldBack();
    server.gate = gate;
    const making = createGoal(title(" Fast ", { dueDate: "2026-12-25" }), false);
    await act(async () => undefined);
    expect(state().drafts[NEW_GOAL]).toMatchObject({
      fields: { title: " Fast ", dueDate: "2026-12-25" },
      failed: false,
    });
    const { id } = state().drafts[NEW_GOAL]!;
    expect(id).toMatch(APP_ID);
    go();
    const result = await making;
    expect(result).toMatchObject({ ok: true, value: { id, title: "Fast", status: "active" } });
    expect(server.bodies).toEqual([
      { at: "POST /me/goals", body: { id, title: "Fast", dueDate: "2026-12-25" } },
    ]);
    expect(state().drafts).toEqual({});
    expect(state().current.map((g) => g.id)).toEqual([id]);
    expect(milestonesChanged).not.toHaveBeenCalled();
  });

  it("Already Completed finishes it at once, and the milestones are told", async () => {
    const result = await createGoal(title("Retreat"), true);
    expect(result).toMatchObject({ ok: true, value: { status: "completed" } });
    expect(state().completed).toHaveLength(1);
    expect(server.milestones).toHaveLength(1);
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
  });

  it("after a lost answer, trying again finds the goal the first try made", async () => {
    server.lose = 1;
    expect(await createGoal(title("Fast"), false)).toEqual({ ok: false, failure: "offline" });
    expect(server.rows).toHaveLength(1);
    expect(state().drafts[NEW_GOAL]).toMatchObject({ id: server.rows[0]!.id, failed: true });
    expect(await createGoal(title("Fast"), false)).toMatchObject({ ok: true });
    expect(server.rows).toHaveLength(1);
    expect(server.asked("PATCH")).toEqual([]);
  });

  it("with other words the second time, the one goal says what is written now", async () => {
    server.lose = 1;
    await createGoal(title("Fast", { description: "Fridays", dueDate: "2026-12-25" }), false);
    const now = title("Fast well", { description: "", dueDate: null });
    expect(await createGoal(now, false)).toMatchObject({
      ok: true,
      value: { title: "Fast well", description: null, dueDate: null },
    });
    expect(server.rows).toMatchObject([{ title: "Fast well", description: null, dueDate: null }]);
  });

  it("Start Goal lost, then Already Completed: one goal, finished", async () => {
    server.lose = 1;
    await createGoal(title("Fast"), false);
    expect(await createGoal(title("Fast"), true)).toMatchObject({
      ok: true,
      value: { status: "completed" },
    });
    expect(server.rows).toHaveLength(1);
    expect(server.milestones).toHaveLength(1);
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
  });

  // A finished goal cannot be changed or started again, so the lost one makes way for this one.
  it.each([
    ["Already Completed lost, then Start Goal", "Retreat", false],
    ["Already Completed lost, then with other words", "Advent retreat", true],
  ])("%s: one goal, as it is asked for now", async (_name, words, completed) => {
    server.lose = 1;
    await createGoal(title("Retreat"), true);
    expect(server.milestones).toHaveLength(1);
    expect(await createGoal(title(words), completed)).toMatchObject({ ok: true });
    expect(server.rows).toMatchObject([
      { title: words, status: completed ? "completed" : "active" },
    ]);
    expect(server.milestones.map((m) => m.title)).toEqual(completed ? [words] : []);
  });

  it("the same finished goal asked for twice keeps its one milestone", async () => {
    server.lose = 1;
    await createGoal(title("Retreat"), true);
    expect(await createGoal(title("Retreat"), true)).toMatchObject({ ok: true });
    expect(server.rows).toHaveLength(1);
    expect(server.milestones).toHaveLength(1);
    expect(server.asked("DELETE")).toEqual([]);
  });

  it("the list finds a goal whose answer was lost, and the form is empty again", async () => {
    server.lose = 1;
    await createGoal(title("Fast"), false);
    await refreshGoals("current");
    expect(state().drafts).toEqual({});
    expect(state().current).toHaveLength(1);
  });

  it("an id that is another's is made anew for the next try", async () => {
    const taken = jest.spyOn(server.taken, "has").mockReturnValueOnce(true);
    expect(await createGoal(title("Fast"), false)).toEqual({ ok: false, failure: "id_taken" });
    expect(state().drafts[NEW_GOAL]).toMatchObject({ id: null, failed: true });
    taken.mockRestore();
    expect(await createGoal(title("Fast"), false)).toMatchObject({ ok: true });
    const [first, second] = server.bodies.map((b) => b.body.id);
    expect(second).not.toBe(first);
  });

  it.each([
    ["offline", OFFLINE, "offline"],
    ["too many requests", new ApiError("rate_limited", 429), "rate_limited"],
    ["a server error", new ApiError("server_error", 500), "server"],
  ] as const)("%s: every word stays on the phone", async (_name, down, failure) => {
    server.down = down;
    const fields = title("Fast", { description: "Fridays", dueDate: "2026-12-25" });
    expect(await createGoal(fields, true)).toEqual({ ok: false, failure });
    expect(state().drafts[NEW_GOAL]).toMatchObject({ fields, completed: true, failed: true });
  });
});

describe("a form's unsaved words", () => {
  it("are kept for the member who wrote them, with the id of a try that was made", async () => {
    server.lose = 1;
    await createGoal(title("Fast"), true);
    const { id } = state().drafts[NEW_GOAL]!;
    keepGoalDraft("u1", NEW_GOAL, { title: "Fast well" });
    expect(state().drafts[NEW_GOAL]).toEqual({
      fields: { title: "Fast well" },
      id,
      completed: true,
      failed: true,
    });
    keepGoalDraft("u1", NEW_GOAL, {});
    expect(state().drafts).toEqual({});
    // A form that closes because its account signed out, or after another signed in.
    keepGoalDraft("u2", NEW_GOAL, { title: "Not mine" });
    keepGoalDraft(null, NEW_GOAL, { title: "Nobody's" });
    expect(state().drafts).toEqual({});
  });

  it("are not kept for a goal that has gone or was finished", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    keepGoalDraft("u1", "g1", { title: "Fast well" });
    expect(state().drafts.g1).toMatchObject({ fields: { title: "Fast well" } });
    await completeGoal("g1");
    expect(state().drafts).toEqual({});
    keepGoalDraft("u1", "g1", { title: "Fast well" });
    keepGoalDraft("u1", "gone", { title: "Fast well" });
    expect(state().drafts).toEqual({});
  });
});

describe("a change to a goal", () => {
  let g: Goal;
  beforeEach(async () => {
    server.add({ id: "g1", title: "Fast", description: "Fridays", dueDate: "2026-12-25" });
    server.add({ id: "g2", title: "Pray" });
    await refreshGoals("current");
    g = here("g1")!;
    server.log = [];
    server.bodies = [];
  });

  it("sends only what was changed here, so the website's own change stays", async () => {
    server.goal("g1")!.description = "Wednesdays and Fridays";
    const opened = fieldsOf(g);
    expect(
      await saveGoal(
        "g1",
        { ...opened, description: "Fridays" },
        title("Fast well", { description: "Fridays", dueDate: null }),
      ),
    ).toMatchObject({ ok: true });
    expect(server.bodies).toEqual([
      { at: "PATCH /me/goals/g1", body: { title: "Fast well", dueDate: null } },
    ]);
    expect(here("g1")).toMatchObject({
      title: "Fast well",
      description: "Wednesdays and Fridays",
      dueDate: null,
    });
    // Changed last: first in the list, as on the server.
    expect(state().current.map((x) => x.id)).toEqual(["g1", "g2"]);
  });

  it("with nothing changed, nothing is asked", async () => {
    expect(await saveGoal("g1", fieldsOf(g), fieldsOf(g))).toMatchObject({ ok: true });
    expect(server.log).toEqual([]);
  });

  it("that fails keeps its words; sent again after a lost answer, it is saved once", async () => {
    server.lose = 1;
    const words = { ...fieldsOf(g), title: "Fast well" };
    expect(await saveGoal("g1", fieldsOf(g), words)).toEqual({ ok: false, failure: "offline" });
    expect(state().drafts.g1).toMatchObject({ fields: { title: "Fast well" }, failed: true });
    expect(await saveGoal("g1", fieldsOf(g), words)).toMatchObject({ ok: true });
    expect(state().drafts).toEqual({});
    expect(here("g1")?.title).toBe("Fast well");
  });

  it("to a goal that was deleted, or finished, elsewhere is refused, and the phone knows", async () => {
    await server.send("POST", "/me/goals/g1/complete");
    const words = { ...fieldsOf(g), title: "Fast well" };
    expect(await saveGoal("g1", fieldsOf(g), words)).toEqual({ ok: false, failure: "completed" });
    expect(state().completed.map((x) => x.id)).toEqual(["g1"]);
    expect(state().drafts).toEqual({});
    server.rows = [];
    expect(await saveGoal("g2", title("Pray"), title("Pray daily"))).toEqual({
      ok: false,
      failure: "missing",
    });
    expect(here("g2")).toBeNull();
    expect(state().drafts).toEqual({});
  });

  it("Archive and Restore keep the goal, and can be asked for twice", async () => {
    expect(await setArchived("g1", true)).toMatchObject({ ok: true });
    expect(await setArchived("g1", true)).toMatchObject({ ok: true });
    expect(here("g1")?.status).toBe("archived");
    expect(await setArchived("g1", false)).toMatchObject({ ok: true });
    expect(here("g1")?.status).toBe("active");
    server.down = OFFLINE;
    expect(await setArchived("g1", true)).toEqual({ ok: false, failure: "offline" });
    expect(here("g1")?.status).toBe("active");
  });

  it("Delete takes it off the phone with what waited for it; a lost answer can be asked again", async () => {
    useJournals.setState({
      owner: "u1",
      entries: [server.write({ id: "j1", title: "Day one", goalId: "g1" })],
    });
    writeStep("g1", "Fish");
    server.lose = 1;
    expect(await deleteGoal("g1")).toEqual({ ok: false, failure: "offline" });
    expect(here("g1")).not.toBeNull();
    expect(await deleteGoal("g1")).toMatchObject({ ok: true });
    expect(here("g1")).toBeNull();
    expect(state().steps).toEqual({});
    expect(useJournals.getState().entries).toMatchObject([{ id: "j1", goalId: null }]);
  });
});

describe("Mark complete", () => {
  beforeEach(async () => {
    server.add({
      id: "g1",
      title: "Fast",
      checklist: [{ id: "s1", label: "Fish", isCompleted: false }],
    });
    await refreshGoals("current");
    server.log = [];
  });

  it("finishes the goal, which leaves In progress, and tells the milestones", async () => {
    expect(await completeGoal("g1")).toMatchObject({ ok: true });
    expect(state().current).toEqual([]);
    expect(state().completed).toMatchObject([{ id: "g1", status: "completed" }]);
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
  });

  it("a lost answer, asked again: one milestone, the same day", async () => {
    server.lose = 1;
    expect(await completeGoal("g1")).toEqual({ ok: false, failure: "offline" });
    const at = server.goal("g1")!.completedAt;
    expect(await completeGoal("g1")).toMatchObject({ ok: true });
    expect(here("g1")?.completedAt).toBe(at);
    expect(server.milestones).toHaveLength(1);
  });

  it("first sends what was ticked here, which could not be sent after", async () => {
    tickStep("g1", "s1", true);
    expect(await completeGoal("g1")).toMatchObject({ ok: true });
    expect(server.log).toEqual(["PATCH /me/goals/g1/checklist/s1", "POST /me/goals/g1/complete"]);
    expect(here("g1")?.checklist).toEqual([{ id: "s1", label: "Fish", isCompleted: true }]);
    expect(state().ticks).toEqual([]);
  });

  it("while a tick cannot be sent, the goal stays as it is", async () => {
    tickStep("g1", "s1", true);
    server.down = OFFLINE;
    expect(await completeGoal("g1")).toEqual({ ok: false, failure: "offline" });
    expect(server.asked("POST")).toEqual([]);
    expect(state().ticks).toHaveLength(1);
    expect(milestonesChanged).not.toHaveBeenCalled();
  });
});

describe("the checklist", () => {
  beforeEach(async () => {
    server.add({
      id: "g1",
      title: "Fast",
      checklist: [
        { id: "s1", label: "Fish", isCompleted: false },
        { id: "s2", label: "Water", isCompleted: false },
      ],
    });
    await refreshGoals("current");
    server.log = [];
    server.bodies = [];
  });
  const labels = () => here("g1")!.checklist.map((s) => s.label);

  it("a step is added under an id the app made, and the field is empty again", async () => {
    writeStep("g1", " Bread ");
    expect(await addStep("g1")).toMatchObject({ ok: true });
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
    expect(server.bodies[0]!.body.id).toMatch(APP_ID);
    expect(state().steps).toEqual({});
  });

  it("after a lost answer it is not added twice, and says what is typed now", async () => {
    writeStep("g1", "Bread");
    server.lose = 1;
    expect(await addStep("g1")).toEqual({ ok: false, failure: "offline" });
    expect(state().steps.g1).toMatchObject({ label: "Bread", id: expect.any(String) });
    writeStep("g1", "Bread and water");
    expect(await addStep("g1")).toMatchObject({ ok: true });
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual([
      "Fish",
      "Water",
      "Bread and water",
    ]);
    expect(labels()).toEqual(["Fish", "Water", "Bread and water"]);
  });

  it("the page read again finds a step whose answer was lost, and the field is empty", async () => {
    writeStep("g1", "Bread ");
    server.lose = 1;
    await addStep("g1");
    await loadGoal("g1");
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
    expect(state().steps).toEqual({});
  });

  it("what is typed while it is on its way is the next step", async () => {
    const { gate, go } = heldBack();
    writeStep("g1", "Bread");
    server.gate = gate;
    const adding = addStep("g1");
    await act(async () => undefined);
    writeStep("g1", "Bread Salt");
    go();
    await adding;
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
    expect(state().steps.g1).toEqual({ id: null, label: "Salt" });
  });

  it("a step removed takes its waiting tick with it, and can be asked for twice", async () => {
    tickStep("g1", "s1", true);
    server.lose = 1;
    expect(await removeStep("g1", "s1")).toEqual({ ok: false, failure: "offline" });
    expect(await removeStep("g1", "s1")).toMatchObject({ ok: true });
    expect(labels()).toEqual(["Water"]);
    expect(state().ticks).toEqual([]);
  });

  it("an added step keeps the goal's place in the list, as on the server", async () => {
    server.add({ id: "g2", title: "Pray" });
    await refreshGoals("current");
    writeStep("g1", "Bread");
    await addStep("g1");
    const mine = state().current.map((g) => g.id);
    await refreshGoals("current");
    expect(state().current.map((g) => g.id)).toEqual(mine);
  });
});

describe("steps ticked here", () => {
  beforeEach(async () => {
    for (const id of ["g1", "g2"]) {
      server.add({
        id,
        title: id,
        checklist: [
          { id: `${id}-a`, label: "A", isCompleted: false },
          { id: `${id}-b`, label: "B", isCompleted: false },
        ],
      });
    }
    await refreshGoals("current");
    server.log = [];
    server.bodies = [];
  });
  const done = (id: string) =>
    server
      .goal(id)!
      .checklist.filter((s) => s.isCompleted)
      .map((s) => s.label);

  it("are sent oldest first, one request each, and leave the phone once they are there", async () => {
    tickStep("g1", "g1-a", true);
    tickStep("g2", "g2-b", true);
    expect(await sendGoalTicks()).toBeNull();
    expect(server.log).toEqual([
      "PATCH /me/goals/g1/checklist/g1-a",
      "PATCH /me/goals/g2/checklist/g2-b",
    ]);
    expect([done("g1"), done("g2")]).toEqual([["A"], ["B"]]);
    expect(state()).toMatchObject({ ticks: [], ticksHeld: false });
    expect(here("g1")!.checklist[0]).toMatchObject({ isCompleted: true });
  });

  it("offline they wait, the latest for each step only, and go when the phone is back", async () => {
    server.down = OFFLINE;
    tickStep("g1", "g1-a", true);
    tickStep("g1", "g1-b", true);
    tickStep("g1", "g1-a", false);
    tickStep("g1", "g1-a", true);
    expect(await sendGoalTicks()).toBe("offline");
    expect(state()).toMatchObject({ ticksHeld: true });
    expect(state().ticks).toEqual([
      { goalId: "g1", stepId: "g1-b", isCompleted: true },
      { goalId: "g1", stepId: "g1-a", isCompleted: true },
    ]);
    server.down = null;
    server.bodies = [];
    await syncGoalTicks();
    expect(server.bodies).toHaveLength(2);
    expect(done("g1")).toEqual(["A", "B"]);
    expect(state()).toMatchObject({ ticks: [], ticksHeld: false });
  });

  it("changed on the website meanwhile, the tick made here is merged into it", async () => {
    server.down = OFFLINE;
    tickStep("g1", "g1-a", true);
    await sendGoalTicks();
    server.down = null;
    Object.assign(server.goal("g1")!, { title: "Renamed" });
    server.goal("g1")!.checklist[1]!.isCompleted = true;
    await sendGoalTicks();
    expect(here("g1")).toMatchObject({ title: "Renamed" });
    expect(here("g1")!.checklist.map((s) => s.isCompleted)).toEqual([true, true]);
  });

  it("one ticked again while it is on its way is sent again after", async () => {
    const { gate, go } = heldBack();
    server.gate = gate;
    tickStep("g1", "g1-a", true);
    const sending = sendGoalTicks();
    await act(async () => undefined);
    tickStep("g1", "g1-a", false);
    // Two runs at once are one.
    expect(sendGoalTicks()).toBe(sending);
    go();
    await sending;
    expect(server.bodies.map((b) => b.body)).toEqual([
      { isCompleted: true },
      { isCompleted: false },
    ]);
    expect(done("g1")).toEqual([]);
  });

  describe("more than the server takes in a minute", () => {
    beforeEach(() => void jest.useFakeTimers());
    afterEach(() => void jest.useRealTimers());
    const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
    /** A long checklist ticked offline, of which the server takes all but ten steps. */
    const tickMany = async () => {
      const steps = Array.from({ length: 70 }, (_, i) => ({ id: `s${i}`, label: `Step ${i}` }));
      server.add({
        id: "g3",
        title: "The Bible",
        checklist: steps.map((s) => ({ ...s, isCompleted: false })),
      });
      await refreshGoals("current");
      for (const step of steps) tickStep("g3", step.id, true);
      server.takes = 60;
      expect(await sendGoalTicks()).toBe("rate_limited");
      expect(done("g3")).toHaveLength(60);
      expect(state()).toMatchObject({ ticksHeld: true });
      expect(state().ticks).toHaveLength(10);
      server.takes = Infinity;
    };

    it.each([
      ["when it says", 20, 20_000],
      ["a minute later when it does not say", undefined, 60_000],
    ] as const)("the rest waits, and goes by itself %s", async (_when, wait, ms) => {
      server.wait = wait;
      await tickMany();
      await pass(ms - 1);
      expect(done("g3")).toHaveLength(60);
      await pass(1);
      expect(done("g3")).toHaveLength(70);
      expect(state()).toMatchObject({ ticks: [], ticksHeld: false });
    });

    it("refused twice, it is tried once when the later wait is over", async () => {
      await tickMany();
      server.limited = true;
      await pass(5_000);
      expect(await sendGoalTicks()).toBe("rate_limited");
      server.log = [];
      await pass(19_999);
      expect(server.log).toEqual([]);
      server.limited = false;
      await pass(1);
      expect(done("g3")).toHaveLength(70);
    });

    it("nothing is sent for a member who has signed out", async () => {
      await tickMany();
      server.limited = true;
      await signOut();
      server.limited = false;
      server.log = [];
      await pass(60_000);
      expect(server.log).toEqual([]);
    });
  });

  it("a step that is no longer there: the tick goes, the page is told, the rest is sent", async () => {
    server.goal("g1")!.checklist.shift();
    tickStep("g1", "g1-a", true);
    tickStep("g2", "g2-a", true);
    expect(await sendGoalTicks()).toBeNull();
    expect(state().refused).toEqual({ g1: "missing" });
    expect(here("g1")!.checklist.map((s) => s.id)).toEqual(["g1-b"]);
    expect(state().ticks).toEqual([]);
    expect(done("g2")).toEqual(["A"]);
  });

  it("the goal read again after a refusal never undoes a step added meanwhile", async () => {
    server.goal("g1")!.checklist.shift();
    const { gate, go } = heldBack();
    mockSend.mockImplementation(async (method: string, url: string, body?: unknown) => {
      const answer = await server.send(method, url, body);
      // The goal as it was when it was asked for comes late.
      if (method === "GET") await gate;
      return answer;
    });
    tickStep("g1", "g1-a", true);
    const sending = sendGoalTicks();
    writeStep("g1", "C");
    await addStep("g1");
    go();
    await sending;
    expect(here("g1")!.checklist.map((s) => s.label)).toEqual(["B", "C"]);
  });

  it("a goal finished elsewhere takes none of them, and is shown as it is", async () => {
    await server.send("POST", "/me/goals/g1/complete");
    server.log = [];
    tickStep("g1", "g1-a", true);
    tickStep("g1", "g1-b", true);
    expect(await sendGoalTicks()).toBeNull();
    expect(server.asked("PATCH")).toHaveLength(1);
    expect(here("g1")).toMatchObject({ status: "completed" });
    expect(state()).toMatchObject({ ticks: [], refused: { g1: "completed" } });
  });

  it("a goal deleted elsewhere leaves the phone with its ticks", async () => {
    server.rows = server.rows.filter((g) => g.id !== "g1");
    tickStep("g1", "g1-a", true);
    tickStep("g1", "g1-b", true);
    expect(await sendGoalTicks()).toBeNull();
    expect(here("g1")).toBeNull();
    expect(state()).toMatchObject({ ticks: [], refused: {} });
  });

  it("held for the Agreement: they wait, nothing opens over the page, and accepting it sends them", async () => {
    server.held = true;
    tickStep("g1", "g1-a", true);
    tickStep("g1", "g1-b", true);
    await syncGoalTicks();
    // The page that asks comes at a calm moment (agreement-comes.test.tsx).
    expect(asked).toEqual([]);
    expect(useAccount.getState().agreementRequired).toBe(true);
    expect(state()).toMatchObject({ ticksHeld: true });
    expect(state().ticks).toHaveLength(2);
    // Nothing more is asked while it waits.
    server.log = [];
    await syncGoalTicks();
    expect(server.log).toEqual([]);
    server.held = false;
    useAccount.setState({ agreementRequired: false });
    syncNow();
    await waitFor(() => expect(done("g1")).toEqual(["A", "B"]));
  });

  it("the sync sends what waited as the app opens, each as it is made, and what waits as the app or the internet comes back", async () => {
    const front: ((state: string) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, run) => {
      front.push(run as never);
      return { remove: () => undefined } as never;
    });
    tickStep("g1", "g1-a", true);
    jest.useFakeTimers();
    const stop = startAccountSync();
    const aMoment = () => act(async () => jest.advanceTimersByTimeAsync(300));
    try {
      await aMoment();
      expect(done("g1")).toEqual(["A"]);
      tickStep("g1", "g1-b", true);
      expect(done("g1")).toEqual(["A"]);
      await aMoment();
      expect(done("g1")).toEqual(["A", "B"]);
      server.down = OFFLINE;
      tickStep("g1", "g1-a", false);
      await aMoment();
      server.down = null;
      for (const back of front) back("active");
      await aMoment();
      expect(done("g1")).toEqual(["B"]);
      server.down = OFFLINE;
      tickStep("g1", "g1-b", false);
      await aMoment();
      await internet(false);
      server.down = null;
      await aMoment();
      expect(done("g1")).toEqual(["B"]);
      await internet(true);
      expect(done("g1")).toEqual([]);
    } finally {
      stop();
      jest.useRealTimers();
    }
    // The app's sync has ended: nothing listens any more.
    tickStep("g1", "g1-a", true);
    await internet(true);
    expect(done("g1")).toEqual([]);
  });
});

describe("what waits, once the server's goals are known", () => {
  const g = (more: Partial<Goal>): Goal => ({
    id: "g1",
    title: "Fast",
    description: null,
    status: "active",
    dueDate: null,
    completedAt: null,
    checklist: [],
    createdAt: "",
    updatedAt: "",
    ...more,
  });
  const draft = (fields: Partial<GoalFields>, more = {}) => ({
    fields,
    id: "g1",
    completed: false,
    failed: true,
    ...more,
  });
  const nothing = { drafts: {}, steps: {}, ticks: [] };

  it("a new goal that is there as it was written leaves the form; one written on stays", () => {
    const same = { ...nothing, drafts: { [NEW_GOAL]: draft({ title: "Fast " }) } };
    expect(settleWaiting(same, [g({})]).drafts).toEqual({});
    const more = { ...nothing, drafts: { [NEW_GOAL]: draft({ title: "Fast well" }) } };
    expect(settleWaiting(more, [g({})])).toEqual(more);
    const other = { ...nothing, drafts: { [NEW_GOAL]: draft({ title: "Fast" }, { id: "g9" }) } };
    expect(settleWaiting(other, [g({})])).toEqual(other);
  });

  it("one asked for as completed waits until it is", () => {
    const asked = {
      ...nothing,
      drafts: { [NEW_GOAL]: draft({ title: "Fast" }, { completed: true }) },
    };
    expect(settleWaiting(asked, [g({})])).toEqual(asked);
    expect(settleWaiting(asked, [g({ status: "completed" })]).drafts).toEqual({});
  });

  it("a finished goal takes no more changes", () => {
    const waiting = {
      drafts: { g1: draft({ title: "x" }), g2: draft({ title: "y" }) },
      steps: { g1: { id: null, label: "Bread" }, g2: { id: null, label: "Salt" } },
      ticks: [
        { goalId: "g1", stepId: "a", isCompleted: true },
        { goalId: "g2", stepId: "b", isCompleted: true },
      ],
    };
    const left = settleWaiting(waiting, [g({ status: "completed" })]);
    expect(Object.keys(left.drafts)).toEqual(["g2"]);
    expect(Object.keys(left.steps)).toEqual(["g2"]);
    expect(left.ticks.map((k) => k.goalId)).toEqual(["g2"]);
    expect(settleWaiting(waiting, [g({})])).toEqual(waiting);
  });
});

describe("kept on the phone", () => {
  const read = async () => {
    // Quick changes are written one after another.
    await new Promise((r) => setImmediate(r));
    return JSON.parse((await AsyncStorage.getItem(GOALS_STORAGE_KEY))!);
  };

  it("the lists, the unsaved words and the waiting ticks; not what only this run knows", async () => {
    server.add({
      id: "g1",
      title: "Fast",
      checklist: [{ id: "s1", label: "Fish", isCompleted: false }],
    });
    await refreshGoals("current");
    tickStep("g1", "s1", true);
    writeStep("g1", "Bread");
    keepGoalDraft("u1", NEW_GOAL, { title: "Pray" });
    useGoals.setState({ ticksHeld: true, refused: { g1: "missing" }, unavailable: true });
    const { state: kept, version } = await read();
    expect(version).toBe(1);
    expect(Object.keys(kept).sort()).toEqual([
      "completed",
      "current",
      "drafts",
      "fetched",
      "owner",
      "steps",
      "ticks",
    ]);
    expect(kept).toMatchObject({
      owner: "u1",
      current: [{ id: "g1" }],
      drafts: { [NEW_GOAL]: { fields: { title: "Pray" } } },
      steps: { g1: { label: "Bread" } },
      ticks: [{ stepId: "s1", isCompleted: true }],
    });
  });

  it("read back, only what is whole is taken", async () => {
    await AsyncStorage.setItem(
      GOALS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        state: {
          owner: "u1",
          current: [
            { id: "g1", title: "Fast" },
            { id: "g2" },
            "x",
            { id: "g3", title: "Done", status: "completed" },
          ],
          completed: [
            { id: "g4", title: "Retreat", status: "completed" },
            { id: "g5", title: "Not done" },
          ],
          fetched: { current: true, completed: "yes" },
          drafts: { new: { fields: { title: "Pray", dueDate: 5 }, id: 7, failed: true }, g1: null },
          steps: { g1: { label: "Bread" }, g2: { label: "" }, g3: 4 },
          ticks: [{ goalId: "g1", stepId: "s1", isCompleted: true }, { goalId: "g1" }, null],
        },
      }),
    );
    await useGoals.persist.rehydrate();
    expect(state().current.map((g) => g.id)).toEqual(["g1"]);
    expect(state().completed.map((g) => g.id)).toEqual(["g4"]);
    expect(state().fetched).toEqual({ current: true, completed: false });
    expect(state().drafts).toEqual({
      new: { fields: { title: "Pray" }, id: null, completed: false, failed: true },
    });
    expect(state().steps).toEqual({ g1: { id: null, label: "Bread" } });
    expect(state().ticks).toEqual([{ goalId: "g1", stepId: "s1", isCompleted: true }]);
    for (const broken of ["{}", JSON.stringify({ version: 1, state: null })]) {
      await AsyncStorage.setItem(GOALS_STORAGE_KEY, broken);
      await useGoals.persist.rehydrate();
      expect(state().current).toEqual([]);
    }
  });
});

describe("the phone forgets the goals with the account", () => {
  const fill = async () => {
    server.add({
      id: "g1",
      title: "Fast",
      checklist: [{ id: "s1", label: "Fish", isCompleted: false }],
    });
    server.add({ id: "g2", title: "Retreat", status: "completed" });
    await refreshGoals("current");
    await refreshGoals("completed");
    tickStep("g1", "s1", true);
    writeStep("g1", "Bread");
    keepGoalDraft("u1", NEW_GOAL, { title: "Pray" });
  };
  const empty = {
    owner: null,
    current: [],
    completed: [],
    fetched: { current: false, completed: false },
    drafts: {},
    steps: {},
    ticks: [],
  };

  it("on sign-out, with what waited sent first", async () => {
    await fill();
    await act(async () => signOut());
    expect(state()).toMatchObject(empty);
    expect(server.goal("g1")!.checklist).toEqual([{ id: "s1", label: "Fish", isCompleted: true }]);
  });

  /** What lies on Emma's shelf of her goals (src/account/shelf.ts). */
  const onHerShelf = async () => {
    const kept = JSON.parse((await AsyncStorage.getItem("viafidei-shelf.u1")) ?? "null");
    const parts = (kept?.parts ?? []) as { part: { goals?: unknown } }[];
    return parts.flatMap((p) => p.part.goals ?? []);
  };
  /** What only this phone has: the step ticked, the step typed and the goal being written. */
  const waits = {
    ticks: [{ goalId: "g1", stepId: "s1", isCompleted: true }],
    steps: { g1: { id: null, label: "Bread" } },
    drafts: {
      [NEW_GOAL]: { fields: { title: "Pray" }, id: null, completed: false, failed: false },
    },
  };
  beforeEach(() => forgetShelf("u1"));

  it("offline too, and when the server does not answer: a moment later, and for good", async () => {
    await fill();
    server.down = OFFLINE;
    await act(async () => signOut());
    expect(state()).toMatchObject(empty);
    expect(await onHerShelf()).toEqual([waits]);

    await forgetShelf("u1");
    server.down = null;
    useAccount.setState({ user: EMMA as never });
    server.rows = [];
    await fill();
    const { gate, go } = heldBack();
    server.gate = gate;
    jest.useFakeTimers();
    try {
      const leaving = signOut();
      await act(async () => jest.advanceTimersByTimeAsync(1900));
      expect(state().ticks).toHaveLength(1);
      await act(async () => jest.advanceTimersByTimeAsync(200));
      await leaving;
      expect(state()).toMatchObject(empty);
      expect(await onHerShelf()).toEqual([waits]);
      // The answer that comes at last brings nothing back.
      await act(async () => {
        go();
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(state()).toMatchObject(empty);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a step ticked offline before Log out is sent at the same member's next login", async () => {
    await fill();
    server.down = OFFLINE;
    await act(async () => signOut());
    server.down = null;
    server.log = [];
    await act(async () => void (await handOver("u1")));
    useAccount.setState({ user: EMMA as never });
    await act(async () => syncGoalTicks());
    expect(server.goal("g1")!.checklist[0]!.isCompleted).toBe(true);
    // One goal alone is not her list: that has not been asked for yet. Her words are here again.
    expect(state()).toMatchObject({
      ...{ owner: "u1", current: [], completed: [], ticks: [] },
      fetched: { current: false, completed: false },
      ...{ steps: waits.steps, drafts: waits.drafts },
    });
    expect(await onHerShelf()).toEqual([]);
    await refreshGoals("current");
    expect(state().current.map((g) => g.id)).toEqual(["g1"]);
  });

  it.each([
    ["another member signs in, and waits for her", async () => void (await handOver("u2")), true],
    ["her account is deleted, and is gone for good", async () => clearAccountDataHere(), false],
  ])("what was ticked offline is nobody else's: %s", async (_name, next, kept) => {
    await fill();
    server.down = OFFLINE;
    await act(async () => signOut());
    server.down = null;
    server.log = [];
    await act(async () => next());
    expect(state()).toMatchObject(empty);
    useAccount.setState({ user: MARCUS as never });
    await syncGoalTicks();
    expect(server.log).toEqual([]);
    expect(await onHerShelf()).toEqual(kept ? [waits] : []);
  });

  it("when the account is deleted", async () => {
    await fill();
    await act(async () => clearAccountDataHere());
    expect(state()).toMatchObject(empty);
  });

  it("when another member takes the phone's place, and not when the same one is back", async () => {
    await fill();
    useAccount.getState().setPrevious({ id: "u1", favorites: [], parishId: null });
    await act(async () => void (await handOver("u1")));
    expect(state().current).toHaveLength(1);
    useAccount.getState().setPrevious({ id: "u1", favorites: [], parishId: null });
    await act(async () => void (await handOver("u2")));
    expect(state()).toMatchObject(empty);
  });

  it("another member's goals are never shown to this one, nor are their ticks sent", async () => {
    await fill();
    useAccount.setState({ user: MARCUS as never });
    server.log = [];
    await syncGoalTicks();
    await sendGoalTicks();
    expect(server.log).toEqual([]);
    server.rows = [];
    await refreshGoals("current");
    expect(state()).toMatchObject({ ...empty, owner: "u2", fetched: { current: true } });
  });

  it("an answer that comes after the sign-out is kept for nobody, and nothing more is sent", async () => {
    const { gate, go } = heldBack();
    server.gate = gate;
    const making = createGoal(title("Fast"), false);
    const listing = refreshGoals("current");
    const finishing = completeGoal("g1");
    await act(async () => undefined);
    await act(async () => signOut());
    go();
    for (const result of await Promise.all([making, listing, finishing])) {
      expect(result).toEqual({ ok: false, failure: "signed_out" });
    }
    expect(state()).toMatchObject(empty);
    expect(server.asked("POST", "/complete")).toEqual([]);
    expect(milestonesChanged).not.toHaveBeenCalled();
  });

  it("with nobody signed in, nothing is asked and nothing is kept", async () => {
    useAccount.setState({ user: null });
    expect(await createGoal(title("Fast"), false)).toEqual({ ok: false, failure: "signed_out" });
    tickStep("g1", "s1", true);
    writeStep("g1", "Bread");
    expect(server.log).toEqual([]);
    expect(state()).toMatchObject(empty);
  });
});

it("a goal that has gone takes its draft, its step and its ticks along", () => {
  useGoals.setState({
    owner: "u1",
    drafts: { g1: { fields: { title: "x" }, id: null, completed: false, failed: false } },
    steps: { g1: { id: null, label: "Bread" } },
    ticks: [{ goalId: "g1", stepId: "s1", isCompleted: true }],
    refused: { g1: "missing" },
  });
  goalGone("g1");
  expect(state()).toMatchObject({ drafts: {}, steps: {}, ticks: [], refused: {} });
});
