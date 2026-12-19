/**
 * What a member writes of their goals without internet (src/goals/unsent.ts, send.ts): any number
 * of goals, changes and steps stand on this phone and go to the account by themselves, once, in
 * the order they were written; what was finished or deleted there meanwhile loses no word; and
 * what exists only here can be taken along when the member leaves, and given back.
 */
import { act } from "@testing-library/react-native";

import { ApiError } from "@/api/errors";
import {
  addStep,
  deleteGoal,
  discardMine,
  keepAsJournal,
  keepGoalDraft,
  loadGoal,
  refreshGoals,
  saveGoal,
  sendGoalAgain,
  tickStep,
  writeStep,
} from "@/goals/actions";
import {
  fieldsOf,
  NO_FIELDS,
  type Goal,
  type GoalFields,
  type GoalStep,
  type GoalWords,
} from "@/goals/model";
import {
  listsWith,
  newStep,
  settled,
  unsentGoalsFrom,
  withoutGoal,
  type WaitingGoal,
  type WaitingStep,
} from "@/goals/unsent";
import { saveJournal } from "@/journal/actions";
import { milestonesChanged } from "@/milestones/changed";
import { useAccount } from "@/store/account";
import {
  findGoal,
  forgetGoals,
  giveBackGoals,
  goalsHere,
  NEW_GOAL,
  sendWaitingGoals,
  takeUnsentGoals,
  useGoals,
} from "@/store/goals";
import {
  forgetJournals,
  journalsHere,
  newDraftKey,
  sendWaitingJournals,
  useJournals,
} from "@/store/journals";
import { sendGoalTicks } from "@/sync/account";

import { GoalsServer, OFFLINE } from "./support/goals-server";

const mockSend = jest.fn();
jest.mock("@/api/index", () => ({
  getApiClient: () => ({ send: (...a: unknown[]) => mockSend(...a) }),
  getAccountApi: () => ({ logout: async () => undefined }),
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));
jest.mock("@/milestones/changed", () => ({ milestonesChanged: jest.fn() }));

const AT = "2026-12-01T08:00:00.000Z";
const words = (title: string, more: Partial<GoalWords> = {}): GoalWords => ({
  ...{ title, description: null, dueDate: null },
  ...more,
});
const title = (text: string, more: Partial<GoalFields> = {}): GoalFields => ({
  ...NO_FIELDS,
  title: text,
  ...more,
});
const g = (more: Partial<Goal> = {}): Goal => ({
  ...{ id: "g1", title: "Fast", description: null, status: "active", dueDate: null },
  ...{ completedAt: null, checklist: [], createdAt: AT, updatedAt: AT },
  ...more,
});
const there = (id: string, label: string, isCompleted = false): GoalStep => ({
  ...{ id, label, isCompleted },
});
const goalWaits = (more: Partial<WaitingGoal> = {}): WaitingGoal => ({
  ...{ id: "g1", fields: words("Fast"), base: null, at: AT, sent: [], why: null },
  ...{ completed: false, finishing: false },
  ...more,
});
const stepWaits = (label: string, more: Partial<WaitingStep> = {}): WaitingStep => ({
  ...{ ...newStep({ id: "g1", title: "Fast" }, label, label), at: AT },
  ...more,
});
const nothing = { drafts: {}, steps: {}, ticks: [], edits: 0, waiting: [], waitingSteps: [] };
const NEW = { is: "new", why: null };

describe("what is settled when the account answers", () => {
  it("a new goal that is there as it was written waits no more; one written on since does", () => {
    const s = { ...nothing, waiting: [goalWaits(), goalWaits({ id: "g2" })] };
    expect(settled(s, g()).waiting).toEqual([goalWaits({ id: "g2" })]);
    const more = { ...nothing, waiting: [goalWaits({ fields: words("Fast well") })] };
    expect(settled(more, g()).waiting).toEqual(more.waiting);
  });

  it("one that is to be finished waits until it is", () => {
    const s = { ...nothing, waiting: [goalWaits({ completed: true })] };
    expect(settled(s, g()).waiting).toEqual(s.waiting);
    expect(settled(s, g({ status: "completed" })).waiting).toEqual([]);
  });

  it("a step that is there waits no more, and a tick it got here is sent", () => {
    const s = {
      ...nothing,
      waitingSteps: [
        stepWaits("Fish"),
        stepWaits("Bread", { isCompleted: true }),
        stepWaits("Salt"),
      ],
    };
    const goal = g({ checklist: [there("Fish", "Fish"), there("Bread", "Bread")] });
    expect(settled(s, goal)).toMatchObject({
      waitingSteps: [{ label: "Salt" }],
      ticks: [{ goalId: "g1", stepId: "Bread", isCompleted: true }],
      edits: 1,
    });
  });

  it("a finished goal takes nothing more: what was written for it waits for the member", () => {
    const goal = g({ status: "completed", checklist: [there("s1", "Fish")] });
    const typed = { fields: title("Fast well "), opened: title("Fast") };
    const s = {
      ...nothing,
      drafts: { g1: typed, g2: typed },
      steps: { g1: " Bread ", g2: "Salt" },
      waitingSteps: [stepWaits("Oil"), stepWaits("Oil", { id: "x", goalId: "g2" })],
      ticks: [
        { goalId: "g1", stepId: "s1", isCompleted: true },
        { goalId: "g2", stepId: "s2", isCompleted: true },
      ],
    };
    const left = settled(s, goal);
    expect(left).toMatchObject({
      drafts: { g2: typed },
      steps: { g2: "Salt" },
      ticks: [{ goalId: "g2" }],
      waiting: [{ id: "g1", fields: words("Fast well"), why: "completed" }],
      waitingSteps: [
        { label: "Oil", why: "completed" },
        { label: "Oil", why: null },
        { label: "Bread", why: "completed" },
      ],
    });
    // Asked for again, nothing is added twice.
    expect(settled({ ...left }, goal)).toEqual(left);
  });

  it("words that say what the finished goal says are not worth a question", () => {
    const goal = g({ status: "completed" });
    const draft = { g1: { fields: title("Fast "), opened: title("Pray") } };
    expect(settled({ ...nothing, drafts: draft }, goal)).toMatchObject({ drafts: {}, waiting: [] });
    const change = goalWaits({ fields: words("Fast"), base: g({ title: "Pray" }) });
    expect(settled({ ...nothing, waiting: [change] }, goal).waiting).toEqual([]);
    // A title that was only emptied is none.
    const emptied = { g1: { fields: title(" "), opened: title("Fast") } };
    expect(settled({ ...nothing, drafts: emptied }, goal).waiting).toEqual([]);
  });
});

describe("a goal that has gone from the account", () => {
  const goal = g({
    description: "Fridays",
    checklist: [there("s1", "Fish"), there("s2", "Water", true)],
  });
  const s = { ...nothing, gone: [], current: [goal, g({ id: "g2" })], completed: [] as Goal[] };

  it("goes whole, with its ticks, when nothing was written for it here", () => {
    const ticks = [
      { goalId: "g1", stepId: "s1", isCompleted: true },
      { goalId: "g2", stepId: "s9", isCompleted: true },
    ];
    expect(withoutGoal({ ...s, ticks }, "g1")).toMatchObject({
      current: [{ id: "g2" }],
      ticks: [{ goalId: "g2" }],
      waiting: [],
      waitingSteps: [],
    });
  });

  it.each([
    ["a change that waits", { waiting: [goalWaits({ fields: words("Fast well"), base: goal })] }],
    [
      "words that were not saved",
      { drafts: { g1: { fields: title("Fast well"), opened: title("Fast") } } },
    ],
  ])("%s: all of it stands here as a goal that can be made anew", (_name, written) => {
    const ticks = [{ goalId: "g1", stepId: "s1", isCompleted: true }];
    const left = withoutGoal({ ...s, ...written, ticks }, "g1")!;
    expect(left).toMatchObject({ current: [{ id: "g2" }], drafts: {}, ticks: [] });
    expect(left.waiting).toMatchObject([
      { id: "g1", fields: { title: "Fast well" }, base: null, sent: [], why: "missing" },
    ]);
    // Its steps go with it, each as it was checked here.
    expect(left.waitingSteps.map((w) => [w.id, w.label, w.isCompleted, w.why])).toEqual([
      ["s1", "Fish", true, null],
      ["s2", "Water", true, null],
    ]);
  });

  it("a step that was added, or only typed, is enough to keep it", () => {
    const left = withoutGoal(
      {
        ...s,
        waitingSteps: [stepWaits("Bread", { sent: true, why: "server" })],
        steps: { g1: " Salt " },
      },
      "g1",
    )!;
    expect(left.waiting).toMatchObject([{ fields: words("Fast", { description: "Fridays" }) }]);
    expect(left.waitingSteps.map((w) => [w.label, w.sent, w.why])).toEqual([
      ["Fish", false, null],
      ["Water", false, null],
      ["Bread", false, null],
      ["Salt", false, null],
    ]);
    expect(left.steps).toEqual({});
  });

  it("one that this phone no longer has takes its title from what was written for it", () => {
    const bare = { ...s, current: [] };
    const draft = { g1: { fields: title(""), opened: title("Fast") } };
    expect(withoutGoal({ ...bare, drafts: draft }, "g1")!.waiting[0]!.fields.title).toBe("Fast");
    const added = [stepWaits("Bread")];
    expect(withoutGoal({ ...bare, waitingSteps: added }, "g1")!.waiting[0]!.fields.title).toBe(
      "Fast",
    );
    expect(withoutGoal({ ...bare, steps: { g1: "Salt" } }, "g1")!.waiting[0]!.fields.title).toBe(
      "Salt",
    );
  });

  it("one that the account never had cannot have gone from there", () => {
    expect(withoutGoal({ ...s, waiting: [goalWaits()] }, "g1")).toBeNull();
  });

  it("keeps what its words were written over, and the account's newest time here (polish lane data)", () => {
    const listed = { ...goal, updatedAt: "2026-12-01T08:05:00.000Z" };
    const own = goalWaits({ fields: words("Fast well"), base: goal });
    const left = withoutGoal({ ...s, current: [listed], waiting: [own] }, "g1")!;
    expect(left.waiting).toMatchObject([{ was: goal, seen: "2026-12-01T08:05:00.000Z" }]);
    const draft = { g1: { fields: title("Fast well"), opened: title("Fast") } };
    const typed = withoutGoal({ ...s, drafts: draft }, "g1")!;
    expect(typed.waiting).toMatchObject([{ was: { id: "g1", title: "Fast" }, seen: AT }]);
  });
});

describe("the goals as the pages show them", () => {
  const current = [g(), g({ id: "g2", title: "Pray" })];
  const completed = [g({ id: "g3", title: "Retreat", status: "completed" })];
  const lists = (waiting: WaitingGoal[], steps: WaitingStep[] = [], gone: string[] = []) =>
    listsWith(
      current,
      completed,
      waiting,
      steps,
      gone.map((id) => ({ id, goalId: null, completed: false })),
    );

  it("are the account's own lists while nothing waits", () => {
    const here = lists([]);
    expect(here.current).toBe(current);
    expect(here.completed).toBe(completed);
  });

  it("what was written here stands first, the latest before the others, in its own list", () => {
    const here = lists([
      goalWaits({ id: "n1", fields: words("Give"), at: "2026-12-02T08:00:00.000Z" }),
      goalWaits({
        id: "n2",
        fields: words("Vow"),
        at: "2026-12-04T08:00:00.000Z",
        completed: true,
      }),
      goalWaits({
        ...{ id: "g2", fields: words("Pray daily"), base: current[1]! },
        at: "2026-12-03T08:00:00.000Z",
      }),
    ]);
    expect(here.current.map((x) => [x.title, x.waits])).toEqual([
      ["Pray daily", { is: "change", why: null }],
      ["Give", NEW],
      ["Fast", undefined],
    ]);
    expect(here.completed.map((x) => [x.title, x.status])).toEqual([
      ["Vow", "completed"],
      ["Retreat", "completed"],
    ]);
  });

  it("one that was changed or finished elsewhere too says what the account says, in its place", () => {
    const at = "2026-12-03T08:00:00.000Z";
    const mine = goalWaits({ id: "g2", fields: words("Pray daily"), base: current[1]!, at });
    const changed = lists([{ ...mine, why: "changed" }]).current;
    expect(changed.map((x) => x.title)).toEqual(["Fast", "Pray"]);
    expect(changed[1]!.waits).toEqual({ is: "change", why: "changed" });
    const finished = goalWaits({
      id: "g3",
      fields: words("My retreat"),
      base: g(),
      why: "completed",
    });
    expect(lists([finished]).completed).toMatchObject([
      { title: "Retreat", waits: { is: "change", why: "completed" } },
    ]);
  });

  it("new steps stand after the others, and what was removed here is left out", () => {
    const goals = [g({ checklist: [there("s1", "Fish"), there("s2", "Water")] }), g({ id: "g2" })];
    const steps = [
      stepWaits("Salt", { at: "2026-12-03T08:00:00.000Z" }),
      stepWaits("Bread", { at: "2026-12-02T08:00:00.000Z", isCompleted: true, why: "server" }),
    ];
    const gone = [
      { id: "s1", goalId: "g1", completed: false },
      { id: "g2", goalId: null, completed: false },
    ];
    const here = listsWith(goals, [], [], steps, gone).current;
    expect(here).toHaveLength(1);
    expect(here[0]!.checklist).toEqual([
      there("s2", "Water"),
      { ...there("Bread", "Bread", true), waits: { is: "new", why: "server" } },
      { ...there("Salt", "Salt"), waits: NEW },
    ]);
  });

  it("a finished one keeps the steps it was finished with, and says that more was written", () => {
    const here = lists([], [stepWaits("Bread", { goalId: "g3", why: "completed" })]).completed[0]!;
    expect(here).toMatchObject({ checklist: [], waits: { is: "change", why: "completed" } });
  });
});

describe("what the phone kept", () => {
  it("is read as far as it is whole", () => {
    const whole = {
      drafts: { new: { fields: title("Fast"), opened: NO_FIELDS } },
      steps: { g1: "Bread" },
      waiting: [
        goalWaits({ base: g(), sent: [{ title: "Fast" }], why: "server", finishing: true }),
      ],
      waitingSteps: [stepWaits("Salt", { sent: true, isCompleted: true, why: "invalid" })],
      gone: [{ id: "s1", goalId: "g1", completed: false }],
      ticks: [{ goalId: "g1", stepId: "s2", isCompleted: true }],
    };
    expect(unsentGoalsFrom(JSON.parse(JSON.stringify(whole)) as never)).toEqual(whole);
    const broken = { drafts: 1, steps: [], waiting: {}, waitingSteps: "x", gone: 1, ticks: null };
    const none = { drafts: {}, steps: {}, waiting: [], waitingSteps: [], gone: [], ticks: [] };
    expect(unsentGoalsFrom(broken)).toEqual(none);
    expect(unsentGoalsFrom({})).toEqual(none);
    expect(
      unsentGoalsFrom({
        waiting: [
          { id: "g1", fields: { title: "x" } },
          { ...goalWaits(), base: { id: "g1" } },
        ],
        waitingSteps: [
          { id: "s1", label: "x" },
          { ...stepWaits("Salt"), goalTitle: 4, at: 4 },
        ],
        gone: [{ goalId: "g1" }, { id: "s1", goalId: 4 }],
      }),
    ).toEqual({
      ...none,
      waitingSteps: [stepWaits("Salt", { goalTitle: "", at: "" })],
      gone: [{ id: "s1", goalId: null, completed: false }],
    });
  });
});

describe("sending what waits", () => {
  let server: GoalsServer;
  const state = () => useGoals.getState();
  const here = (id: string) => findGoal(state(), id)!;
  const making = (fields: GoalFields, completed = false) =>
    saveGoal({ fields, opened: NO_FIELDS, goal: null, id: null, completed });
  const changing = (id: string, changes: Partial<GoalFields>) => {
    const goal = here(id);
    const opened = fieldsOf(goal);
    return saveGoal({ fields: { ...opened, ...changes }, opened, goal, id, completed: false });
  };
  const writing = (goalId: string, text: string) =>
    saveJournal({
      ...{ entry: null, id: null, goalId, key: newDraftKey(goalId) },
      fields: { title: text, body: "", date: "2026-12-12" },
      opened: { title: "", body: "", date: "2026-12-12" },
    });
  const stepping = async (goalId: string, ...labels: string[]) => {
    for (const label of labels) {
      writeStep(goalId, label);
      await addStep(goalId);
    }
  };
  const idOf = (text: string) =>
    [...goalsHere(state()).current, ...goalsHere(state()).completed].find((x) => x.title === text)!
      .id;
  /** What was asked about the goals and their entries, without the reading. */
  const writes = () =>
    server.log.filter((l) => !l.startsWith("GET")).map((l) => l.replace(/\/c[0-9a-f]{32}/g, "/…"));
  /** The phone is without internet from here on; what is asked then is not looked at. */
  const offline = () => void (server.down = OFFLINE);
  const online = () => {
    server.down = null;
    server.log = [];
    server.bodies = [];
  };

  beforeEach(() => {
    server = new GoalsServer();
    mockSend.mockReset().mockImplementation(server.send);
    jest.mocked(milestonesChanged).mockClear();
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: { id: "u1" } as never, agreementRequired: false, previous: null });
  });
  afterEach(() => {
    forgetGoals();
    forgetJournals();
  });

  it("any number of goals with steps and entries arrive once, whole, in their order", async () => {
    offline();
    for (let i = 1; i <= 12; i++) {
      await making(title(`Goal ${i}`));
      const id = idOf(`Goal ${i}`);
      await stepping(id, "One", "Two");
      tickStep(id, here(id).checklist[1]!.id, true);
      await writing(id, `Day ${i}`);
    }
    expect(goalsHere(state()).current).toHaveLength(12);
    expect(journalsHere(useJournals.getState()).every((e) => e.waits)).toBe(true);
    expect(await sendWaitingGoals()).toBe("offline");
    // An entry does not go before its goal: the account would not know whose it is.
    expect(await sendWaitingJournals()).toBe("later");
    expect(server.rows).toEqual([]);
    online();
    expect(await sendWaitingGoals()).toBe("done");
    expect(await sendWaitingJournals()).toBe("done");
    await sendGoalTicks();
    expect(server.rows.map((x) => x.title)).toEqual(
      Array.from({ length: 12 }, (_, i) => `Goal ${i + 1}`),
    );
    for (const row of server.rows) {
      expect(row.checklist.map((x) => [x.label, x.isCompleted])).toEqual([
        ["One", false],
        ["Two", true],
      ]);
    }
    expect(server.entries.map((e) => [e.title, server.goal(e.goalId!)!.title])).toEqual(
      Array.from({ length: 12 }, (_, i) => [`Day ${i + 1}`, `Goal ${i + 1}`]),
    );
    expect(server.asked("POST", "/me/goals")).toHaveLength(12);
    expect(server.asked("POST", "/checklist")).toHaveLength(24);
    expect(server.asked("POST", "/me/journal")).toHaveLength(12);
    expect(goalsHere(state()).current).toEqual(state().current);
    // Nothing is left to ask for.
    server.log = [];
    expect(await sendWaitingGoals()).toBe("done");
    expect(server.log).toEqual([]);
  });

  it("the entries of a goal follow it as soon as it is there", async () => {
    offline();
    await making(title("Fast"));
    await writing(idOf("Fast"), "Day one");
    online();
    expect(await sendGoalAgain(idOf("Fast"))).toMatchObject({ ok: true });
    await act(async () => undefined);
    expect(writes()).toEqual(["POST /me/goals", "POST /me/journal"]);
    expect(server.entries).toMatchObject([{ title: "Day one", goalId: server.rows[0]!.id }]);
  });

  it.each([
    ["no internet", OFFLINE, "offline"],
    ["a login that has ended (401)", new ApiError("unauthorized", 401), "held"],
    [
      "the Terms & Conditions (403)",
      new ApiError("forbidden", 403, { reason: "agreement_required" }),
      "held",
    ],
    ["too many (429)", new ApiError("rate_limited", 429), "later"],
  ] as const)("%s: it stops after one request, and everything stays", async (_name, down, how) => {
    offline();
    await making(title("Fast"));
    await making(title("Pray"));
    await stepping(idOf("Fast"), "Fish");
    online();
    server.down = down;
    expect(await sendWaitingGoals()).toBe(how);
    expect(server.log).toHaveLength(1);
    expect(goalsHere(state()).current.map((x) => [x.title, x.checklist.length])).toEqual([
      ["Pray", 0],
      ["Fast", 1],
    ]);
  });

  it("one that has to wait for the member does not hold up the others, nor its own steps forever", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    offline();
    await changing("g1", { title: "Fast well" });
    await making(title("Pray"));
    server.reword("g1", { title: "Fast on Fridays" });
    online();
    // Everything that can go has gone: what is left is the member's to say.
    expect(await sendWaitingGoals()).toBe("done");
    expect(server.rows.map((x) => x.title)).toEqual(["Fast on Fridays", "Pray"]);
    expect(here("g1").waits).toEqual({ is: "change", why: "changed" });
    server.log = [];
    expect(await sendWaitingGoals()).toBe("done");
    expect(server.log).toEqual([]);
  });

  it("a new goal that is removed before it went is never made; its entries stay", async () => {
    offline();
    await making(title("Fast"));
    const id = idOf("Fast");
    await stepping(id, "Fish");
    await writing(id, "Day one");
    expect(await deleteGoal(id)).toMatchObject({ ok: true });
    await act(async () => undefined);
    expect(goalsHere(state()).current).toEqual([]);
    expect(state()).toMatchObject({ waiting: [], waitingSteps: [] });
    online();
    expect(await sendWaitingGoals()).toBe("done");
    expect(await sendWaitingJournals()).toBe("done");
    // The try that found no answer may have arrived: the account is told that it is gone.
    expect(writes()).toEqual(["DELETE /me/goals/…", "POST /me/journal"]);
    expect(server.entries).toMatchObject([{ title: "Day one", goalId: null }]);
  });

  it("one that was made finished by a lost try takes its milestone along as it is removed", async () => {
    server.lose = 1;
    await making(title("Retreat"), true);
    expect(server.milestones).toHaveLength(1);
    const id = idOf("Retreat");
    expect(await deleteGoal(id)).toMatchObject({ ok: true });
    await act(async () => void (await sendWaitingGoals()));
    expect(server.rows).toEqual([]);
    expect(server.milestones).toEqual([]);
    expect(milestonesChanged).toHaveBeenCalled();
  });

  it("removed here and still in the account's list, it is not shown again before that is told", async () => {
    server.lose = 1;
    await making(title("Fast"));
    const id = idOf("Fast");
    server.held = true;
    server.down = new ApiError("server_error", 500);
    await deleteGoal(id);
    await act(async () => undefined);
    server.down = null;
    await refreshGoals("current");
    expect(state().current).toHaveLength(1);
    expect(goalsHere(state()).current).toEqual([]);
  });

  it("a goal that has gone there while something waits for it is asked for by its own address", async () => {
    const id = "caaaaaaaaaaaaaaaaaaaaaaaa";
    server.add({ id, title: "Fast", checklist: [there(`${id}1`, "Fish")] });
    await refreshGoals("current");
    offline();
    await stepping(id, "Bread");
    server.rows = [];
    online();
    await refreshGoals("current");
    expect(server.log).toContain(`GET /me/goals/${id}`);
    expect(here(id)).toMatchObject({
      ...{ title: "Fast", waits: { is: "new", why: "missing" } },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(await sendGoalAgain(id)).toMatchObject({ ok: true });
    expect(server.rows).toMatchObject([
      { title: "Fast", checklist: [{ label: "Fish" }, { label: "Bread" }] },
    ]);
  });

  it("one that the list no longer has stays whole until its own address says what became of it", async () => {
    const id = "caaaaaaaaaaaaaaaaaaaaaaaa";
    server.add({ id, title: "Fast", description: "Fridays", checklist: [there("s1", "Fish")] });
    await refreshGoals("current");
    writeStep(id, "Bread");
    server.rows = [];
    mockSend.mockImplementation((method: string, url: string) => {
      if (url === `/me/goals/${id}`) throw OFFLINE;
      return server.send(method, url);
    });
    expect(await refreshGoals("current")).toMatchObject({ ok: true });
    expect(here(id)).toMatchObject({ title: "Fast", checklist: [{ label: "Fish" }] });
    mockSend.mockImplementation(server.send);
    await refreshGoals("current");
    expect(here(id)).toMatchObject({
      ...{ title: "Fast", description: "Fridays", waits: { is: "new", why: "missing" } },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
  });

  it("what was written for a goal that was finished elsewhere becomes an entry of it, or goes", async () => {
    server.add({ id: "g1", title: "Fast" });
    server.add({ id: "g2", title: "Pray" });
    await refreshGoals("current");
    offline();
    await changing("g1", { description: "It was hard" });
    await stepping("g1", "Fish");
    await changing("g2", { title: "Pray daily" });
    server.finish("g1");
    server.finish("g2");
    online();
    expect(await sendWaitingGoals()).toBe("done");
    expect(here("g1").waits).toEqual({ is: "change", why: "completed" });
    const entry = { title: "Fast", body: "It was hard\n\n- Fish", date: "2026-12-12" };
    expect(await keepAsJournal("g1", entry)).toMatchObject({ ok: true, value: entry });
    expect(server.entries).toMatchObject([{ ...entry, goalId: "g1" }]);
    discardMine("g2");
    expect([here("g1"), here("g2")]).toEqual([g1of("g1"), g1of("g2")]);
    expect(state()).toMatchObject({ waiting: [], waitingSteps: [] });
  });
  /** The goal as the account has it, with nothing of this phone on it. */
  const g1of = (id: string) => state().completed.find((x) => x.id === id)!;

  it("changed again while it is on its way, the last words arrive too", async () => {
    let go!: () => void;
    server.gate = new Promise<void>((resolve) => (go = resolve));
    const saving = making(title("Fast"));
    await act(async () => undefined);
    const id = idOf("Fast");
    const again = changing(id, { title: "Fast well" });
    tickStep(id, "none", true);
    server.gate = null;
    go();
    await Promise.all([saving, again]);
    expect(server.rows).toMatchObject([{ id, title: "Fast well" }]);
    expect(server.asked("POST")).toHaveLength(1);
    expect(here(id)).not.toHaveProperty("waits");
  });

  describe("what exists only on this phone", () => {
    const fill = async () => {
      server.add({ id: "g1", title: "Fast", checklist: [there("s1", "Fish")] });
      await refreshGoals("current");
      offline();
      await making(title("Pray"));
      await stepping("g1", "Bread");
      await changing("g1", { title: "Fast well" });
      tickStep("g1", "s1", true);
      writeStep("g1", "Salt");
      keepGoalDraft("u1", NEW_GOAL, { fields: title("Give"), opened: NO_FIELDS });
      await making(title("Vow"));
      await deleteGoal(idOf("Vow"));
      await act(async () => undefined);
    };

    it("can be taken along when the member leaves, and given back when they are here again", async () => {
      expect(takeUnsentGoals()).toBeNull();
      await fill();
      const part = JSON.parse(JSON.stringify(takeUnsentGoals())) as Record<string, unknown>;
      // Not what the account has: that comes from there.
      expect(Object.keys(part).sort()).toEqual([
        ...["drafts", "gone", "owner", "steps", "ticks", "waiting", "waitingSteps"],
      ]);
      const { drafts, steps, waiting, waitingSteps, gone, ticks } = state();
      const whole = { owner: "u1", drafts, steps, waiting, waitingSteps, gone, ticks };
      forgetGoals();
      expect(takeUnsentGoals()).toBeNull();
      giveBackGoals(part);
      expect(state()).toMatchObject(whole);
      // Twice is once.
      giveBackGoals(part);
      expect(state()).toMatchObject(whole);
      online();
      await refreshGoals("current");
      expect(await sendWaitingGoals()).toBe("done");
      await sendGoalTicks();
      expect(server.rows).toMatchObject([
        {
          title: "Fast well",
          checklist: [
            { label: "Fish", isCompleted: true },
            { label: "Bread", isCompleted: false },
          ],
        },
        { title: "Pray" },
      ]);
    });

    it("what is here already stands, and nothing is taken for another member, or that is none", async () => {
      await fill();
      const part = takeUnsentGoals() as { owner: string };
      await changing(idOf("Pray"), { title: "Pray daily" });
      writeStep("g1", "Oil");
      giveBackGoals(part);
      expect(
        goalsHere(state())
          .current.map((x) => x.title)
          .sort(),
      ).toEqual(["Fast well", "Pray daily"]);
      expect(state()).toMatchObject({ steps: { g1: "Oil" }, waitingSteps: [{}], ticks: [{}] });
      forgetGoals();
      useAccount.setState({ user: { id: "u2" } as never });
      for (const no of [part, null, 3, {}, { ...part, owner: "" }]) giveBackGoals(no);
      expect(state()).toMatchObject({ owner: null, waiting: [], drafts: {}, ticks: [] });
    });
  });

  it("an old answer never brings back what was changed here after it was asked", async () => {
    server.add({ id: "g1", title: "Fast" });
    await refreshGoals("current");
    const old = JSON.parse(JSON.stringify(await server.send("GET", "/me/goals/g1"))) as unknown;
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    mockSend.mockImplementationOnce(async () => {
      await gate;
      return old;
    });
    const reading = loadGoal("g1");
    expect(await changing("g1", { title: "Fast well" })).toMatchObject({ ok: true });
    go();
    await reading;
    expect(here("g1").title).toBe("Fast well");
  });
});
