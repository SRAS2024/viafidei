/**
 * Goals (1.4, design D5), what needs no page: a goal read from an answer or from the phone, its
 * dates and steps, what a form may send and what it keeps, the ids the app makes, the requests
 * (src/api/goals.ts) and what each refusal means, one change at a time (inTurn), the words for a
 * goal's day, its steps and what went wrong, in every language, and where the screen reader goes
 * when a goal's page closes.
 */
import { goalFailure, GoalsApi, type GoalFailure } from "@/api/goals";
import { ApiError } from "@/api/errors";
import { newId } from "@/api/ids";
import { problemOf } from "@/components";
import { inTurn } from "@/goals/inTurn";
import {
  canChange,
  completedDay,
  fieldsOf,
  goalFrom,
  goalProblems,
  isOverdue,
  stepsDone,
  storableFields,
  storableGoalText,
  waitsOf,
  withTicks,
  type Goal,
} from "@/goals/model";
import { returnTarget, type ReturnCards } from "@/goals/ReturnCard";
import {
  actionFailure,
  asJournal,
  dayWords,
  saveFailure,
  stepFailure,
  stepsLine,
  whenLine,
} from "@/goals/words";
import {
  counted,
  pluralCategory,
  SUPPORTED_LOCALES,
  translate,
  type Locale,
  type MessageKey,
} from "@/i18n";
import { deleteFailure } from "@/journal/words";
import { WHYS, type Why } from "@/waiting/model";

import { APP_ID, GoalsServer, OFFLINE } from "./support/goals-server";

const translator = (locale: Locale) =>
  Object.assign((k: MessageKey, v?: Record<string, string | number>) => translate(locale, k, v), {
    locale,
    speechLanguage: locale,
  });
const en = translator("en");

const goal = (more: Partial<Goal> = {}): Goal => ({
  id: "g1",
  title: "Pray the Rosary",
  description: null,
  status: "active",
  dueDate: null,
  completedAt: null,
  checklist: [],
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
  ...more,
});
const step = (id: string, isCompleted = false, label = id) => ({ id, label, isCompleted });

describe("a goal as it is read", () => {
  it("takes an answer as the server sends it", () => {
    const sent = goal({
      description: "After dinner",
      dueDate: "2026-12-25",
      checklist: [step("s1", true, "Find the beads")],
    });
    expect(goalFrom(JSON.parse(JSON.stringify(sent)))).toEqual(sent);
  });

  it("is nothing without an id and a title, and leaves out only what cannot be read", () => {
    for (const bad of [
      null,
      undefined,
      "goal",
      {},
      { id: "g1" },
      { title: "x" },
      { id: "", title: "x" },
    ]) {
      expect(goalFrom(bad)).toBeNull();
    }
    expect(
      goalFrom({
        id: "g1",
        title: "Fast",
        description: "",
        status: "paused",
        dueDate: "2026-02-30",
        completedAt: 5,
        checklist: [step("s1"), null, { id: "s2" }, { label: "no id" }, 7],
      }),
    ).toEqual({
      ...goal({ title: "Fast", checklist: [step("s1")] }),
      createdAt: "",
      updatedAt: "",
    });
    expect(goalFrom({ id: "g1", title: "Fast", checklist: "none" })?.checklist).toEqual([]);
  });

  it("is overdue once its whole due day has passed, and only while it is in progress", () => {
    const due = goal({ dueDate: "2026-12-10" });
    expect(isOverdue(due, "2026-12-09")).toBe(false);
    expect(isOverdue(due, "2026-12-10")).toBe(false);
    expect(isOverdue(due, "2026-12-11")).toBe(true);
    expect(isOverdue(goal(), "2026-12-11")).toBe(false);
    expect(isOverdue({ ...due, status: "archived" }, "2026-12-11")).toBe(false);
    expect(isOverdue({ ...due, status: "completed" }, "2026-12-11")).toBe(false);
  });

  it("was completed on the day it was where the member is", () => {
    const at = new Date(2026, 11, 8, 0, 5);
    expect(completedDay({ completedAt: at.toISOString() })).toBe("2026-12-08");
    expect(completedDay({ completedAt: null })).toBeNull();
    expect(completedDay({ completedAt: "yesterday" })).toBeNull();
  });

  // Hermes keeps the zone the app started in; the phone's own is asked for by name.
  it("goes by the zone the phone is in now, also after a flight", () => {
    const phone = jest.requireMock("expo-localization");
    const at = "2026-12-10T12:30:00.000Z";
    jest.useFakeTimers({ now: new Date(at) });
    try {
      for (const [timeZone, day, overdue] of [
        ["Pacific/Auckland", "2026-12-11", true],
        ["America/Los_Angeles", "2026-12-10", false],
      ] as const) {
        phone.getCalendars = () => [{ timeZone }];
        expect(completedDay({ completedAt: at })).toBe(day);
        expect(isOverdue(goal({ dueDate: "2026-12-10" }))).toBe(overdue);
      }
    } finally {
      delete phone.getCalendars;
      jest.useRealTimers();
    }
  });

  it("shows the steps ticked here over the server's, of this goal only", () => {
    const g = goal({ checklist: [step("s1"), step("s2", true)] });
    const ticked = withTicks(g, [
      { goalId: "g1", stepId: "s1", isCompleted: true },
      { goalId: "g2", stepId: "s2", isCompleted: false },
    ]);
    expect(ticked.checklist).toEqual([step("s1", true), step("s2", true)]);
    expect(stepsDone(ticked)).toBe(2);
    // Nothing waits for it: the very goal, so nothing is drawn again.
    expect(withTicks(g, [{ goalId: "g2", stepId: "s1", isCompleted: true }])).toBe(g);
  });
});

describe("what a form holds", () => {
  it("is cleaned as the website cleans it", () => {
    expect(storableGoalText("  Pray\r\ndaily\0 ")).toBe("Pray\ndaily");
    expect(storableFields({ title: " Fast ", description: "  ", dueDate: null })).toEqual({
      title: "Fast",
      description: null,
      dueDate: null,
    });
    expect(fieldsOf(goal({ dueDate: "2026-12-25" }))).toEqual({
      title: "Pray the Rosary",
      description: "",
      dueDate: "2026-12-25",
    });
  });

  it("needs a title, and has the website's limits", () => {
    const none = { title: null, description: null };
    expect(goalProblems({ title: " \n ", description: "" })).toEqual({
      ...none,
      title: "required",
    });
    expect(goalProblems({ title: "x".repeat(200), description: "y".repeat(4000) })).toEqual(none);
    expect(goalProblems({ title: ` ${"x".repeat(200)} `, description: "" })).toEqual(none);
    expect(goalProblems({ title: "x".repeat(201), description: "y".repeat(4001) })).toEqual({
      title: "tooLong",
      description: "tooLong",
    });
  });
});

describe("how a goal stands with what was written of it here", () => {
  const waiting = (why: Why | null) => ({ ...step("w"), waits: { is: "new" as const, why } });

  it("its own words first, then a step that the member has to look at, then any other reason", () => {
    expect(waitsOf(goal())).toBeUndefined();
    expect(waitsOf(goal({ checklist: [step("a")] }))).toBeUndefined();
    const own = { is: "new" as const, why: null };
    expect(waitsOf({ ...goal({ checklist: [waiting("server")] }), waits: own })).toBe(own);
    const change = (why: Why | null) => ({ is: "change", why });
    expect(waitsOf(goal({ checklist: [step("a"), waiting(null)] }))).toEqual(change(null));
    expect(waitsOf(goal({ checklist: [waiting(null), waiting("server")] }))).toEqual(
      change("server"),
    );
    expect(waitsOf(goal({ checklist: [waiting("server"), waiting("invalid")] }))).toEqual(
      change("invalid"),
    );
  });

  it("a finished goal is a record once the account has it, and can be changed until then", () => {
    expect(canChange(goal())).toBe(true);
    expect(canChange(goal({ status: "completed" }))).toBe(false);
    const finished = goal({ status: "completed" });
    expect(canChange({ ...finished, waits: { is: "new", why: null } })).toBe(true);
    expect(canChange({ ...finished, waits: { is: "change", why: "completed" } })).toBe(false);
  });

  it("what was written for a goal that was finished becomes an entry of its journal", () => {
    const there = { title: "Fast", description: "Fridays", dueDate: "2026-12-25" };
    const made = (words: Partial<typeof there>, steps: string[] = []) =>
      asJournal(en, there, { ...there, ...words }, steps, "2026-12-12");
    expect(made({ description: "Fridays, and Wednesdays" }, ["Fish", "Bread"])).toEqual({
      title: "Fast",
      body: "Fridays, and Wednesdays\n\n- Fish\n- Bread",
      date: "2026-12-12",
    });
    expect(made({ title: "Fast well", dueDate: "2026-12-31" })).toEqual({
      title: "Fast well",
      body: "Due December 31, 2026",
      date: "2026-12-12",
    });
    expect(made({}, ["Fish"]).body).toBe("- Fish");
  });
});

describe("the ids the app makes", () => {
  it("are ones the server takes, and never twice the same", () => {
    const made = Array.from({ length: 200 }, newId);
    for (const id of made) expect(id).toMatch(APP_ID);
    expect(new Set(made).size).toBe(200);
  });
});

describe("the requests", () => {
  const server = new GoalsServer();
  const send = jest.fn(server.send);
  const api = new GoalsApi({ send } as never);
  const ID = newId();

  it("each is signed in, at its address, with only what it says", async () => {
    await api.create({ id: ID, title: "Fast", description: null, dueDate: null }, false);
    expect(send).toHaveBeenLastCalledWith(
      "POST",
      "/me/goals",
      { id: ID, title: "Fast" },
      { auth: true },
    );
    await api.create(
      { id: newId(), title: "Fast", description: "Fridays", dueDate: "2026-12-25" },
      true,
    );
    expect(send.mock.lastCall![2]).toMatchObject({
      description: "Fridays",
      dueDate: "2026-12-25",
      completed: true,
    });
    const stepId = newId();
    await api.update(ID, { dueDate: null });
    await api.addStep(ID, { id: stepId, label: "Fish" });
    await api.updateStep(ID, stepId, { isCompleted: true });
    await api.archive(ID);
    await api.restore(ID);
    await api.get(ID);
    const done = await api.complete(ID);
    expect(done.goal.status).toBe("completed");
    expect(done.milestoneId).toEqual(expect.any(String));
    await api.removeMilestone(done.milestoneId!);
    await api.removeStep(ID, stepId);
    await api.remove(ID);
    expect(send.mock.calls.slice(2).map(([method, at, body]) => [method, at, body])).toEqual([
      ["PATCH", `/me/goals/${ID}`, { dueDate: null }],
      ["POST", `/me/goals/${ID}/checklist`, { id: stepId, label: "Fish" }],
      ["PATCH", `/me/goals/${ID}/checklist/${stepId}`, { isCompleted: true }],
      ["POST", `/me/goals/${ID}/archive`, undefined],
      ["POST", `/me/goals/${ID}/restore`, undefined],
      ["GET", `/me/goals/${ID}`, undefined],
      ["POST", `/me/goals/${ID}/complete`, undefined],
      ["DELETE", `/me/milestones/${done.milestoneId}`, undefined],
      ["DELETE", `/me/goals/${ID}/checklist/${stepId}`, undefined],
      ["DELETE", `/me/goals/${ID}`, undefined],
    ]);
    for (const call of send.mock.calls) expect((call as unknown[])[3]).toEqual({ auth: true });
  });

  it("a list is read whole, page after page, and a goal that moves meanwhile is kept once", async () => {
    const full = new GoalsServer();
    for (let i = 0; i < 230; i++) full.add({ id: `g${i}`, title: `Goal ${i}` });
    const pages = new GoalsApi({ send: full.send } as never);
    const got = await pages.list("current");
    expect(got).toHaveLength(230);
    expect(full.log).toEqual(
      [1, 2, 3].map((p) => `GET /me/goals?list=current&page=${p}&pageSize=100`),
    );
    expect(got[0]!.title).toBe("Goal 229");
    // The same goal on two pages (one was added at the top between them).
    let asked = 0;
    const moving = new GoalsApi({
      send: async () => ({
        items: [goal({ id: "a" }), goal({ id: asked ? "c" : "b" })],
        page: { count: ++asked < 2 ? 2 : 2 },
      }),
    } as never);
    expect((await moving.list("completed")).map((g) => g.id)).toEqual(["a", "b", "c"]);
  });

  it("an answer without a goal is a failure, not a blank goal, nor an empty list", async () => {
    const odd = new GoalsApi({ send: async () => ({}) } as never);
    await expect(odd.get("g1")).rejects.toMatchObject({ status: 500 });
    await expect(odd.complete("g1")).rejects.toMatchObject({ status: 500 });
    await expect(odd.list("current")).rejects.toMatchObject({ status: 500 });
  });
});

describe("why something was not done", () => {
  const CASES: [unknown, GoalFailure][] = [
    [OFFLINE, "offline"],
    [new ApiError("conflict", 409, { reason: "completed" }), "completed"],
    // Both are settled by what sends it (src/waiting/send.ts), and never told.
    [new ApiError("conflict", 409, { reason: "id_taken" }), "server"],
    [new ApiError("conflict", 409, { reason: "changed_elsewhere" }), "server"],
    [new ApiError("conflict", 409), "server"],
    [new ApiError("rate_limited", 429), "rate_limited"],
    [new ApiError("invalid_request", 400), "invalid"],
    [new ApiError("too_large" as never, 413), "invalid"],
    [new ApiError("forbidden", 403, { reason: "agreement_required" }), "agreement"],
    [new ApiError("forbidden", 403), "server"],
    [new ApiError("server_error", 500), "server"],
    [new ApiError("unavailable", 503), "server"],
    [new TypeError("no send"), "server"],
  ];
  it.each(CASES)("%s is %s", (error, failure) => {
    expect(goalFailure(error, false)).toBe(failure);
    expect(goalFailure(error, true)).toBe(failure);
  });

  it("a 404 is a goal that has gone, or on the goals' own address a server without goals", () => {
    const gone = new ApiError("not_found", 404);
    expect(goalFailure(gone, false)).toBe("missing");
    expect(goalFailure(gone, true)).toBe("unavailable");
  });

  it("a page that could not be read says so; one that is not there is told by the page", () => {
    expect(problemOf({ ok: true })).toBeNull();
    for (const quiet of ["signed_out", "unavailable", "missing"]) {
      expect(problemOf({ ok: false, failure: quiet })).toBeNull();
    }
    expect(problemOf({ ok: false, failure: "offline" })).toBe("offline");
    expect(problemOf({ ok: false, failure: "rate_limited" })).toBe("busy");
    expect(problemOf({ ok: false, failure: "server" })).toBe("server");
  });

  it("each is said in words that fit what was asked", () => {
    expect(en(actionFailure("offline", true))).toBe(
      "This needs the internet, and no answer came back. Check your connection, then try again.",
    );
    // Round 4, round 2: the phone online, Via Fidei is not answering.
    expect(en(actionFailure("offline", false))).toBe(
      "Via Fidei isn't answering right now, so nothing was changed. Please try again in a little while.",
    );
    expect(en(actionFailure("agreement"))).toBe(
      "To change your goals, accept the current Terms & Conditions first.",
    );
    expect(en(actionFailure("completed"))).toMatch(/already completed/);
    expect(en(actionFailure("rate_limited"))).toMatch(/too many changes/);
    expect(en(saveFailure("agreement"))).toBe(
      "This is not saved yet. Accept the current Terms & Conditions to save it. Your writing is still here.",
    );
    // What the member has written is kept, whatever stands in the way.
    for (const why of ["changed", "missing", "completed", "invalid"] as const) {
      expect(en(saveFailure(why))).toMatch(/What you wrote is still here/);
    }
    for (const why of ["server", "rate_limited"] as const) {
      expect(en(saveFailure(why))).toMatch(/kept on this device and sent again by itself/);
    }
    expect(en(saveFailure("notKept"))).toMatch(/storage may be full/);
    expect(saveFailure("invalid")).not.toBe(stepFailure("invalid"));
    // Deleting a journal saved nothing, so it never speaks of saving.
    for (const failure of ["offline", "rate_limited", "server"] as const) {
      expect(en(deleteFailure(failure))).not.toMatch(/saved?\b/);
    }
  });
});

describe("one change at a time", () => {
  it("the second waits for the first, also when that fails", async () => {
    const order: string[] = [];
    let fail!: (e: Error) => void;
    const first = inTurn(
      () => true,
      () => new Promise((_, reject) => (fail = reject)),
    ).catch(() => order.push("first failed"));
    const second = inTurn(
      () => true,
      async () => order.push("second"),
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual([]);
    fail(new Error("x"));
    await Promise.all([first, second]);
    expect(order).toEqual(["first failed", "second"]);
  });

  it("nothing is sent for someone who has gone when its turn comes", async () => {
    const run = jest.fn(async () => undefined);
    await expect(inTurn(() => false, run)).rejects.toMatchObject({ status: 401 });
    expect(run).not.toHaveBeenCalled();
  });
});

describe("the words on a goal", () => {
  it("when it is due, when it was due, and when it was completed", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 12, 10));
    expect(whenLine(en, goal())).toBeNull();
    expect(whenLine(en, goal({ dueDate: "2026-12-24" }))).toBe("Due December 24, 2026");
    expect(whenLine(en, goal({ dueDate: "2026-12-12" }))).toBe("Due December 12, 2026");
    expect(whenLine(en, goal({ dueDate: "2026-12-11" }))).toBe("Overdue, due December 11, 2026");
    expect(whenLine(en, goal({ dueDate: "2026-12-11", status: "archived" }))).toBe(
      "Due December 11, 2026",
    );
    const at = new Date(2026, 11, 8, 12).toISOString();
    expect(
      whenLine(en, goal({ status: "completed", dueDate: "2026-12-01", completedAt: at })),
    ).toBe("Completed December 8, 2026");
    expect(whenLine(en, goal({ status: "completed" }))).toBeNull();
    jest.useRealTimers();
  });

  it("how many steps are done", () => {
    expect(stepsLine(en, goal())).toBeNull();
    expect(stepsLine(en, goal({ checklist: [step("a")] }))).toBe("0 of 1 step done");
    expect(stepsLine(en, goal({ checklist: [step("a", true), step("b")] }))).toBe(
      "1 of 2 steps done",
    );
  });

  // Each language has its own plurals: none may fall back to a missing form or leave a hole.
  it.each(SUPPORTED_LOCALES)("%s: every count and day is whole, in its own words", (locale) => {
    const t = translator(locale);
    for (const count of [0, 1, 2, 3, 4, 5, 11, 21, 22, 25, 100]) {
      for (const base of ["goals.countCurrent", "goals.countCompleted"] as const) {
        const said = counted(t, base, count);
        expect(said).toContain(String(count));
        expect(said).not.toMatch(/[{}]|goals\./);
      }
      const steps = counted(t, "goals.stepsDone", count, { done: 1 });
      expect(steps).not.toMatch(/[{}]|goals\./);
      expect(steps).toContain(String(count));
      if (locale !== "en") expect(steps).not.toMatch(/\bsteps? done\b/);
    }
    expect(dayWords(t, "2026-12-24")).toMatch(/24/);
    const said = [
      ...([...WHYS, "offline"] as const).flatMap((why) => [
        actionFailure(why, true),
        actionFailure(why, false),
      ]),
      ...([...WHYS, "notKept"] as const).flatMap((why) =>
        [true, false].flatMap((offline) => [saveFailure(why, offline), stepFailure(why, offline)]),
      ),
    ];
    for (const key of said) {
      expect(t(key)).not.toMatch(/[{}]/);
      if (locale !== "en") expect(t(key)).not.toBe(en(key));
    }
  });

  it("Polish counts as Polish does", () => {
    const pl = translator("pl");
    expect(pluralCategory("pl", 2)).toBe("few");
    expect(counted(pl, "goals.countCurrent", 1)).not.toBe(
      counted(pl, "goals.countCurrent", 5).replace("5", "1"),
    );
    expect(counted(pl, "goals.countCurrent", 2)).not.toBe(
      counted(pl, "goals.countCurrent", 5).replace("5", "2"),
    );
  });
});

describe("where the screen reader goes when a goal's page closes", () => {
  const node = (id: string) => ({ id }) as never;
  const cards = (drawn: string[], fallback: unknown = null): ReturnCards => ({
    nodes: new Map(drawn.map((id) => [id, node(id)])),
    fallback: { current: fallback as never },
  });
  const ids = ["a", "b", "c", "d"];

  it("to the card it was opened from", () => {
    expect(returnTarget(cards(ids), ids, "b").current).toEqual({ id: "b" });
  });
  it("to the next card when that goal has gone, else the one before it", () => {
    expect(returnTarget(cards(["a", "c", "d"]), ids, "b").current).toEqual({ id: "c" });
    expect(returnTarget(cards(["a", "b"]), ids, "c").current).toEqual({ id: "b" });
    expect(returnTarget(cards(["a"]), ids, "d").current).toEqual({ id: "a" });
  });
  it("to the toggle when no card is left, and is looked up only as the page is back", () => {
    const now = cards(["b"], { id: "toggle" });
    const target = returnTarget(now, ids, "b");
    now.nodes.delete("b");
    expect(target.current).toEqual({ id: "toggle" });
  });
});
