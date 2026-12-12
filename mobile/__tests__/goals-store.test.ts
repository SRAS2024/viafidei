/**
 * The member's goals on the phone (src/store/goals.ts), what is asked of the server
 * (src/goals/actions.ts) and the steps ticked offline (src/sync/account.ts), against a server
 * that answers as the API's document says: what is saved stands in its list at once and goes to
 * the account once, also after a lost answer; nothing typed is lost and nothing newer is written
 * over; an old answer never undoes a change; what was ticked waits and is sent in order; and
 * everything leaves the phone with the account. What waits for long is in unsent-goals.test.ts.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";

import { onAgreementPrompt, resetAgreementPrompt } from "@/account/agreementPrompt";
import { ApiError } from "@/api/errors";
import {
  addStep,
  completeGoal,
  deleteGoal,
  discardMine,
  keepGoalDraft,
  keepMine,
  loadGoal,
  refreshGoals,
  removeStep,
  saveGoal,
  saveMine,
  sendGoalAgain,
  setArchived,
  tickStep,
  writeStep,
} from "@/goals/actions";
import { fieldsOf, NO_FIELDS, type GoalFields, type GoalHere } from "@/goals/model";
import { milestonesChanged } from "@/milestones/changed";
import { useAccount } from "@/store/account";
import {
  findGoal,
  forgetGoals,
  goalDeleted,
  GOALS_STORAGE_KEY,
  goalsHere,
  NEW_GOAL,
  sendWaitingGoals,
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
/** Saves the form of a new goal; `id`: the one that an earlier save of it got. */
const making = (fields: GoalFields, completed = false, id: string | null = null) =>
  saveGoal({ fields, opened: NO_FIELDS, goal: id ? here(id) : null, id, completed });
/** The form of a goal that was opened as `goal` is, with other words in it. */
const changed = (goal: GoalHere, words: Partial<GoalFields>) => ({
  fields: { ...fieldsOf(goal), ...words },
  opened: fieldsOf(goal),
  goal,
  id: goal.id,
  completed: false,
});
const changing = (goal: GoalHere, words: Partial<GoalFields>) => saveGoal(changed(goal, words));
/** What a goal that is on this phone only says of itself. */
const NEW = { is: "new", why: null };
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
  it("stands in its list as it is saved, and goes to the account under an id the app made", async () => {
    const { gate, go } = heldBack();
    server.gate = gate;
    const saving = making(title(" Fast ", { dueDate: "2026-12-25" }));
    await act(async () => undefined);
    const [waits] = goalsHere(state()).current;
    expect(waits).toMatchObject({ title: "Fast", dueDate: "2026-12-25", waits: NEW });
    const { id } = waits!;
    expect(id).toMatch(APP_ID);
    go();
    const result = await saving;
    expect(result).toMatchObject({
      ok: true,
      value: { id, title: "Fast", status: "active", waits: undefined },
    });
    expect(server.bodies).toEqual([
      { at: "POST /me/goals", body: { id, title: "Fast", dueDate: "2026-12-25" } },
    ]);
    expect(state()).toMatchObject({ drafts: {}, waiting: [] });
    expect(state().current.map((g) => g.id)).toEqual([id]);
    expect(milestonesChanged).not.toHaveBeenCalled();
  });

  it("Already Completed finishes it at once, and the milestones are told", async () => {
    const result = await making(title("Retreat"), true);
    expect(result).toMatchObject({ ok: true, value: { status: "completed" } });
    expect(state().completed).toHaveLength(1);
    expect(server.milestones).toHaveLength(1);
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
  });

  it("after a lost answer it is saved here, and the next try finds the goal the first one made", async () => {
    server.lose = 1;
    const lost = await making(title("Fast"));
    expect(lost).toMatchObject({ ok: true, value: { title: "Fast", waits: NEW } });
    expect(server.rows).toHaveLength(1);
    const { id } = goalsHere(state()).current[0]!;
    expect(id).toBe(server.rows[0]!.id);
    expect(await sendGoalAgain(id)).toMatchObject({ ok: true, value: { id } });
    expect(here(id)).not.toHaveProperty("waits");
    expect(server.rows).toHaveLength(1);
    expect(server.asked("PATCH")).toEqual([]);
  });

  it("with other words the second time, the one goal says what is written now", async () => {
    server.lose = 1;
    await making(title("Fast", { description: "Fridays", dueDate: "2026-12-25" }));
    const [there] = goalsHere(state()).current;
    const now = { title: "Fast well", description: "", dueDate: null };
    expect(await changing(there!, now)).toMatchObject({
      ok: true,
      value: { title: "Fast well", description: null, dueDate: null },
    });
    expect(server.rows).toMatchObject([{ title: "Fast well", description: null, dueDate: null }]);
    expect(state().waiting).toEqual([]);
  });

  it("Start Goal lost, then Already Completed: one goal, finished", async () => {
    server.lose = 1;
    await making(title("Fast"));
    const { id } = server.rows[0]!;
    expect(await making(title("Fast"), true, id)).toMatchObject({
      ok: true,
      value: { status: "completed" },
    });
    expect(server.rows).toHaveLength(1);
    expect(server.milestones).toHaveLength(1);
    expect(milestonesChanged).toHaveBeenCalledTimes(1);
  });

  it("the same with other words: they are in it as it is finished", async () => {
    server.lose = 1;
    await making(title("Fast"));
    const { id } = server.rows[0]!;
    expect(await making(title("Fast well"), true, id)).toMatchObject({ ok: true });
    expect(server.rows).toMatchObject([{ title: "Fast well", status: "completed" }]);
    expect(server.milestones.map((m) => m.title)).toEqual(["Fast well"]);
  });

  // A finished goal cannot be changed or started again, so the lost one makes way for this one.
  it.each([
    ["Already Completed lost, then Start Goal", "Retreat", false],
    ["Already Completed lost, then with other words", "Advent retreat", true],
  ])("%s: one goal, as it is asked for now", async (_name, words, completed) => {
    server.lose = 1;
    await making(title("Retreat"), true);
    expect(server.milestones).toHaveLength(1);
    const { id } = server.rows[0]!;
    expect(await making(title(words), completed, id)).toMatchObject({ ok: true });
    expect(server.rows).toMatchObject([
      { title: words, status: completed ? "completed" : "active" },
    ]);
    expect(server.milestones.map((m) => m.title)).toEqual(completed ? [words] : []);
  });

  it("the same finished goal asked for twice keeps its one milestone", async () => {
    server.lose = 1;
    await making(title("Retreat"), true);
    expect(await sendGoalAgain(server.rows[0]!.id)).toMatchObject({ ok: true });
    expect(server.rows).toHaveLength(1);
    expect(server.milestones).toHaveLength(1);
    expect(server.asked("DELETE")).toEqual([]);
  });

  it("the list finds a goal whose answer was lost: it waits no more", async () => {
    server.lose = 1;
    await making(title("Fast"));
    await refreshGoals("current");
    expect(state().waiting).toEqual([]);
    expect(state().current).toHaveLength(1);
    expect(goalsHere(state()).current).toEqual(state().current);
  });

  it("an id that is another's: it goes at once under a new one, with all that was written for it", async () => {
    server.down = OFFLINE;
    await making(title("Fast"));
    const { id } = goalsHere(state()).current[0]!;
    writeStep(id, "Fish");
    await addStep(id);
    writeStep(id, "Bread");
    keepGoalDraft("u1", id, { fields: title("Fast well"), opened: title("Fast") });
    useJournals.setState({ owner: "u1" });
    useJournals.getState().wait({
      ...{ id: "caaaaaaaaaaaaaaaaaaaaaaaa", base: null, goalId: id },
      fields: { title: "Day one", body: "", date: "2026-12-12" },
    });
    server.down = null;
    server.taken.add(id);
    const again = await sendGoalAgain(id);
    expect(again).toMatchObject({ ok: true, value: { title: "Fast" } });
    const [goal] = goalsHere(state()).current;
    expect(goal!.id).not.toBe(id);
    expect(goal!.checklist.map((s) => s.label)).toEqual(["Fish"]);
    expect(state().steps).toEqual({ [goal!.id]: "Bread" });
    expect(state().drafts).toMatchObject({ [goal!.id]: { fields: { title: "Fast well" } } });
    await waitFor(() => expect(server.entries).toMatchObject([{ goalId: goal!.id }]));
  });

  it.each([
    ["too many requests", new ApiError("rate_limited", 429), "rate_limited"],
    ["a server error", new ApiError("server_error", 500), "server"],
    ["words that are refused", new ApiError("invalid_request", 400), "invalid"],
  ] as const)(
    "%s: every word stays on the phone, with the reason",
    async (_name, down, failure) => {
      server.down = down;
      const fields = title("Fast", { description: "Fridays", dueDate: "2026-12-25" });
      const result = await making(fields, true);
      const [there] = goalsHere(state()).completed;
      expect(result).toEqual({ ok: false, failure, id: there!.id });
      expect(there).toMatchObject({ ...fields, waits: { is: "new", why: failure } });
    },
  );

  it("held for the Terms & Conditions: it waits for them, and the account is known to wait", async () => {
    server.held = true;
    const result = await making(title("Fast"));
    const [there] = goalsHere(state()).current;
    expect(result).toEqual({ ok: false, failure: "agreement", id: there!.id });
    expect(there!.waits).toEqual({ is: "new", why: "agreement" });
    expect(useAccount.getState().agreementRequired).toBe(true);
  });
});

describe("a form's unsaved words", () => {
  const typed = (words: string) => ({ fields: title(words), opened: title("Fast") });

  it("are kept for the member who wrote them", () => {
    keepGoalDraft("u1", NEW_GOAL, typed("Fast well"));
    expect(state().drafts).toEqual({ [NEW_GOAL]: typed("Fast well") });
    keepGoalDraft("u1", NEW_GOAL, null);
    expect(state().drafts).toEqual({});
    // A form that closes because its account signed out, or after another signed in.
    keepGoalDraft("u2", NEW_GOAL, typed("Not mine"));
    keepGoalDraft(null, NEW_GOAL, typed("Nobody's"));
    expect(state().drafts).toEqual({});
  });

  it("wait for the member to say what is to become of them once the goal was finished", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    keepGoalDraft("u1", "g1", typed("Fast well"));
    expect(state().drafts.g1).toEqual(typed("Fast well"));
    await completeGoal("g1");
    expect(state().drafts).toEqual({});
    expect(here("g1")).toMatchObject({
      ...{ title: "Fast", status: "completed" },
      waits: { is: "change", why: "completed" },
    });
    expect(state().waiting).toMatchObject([{ id: "g1", fields: { title: "Fast well" } }]);
  });

  it("the same when the form closes after it was finished, or has gone", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Fast" });
    await refreshGoals("current");
    await completeGoal("g1");
    keepGoalDraft("u1", "g1", typed("Fast well"));
    expect(here("g1")!.waits).toEqual({ is: "change", why: "completed" });
    server.rows = server.rows.filter((g) => g.id !== "g2");
    await loadGoal("g2");
    keepGoalDraft("u1", "g2", typed("Fast daily"));
    expect(here("g2")).toMatchObject({ title: "Fast daily", waits: { is: "new", why: "missing" } });
    expect(state().drafts).toEqual({});
  });
});

describe("a change to a goal", () => {
  let g: GoalHere;
  beforeEach(async () => {
    server.add({ id: "g1", title: "Fast", description: "Fridays", dueDate: "2026-12-25" });
    server.add({ id: "g2", title: "Pray" });
    await refreshGoals("current");
    g = here("g1")!;
    server.log = [];
    server.bodies = [];
  });
  const sent = () => server.sent("PATCH", "/me/goals/g1");

  it("sends only what was changed here, and the time of the version it was changed on", async () => {
    expect(await changing(g, { title: "Fast well", dueDate: null })).toMatchObject({ ok: true });
    expect(sent()).toEqual([{ title: "Fast well", dueDate: null, baseUpdatedAt: g.updatedAt }]);
    expect(here("g1")).toMatchObject({ title: "Fast well", description: "Fridays", dueDate: null });
    // Changed last: first in the list, as on the server.
    expect(state().current.map((x) => x.id)).toEqual(["g1", "g2"]);
  });

  it("with nothing changed, nothing is asked", async () => {
    expect(await changing(g, {})).toMatchObject({ ok: true, value: { id: "g1" } });
    expect(await changing(g, { title: " Fast " })).toMatchObject({ ok: true });
    expect(server.log).toEqual([]);
  });

  it("after a lost answer it waits, in its list as it was written, and is saved once", async () => {
    server.lose = 1;
    expect(await changing(g, { title: "Fast well" })).toMatchObject({
      ok: true,
      value: { title: "Fast well", waits: { is: "change", why: null } },
    });
    expect(goalsHere(state()).current.map((x) => x.title)).toEqual(["Fast well", "Pray"]);
    const { updatedAt } = server.goal("g1")!;
    expect(await sendGoalAgain("g1")).toMatchObject({ ok: true });
    expect(here("g1")).toEqual(here("g1")!);
    expect(here("g1")).not.toHaveProperty("waits");
    // It was there already: the second try changed nothing.
    expect(server.goal("g1")!.updatedAt).toBe(updatedAt);
  });

  describe("while the website changed it too", () => {
    it("the rest of it: both stand, without a question", async () => {
      server.reword("g1", { description: "Wednesdays and Fridays" });
      expect(await changing(g, { title: "Fast well" })).toMatchObject({ ok: true });
      expect(server.goal("g1")).toMatchObject({
        title: "Fast well",
        description: "Wednesdays and Fridays",
      });
      expect(here("g1")).toMatchObject({
        title: "Fast well",
        description: "Wednesdays and Fridays",
      });
      expect(state().waiting).toEqual([]);
    });

    it("only a step was checked: it is saved without a question", async () => {
      server.goal("g1")!.checklist.push({ id: "s1", label: "Fish", isCompleted: true });
      server.goal("g1")!.updatedAt = "2026-12-11T00:00:00.000Z";
      expect(await changing(g, { title: "Fast well" })).toMatchObject({ ok: true });
      expect(here("g1")).toMatchObject({ title: "Fast well", checklist: [{ id: "s1" }] });
    });

    it.each([
      ["a server that looks at the version", true],
      ["a server that does not know it yet, once the phone has heard of the newer words", false],
    ])("the same words, %s: neither is lost, and the member is asked", async (_name, versions) => {
      server.versions = versions;
      server.reword("g1", { title: "Fast on Fridays" });
      if (!versions) await refreshGoals("current");
      expect(await changing(g, { title: "Fast well" })).toEqual({
        ok: false,
        failure: "changed",
        id: "g1",
      });
      expect(server.goal("g1")!.title).toBe("Fast on Fridays");
      // The newer words are read; the member's own wait.
      expect(here("g1")).toMatchObject({
        title: "Fast on Fridays",
        waits: { is: "change", why: "changed" },
      });
      expect(state().waiting).toMatchObject([{ id: "g1", fields: { title: "Fast well" } }]);
      // It is asked once: nothing is sent again by itself.
      server.log = [];
      syncNow();
      await act(async () => undefined);
      expect(server.asked("PATCH")).toEqual([]);
    });

    it("mine: it goes over the newer words, and what was not changed here stays as it is there", async () => {
      server.reword("g1", { title: "Fast on Fridays", description: "Wednesdays" });
      await changing(g, { title: "Fast well" });
      expect(await keepMine("g1")).toMatchObject({ ok: true, value: { title: "Fast well" } });
      expect(server.goal("g1")).toMatchObject({ title: "Fast well", description: "Wednesdays" });
      expect(state().waiting).toEqual([]);
    });

    it("mine, with what is in the form by now", async () => {
      server.reword("g1", { title: "Fast on Fridays" });
      await changing(g, { title: "Fast well" });
      const more = changed(g, { title: "Fast well, and pray", dueDate: null });
      expect(await saveMine(more)).toMatchObject({ ok: true });
      expect(server.goal("g1")).toMatchObject({ title: "Fast well, and pray", dueDate: null });
    });

    it("the newer one: mine is let go, and nothing is sent", async () => {
      server.reword("g1", { title: "Fast on Fridays" });
      await changing(g, { title: "Fast well" });
      server.log = [];
      discardMine("g1");
      expect(here("g1")).toMatchObject({ title: "Fast on Fridays" });
      expect(here("g1")).not.toHaveProperty("waits");
      expect(server.log).toEqual([]);
    });

    it("mine, and it was changed there again meanwhile: the member is asked again", async () => {
      server.reword("g1", { title: "Fast on Fridays" });
      await changing(g, { title: "Fast well" });
      server.reword("g1", { title: "Fast in Lent" });
      expect(await keepMine("g1")).toMatchObject({ ok: false, failure: "changed" });
      expect(here("g1")!.title).toBe("Fast in Lent");
      expect(await keepMine("g1")).toMatchObject({ ok: true, value: { title: "Fast well" } });
    });
  });

  it("to a goal that was finished elsewhere: it is shown as it is, and the words wait", async () => {
    server.finish("g1");
    expect(await changing(g, { title: "Fast well" })).toEqual({
      ok: false,
      failure: "completed",
      id: "g1",
    });
    expect(state().completed.map((x) => x.id)).toEqual(["g1"]);
    expect(here("g1")).toMatchObject({
      ...{ title: "Fast", status: "completed" },
      waits: { is: "change", why: "completed" },
    });
    expect(state().waiting).toMatchObject([{ id: "g1", fields: { title: "Fast well" } }]);
  });

  it("to a goal that was deleted elsewhere: the words wait, and can make it anew", async () => {
    const id = "caaaaaaaaaaaaaaaaaaaaaaaa";
    server.add({
      id,
      title: "Give",
      checklist: [{ id: `${id}s`, label: "Coats", isCompleted: true }],
    });
    await refreshGoals("current");
    const goal = here(id)!;
    server.rows = [];
    expect(await changing(goal, { title: "Give daily" })).toEqual({
      ok: false,
      failure: "missing",
      id,
    });
    expect(here(id)).toMatchObject({ title: "Give daily", waits: { is: "new", why: "missing" } });
    expect(await sendGoalAgain(id)).toMatchObject({ ok: true, value: { title: "Give daily" } });
    await act(async () => void (await sendGoalTicks()));
    expect(server.rows).toMatchObject([
      { title: "Give daily", checklist: [{ label: "Coats", isCompleted: true }] },
    ]);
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

  it("Archive takes along what waits of it; what the member has to settle first stays", async () => {
    server.down = OFFLINE;
    await changing(g, { title: "Fast well" });
    server.down = null;
    expect(await setArchived("g1", true)).toMatchObject({ ok: true });
    expect(server.goal("g1")).toMatchObject({ title: "Fast well", status: "archived" });
    server.reword("g1", { title: "Fast on Fridays" });
    await changing(here("g1")!, { title: "Fast daily" });
    expect(await setArchived("g1", false)).toMatchObject({ ok: true });
    expect(here("g1")).toMatchObject({
      ...{ title: "Fast on Fridays", status: "active" },
      waits: { is: "change", why: "changed" },
    });
  });

  it("Delete takes it off the phone with what waited for it; a lost answer can be asked again", async () => {
    useJournals.setState({
      owner: "u1",
      entries: [server.write({ id: "j1", title: "Day one", goalId: "g1" })],
    });
    server.down = OFFLINE;
    await changing(g, { title: "Fast well" });
    writeStep("g1", "Fish");
    await addStep("g1");
    writeStep("g1", "Bread");
    server.down = null;
    server.lose = 1;
    expect(await deleteGoal("g1")).toEqual({ ok: false, failure: "offline" });
    expect(here("g1")).not.toBeNull();
    expect(await deleteGoal("g1")).toMatchObject({ ok: true });
    expect(here("g1")).toBeNull();
    expect(state()).toMatchObject({ steps: {}, waiting: [], waitingSteps: [] });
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

  it("first sends what was written of it offline: its words, a new step, and the step's tick", async () => {
    server.down = OFFLINE;
    await changing(here("g1")!, { title: "Fast well" });
    writeStep("g1", "Bread");
    await addStep("g1");
    const added = here("g1")!.checklist[1]!;
    tickStep("g1", added.id, true);
    server.down = null;
    server.log = [];
    expect(await completeGoal("g1")).toMatchObject({ ok: true });
    expect(server.log).toEqual([
      "PATCH /me/goals/g1",
      "POST /me/goals/g1/checklist",
      `PATCH /me/goals/g1/checklist/${added.id}`,
      "POST /me/goals/g1/complete",
    ]);
    expect(server.milestones.map((m) => m.title)).toEqual(["Fast well"]);
    expect(here("g1")).toMatchObject({
      ...{ title: "Fast well", status: "completed" },
      checklist: [{ label: "Fish" }, { label: "Bread", isCompleted: true }],
    });
  });

  it("a new goal that waits goes first, and is finished under its id there", async () => {
    server.down = OFFLINE;
    await making(title("Pray"));
    const { id } = goalsHere(state()).current.find((g) => g.title === "Pray")!;
    expect(await completeGoal(id)).toEqual({ ok: false, failure: "offline" });
    expect(here(id)).toMatchObject({ status: "active", waits: NEW });
    server.down = null;
    expect(await completeGoal(id)).toMatchObject({ ok: true });
    expect(server.goal(id)).toMatchObject({ title: "Pray", status: "completed" });
    expect(server.milestones).toHaveLength(1);
  });

  it("what the member has to settle first stops it, with its reason", async () => {
    const opened = here("g1")!;
    server.reword("g1", { title: "Fast on Fridays" });
    await changing(opened, { title: "Fast well" });
    expect(await completeGoal("g1")).toEqual({ ok: false, failure: "changed" });
    expect(server.goal("g1")!.status).toBe("active");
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
    expect(server.bodies[0]!.body).toEqual({ id: expect.stringMatching(APP_ID), label: "Bread" });
    expect(here("g1")!.checklist[2]).not.toHaveProperty("waits");
    expect(state()).toMatchObject({ steps: {}, waitingSteps: [] });
  });

  it("offline it stands in the goal at once, and any number of them go, each once, in order", async () => {
    server.down = OFFLINE;
    for (const label of ["Bread", "Salt", "Oil"]) {
      writeStep("g1", label);
      expect(await addStep("g1")).toMatchObject({
        ok: true,
        value: { id: "g1", waits: { is: "change", why: null } },
      });
    }
    expect(labels()).toEqual(["Fish", "Water", "Bread", "Salt", "Oil"]);
    expect(here("g1")!.checklist.map((s) => s.waits)).toEqual([
      undefined,
      undefined,
      NEW,
      NEW,
      NEW,
    ]);
    server.down = null;
    server.log = [];
    expect(await sendGoalAgain("g1")).toMatchObject({ ok: true });
    expect(server.asked("POST", "/checklist")).toHaveLength(3);
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual(labels());
    expect(state().waitingSteps).toEqual([]);
  });

  it("after a lost answer it is not added twice", async () => {
    writeStep("g1", "Bread");
    server.lose = 1;
    expect(await addStep("g1")).toMatchObject({ ok: true });
    expect(here("g1")!.checklist[2]).toMatchObject({ label: "Bread", waits: NEW });
    expect(await sendGoalAgain("g1")).toMatchObject({ ok: true });
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual(["Fish", "Water", "Bread"]);
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
  });

  it("the page read again finds a step whose answer was lost, with the tick it got here", async () => {
    writeStep("g1", "Bread ");
    server.lose = 1;
    await addStep("g1");
    tickStep("g1", here("g1")!.checklist[2]!.id, true);
    expect(here("g1")!.checklist[2]).toMatchObject({ isCompleted: true, waits: NEW });
    await loadGoal("g1");
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
    expect(state().waitingSteps).toEqual([]);
    await sendGoalTicks();
    expect(server.goal("g1")!.checklist[2]).toMatchObject({ label: "Bread", isCompleted: true });
  });

  it("what is typed while it is on its way is the next step", async () => {
    const { gate, go } = heldBack();
    writeStep("g1", "Bread");
    server.gate = gate;
    const adding = addStep("g1");
    await act(async () => undefined);
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
    writeStep("g1", "Salt");
    go();
    await adding;
    expect(labels()).toEqual(["Fish", "Water", "Bread"]);
    expect(state().steps).toEqual({ g1: "Salt" });
  });

  it("a step that the account refuses stays in the goal, with the reason", async () => {
    writeStep("g1", "Bread");
    server.down = new ApiError("invalid_request", 400);
    expect(await addStep("g1")).toEqual({ ok: false, failure: "invalid", id: "g1" });
    expect(here("g1")!.checklist[2]).toMatchObject({
      label: "Bread",
      waits: { is: "new", why: "invalid" },
    });
  });

  it("of a goal that was finished elsewhere: the goal is shown as it is, and the step waits", async () => {
    server.finish("g1");
    writeStep("g1", "Bread");
    expect(await addStep("g1")).toEqual({ ok: false, failure: "completed", id: "g1" });
    expect(here("g1")).toMatchObject({
      status: "completed",
      waits: { is: "change", why: "completed" },
    });
    expect(labels()).toEqual(["Fish", "Water"]);
    expect(state().waitingSteps).toMatchObject([{ label: "Bread", why: "completed" }]);
    discardMine("g1");
    expect(here("g1")).not.toHaveProperty("waits");
  });

  it("a step removed takes its waiting tick with it, and can be asked for twice", async () => {
    tickStep("g1", "s1", true);
    server.lose = 1;
    expect(await removeStep("g1", "s1")).toEqual({ ok: false, failure: "offline" });
    expect(await removeStep("g1", "s1")).toMatchObject({ ok: true });
    expect(labels()).toEqual(["Water"]);
    expect(state().ticks).toEqual([]);
  });

  it("a step that only this phone has is removed at once; the account is told if it may have it", async () => {
    server.down = OFFLINE;
    writeStep("g1", "Salt");
    await addStep("g1");
    server.down = null;
    server.lose = 1;
    writeStep("g1", "Bread");
    await addStep("g1");
    const [, , salt, bread] = here("g1")!.checklist;
    server.down = OFFLINE;
    expect(await removeStep("g1", salt!.id)).toMatchObject({ ok: true });
    expect(await removeStep("g1", bread!.id)).toMatchObject({ ok: true });
    expect(labels()).toEqual(["Fish", "Water"]);
    server.down = null;
    server.log = [];
    await act(async () => void (await sendWaitingGoals()));
    // Both requests went out without an answer, so it cannot be known which of them arrived.
    expect(server.log).toEqual([
      `DELETE /me/goals/g1/checklist/${salt!.id}`,
      `DELETE /me/goals/g1/checklist/${bread!.id}`,
    ]);
    expect(server.goal("g1")!.checklist.map((s) => s.label)).toEqual(["Fish", "Water"]);
    expect(state().gone).toEqual([]);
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
    server.down = OFFLINE;
    await making(title("Give"));
    keepGoalDraft("u1", NEW_GOAL, { fields: title("Pray"), opened: NO_FIELDS });
    useGoals.setState({ ticksHeld: true, refused: { g1: "missing" }, unavailable: true });
    const { state: kept, version } = await read();
    expect(version).toBe(1);
    expect(Object.keys(kept).sort()).toEqual([
      "completed",
      "current",
      "drafts",
      "fetched",
      "gone",
      "owner",
      "steps",
      "ticks",
      "waiting",
      "waitingSteps",
    ]);
    expect(kept).toMatchObject({
      owner: "u1",
      current: [{ id: "g1" }],
      drafts: { [NEW_GOAL]: { fields: { title: "Pray" } } },
      steps: { g1: "Bread" },
      waiting: [{ fields: { title: "Give" }, base: null }],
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
          drafts: {
            new: { fields: title("Pray"), opened: NO_FIELDS, more: 1 },
            g1: null,
            g2: { fields: { title: "x", description: "", dueDate: 5 }, opened: NO_FIELDS },
            g3: { fields: title("x") },
          },
          steps: { g1: "Bread", g2: "", g3: 4 },
          ticks: [{ goalId: "g1", stepId: "s1", isCompleted: true }, { goalId: "g1" }, null],
        },
      }),
    );
    await useGoals.persist.rehydrate();
    expect(state().current.map((g) => g.id)).toEqual(["g1"]);
    expect(state().completed.map((g) => g.id)).toEqual(["g4"]);
    expect(state().fetched).toEqual({ current: true, completed: false });
    expect(state().drafts).toEqual({ new: { fields: title("Pray"), opened: NO_FIELDS } });
    expect(state().steps).toEqual({ g1: "Bread" });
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
    keepGoalDraft("u1", NEW_GOAL, { fields: title("Pray"), opened: NO_FIELDS });
  };
  const empty = {
    owner: null,
    current: [],
    completed: [],
    fetched: { current: false, completed: false },
    drafts: {},
    steps: {},
    waiting: [],
    waitingSteps: [],
    gone: [],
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
    owner: "u1",
    ticks: [{ goalId: "g1", stepId: "s1", isCompleted: true }],
    steps: { g1: "Bread" },
    drafts: { [NEW_GOAL]: { fields: title("Pray"), opened: NO_FIELDS } },
    ...{ waiting: [], waitingSteps: [], gone: [] },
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
    const saving = making(title("Fast"));
    const listing = refreshGoals("current");
    const finishing = completeGoal("g1");
    await act(async () => undefined);
    await act(async () => signOut());
    go();
    for (const result of await Promise.all([saving, listing, finishing])) {
      expect(result).toEqual({ ok: false, failure: "signed_out" });
    }
    expect(state()).toMatchObject(empty);
    expect(server.asked("POST", "/complete")).toEqual([]);
    expect(milestonesChanged).not.toHaveBeenCalled();
  });

  it("with nobody signed in, nothing is asked and nothing is kept", async () => {
    useAccount.setState({ user: null });
    expect(await making(title("Fast"))).toEqual({ ok: false, failure: "signed_out" });
    tickStep("g1", "s1", true);
    writeStep("g1", "Bread");
    expect(await addStep("g1")).toEqual({ ok: false, failure: "signed_out" });
    expect(server.log).toEqual([]);
    expect(state()).toMatchObject(empty);
  });
});

it("a goal that the member deleted takes all that was written for it along", () => {
  useGoals.setState({
    owner: "u1",
    drafts: { g1: { fields: title("x"), opened: NO_FIELDS } },
    steps: { g1: "Bread" },
    waitingSteps: [
      {
        ...{ id: "s2", goalId: "g1", goalTitle: "Fast", label: "Salt" },
        isCompleted: false,
        at: "",
        sent: false,
        why: null,
      },
    ],
    ticks: [{ goalId: "g1", stepId: "s1", isCompleted: true }],
    refused: { g1: "missing" },
  });
  goalDeleted("g1");
  expect(state()).toMatchObject({
    drafts: {},
    steps: {},
    waitingSteps: [],
    ticks: [],
    refused: {},
  });
});
