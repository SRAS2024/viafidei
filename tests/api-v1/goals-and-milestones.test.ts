/**
 * Goals and milestones in the app API (docs/api-v1.md §7.11 and §7.12): sign-in, the
 * Agreement gate, validation and limits, the order and the paging, another member's goals,
 * and above all the phone that never got an answer and asks again: every write sent twice
 * leaves what one would have. The database is an in-memory one (tests/helpers/goals-store);
 * requests that cross are tested on a real one, in tests/integration.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({ prisma: (await import("../helpers/goals-store")).prisma }));
vi.mock("@/lib/db/client", async () => ({
  prisma: (await import("../helpers/goals-store")).prisma,
}));

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});

const authenticateAccessToken = vi.fn();
vi.mock("@/lib/auth/app-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/app-session")>();
  return { ...actual, authenticateAccessToken: (...a: unknown[]) => authenticateAccessToken(...a) };
});

const agreementRequired = { value: false };
vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return {
    ...actual,
    agreementStatusFor: async () => ({
      version: "2026-12-04",
      sha256: "a".repeat(64),
      required: agreementRequired.value,
      accepted: null,
      acceptedOnPlatform: !agreementRequired.value,
    }),
  };
});

import { makeClientId } from "@/lib/content-shared/client-id";
import { MILESTONE_PRESETS } from "@/lib/data/milestone-presets";
import { RATE_POLICIES } from "@/lib/security/rate-limit";
import { ask as askAs, type Answer, type Ask } from "../helpers/goals-api";
import { resetStore, store } from "../helpers/goals-store";

const USERS = {
  vfa_emma: { id: "u1", email: "emma@example.com" },
  vfa_marcus: { id: "u2", email: "marcus@example.com" },
} as const;
type Token = keyof typeof USERS;

/** One request, as Emma unless another member is named. */
const ask = (method: string, path: string, init: Partial<Ask> = {}) =>
  askAs(method, path, { ...init, token: init.token === undefined ? "vfa_emma" : init.token });

async function makeGoal(fields: object = {}, token: Token = "vfa_emma") {
  const made = await ask("POST", "goals", { token, body: { title: "Pray daily", ...fields } });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return made.body.goal;
}

const titles = (answer: Answer) => answer.body.items.map((i: { title: string }) => i.title);

/** Every request there is, on a goal, a step and a milestone of the member's own. */
async function everyRequest() {
  const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
  const { milestone } = (
    await ask("POST", "milestones", { body: { tier: "sacrament", slug: "baptism" } })
  ).body;
  const at = `goals/${goal.id}`;
  const step = `${at}/checklist/${goal.checklist[0].id}`;
  return {
    reads: [
      ["GET", "goals"],
      ["GET", at],
      ["GET", "milestones"],
    ],
    changes: [
      ["POST", "goals", { title: "Another" }],
      ["PATCH", at, { title: "Changed" }],
      ["POST", `${at}/checklist`, { label: "Another" }],
      ["PATCH", step, { isCompleted: true }],
      ["POST", `${at}/archive`],
      ["POST", `${at}/restore`],
      ["POST", `${at}/complete`],
      ["POST", "milestones", { tier: "sacrament", slug: "matrimony" }],
    ],
    deletes: [
      ["DELETE", step],
      ["DELETE", at],
      ["DELETE", `milestones/${milestone.id}`],
    ],
  } as Record<"reads" | "changes" | "deletes", [string, string, object?][]>;
}

const snapshot = () => JSON.stringify([store.goals, store.steps, store.milestones]);

beforeEach(() => {
  vi.clearAllMocks();
  resetStore();
  agreementRequired.value = false;
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
  authenticateAccessToken.mockImplementation(async (token: string) => {
    const user = USERS[token as Token];
    return user
      ? { user: { ...user, language: "en" }, session: { id: "s1", userId: user.id } }
      : null;
  });
});

describe("sign-in, the Agreement and the limits", () => {
  it("answers 401 to everything without a token or with one that is not valid", async () => {
    const { reads, changes, deletes } = await everyRequest();
    const before = snapshot();
    for (const [method, path, body] of [...reads, ...changes, ...deletes]) {
      for (const [token, reason] of [
        [null, "missing_token"],
        ["vfa_nobody", "invalid_token"],
      ] as const) {
        const res = await ask(method, path, { token, body });
        expect(res.status, `${method} ${path}`).toBe(401);
        expect(res.body.error).toMatchObject({ code: "unauthorized", reason });
      }
    }
    expect(snapshot()).toBe(before);
  });

  it("holds every change until the Agreement is accepted, and no reading or deleting", async () => {
    const { reads, changes, deletes } = await everyRequest();
    const before = snapshot();
    agreementRequired.value = true;
    for (const [method, path, body] of changes) {
      const res = await ask(method, path, { body });
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(res.body.error).toMatchObject({
        code: "forbidden",
        reason: "agreement_required",
        version: "2026-12-04",
        sha256: "a".repeat(64),
        url: expect.any(String),
      });
    }
    expect(snapshot()).toBe(before);
    for (const [method, path] of reads) expect((await ask(method, path)).status).toBe(200);
    for (const [method, path] of deletes) expect((await ask(method, path)).status).toBe(204);
    expect(store.goals).toEqual([]);
  });

  it("answers as to a login that has ended when the account was deleted on the way", async () => {
    const { changes } = await everyRequest();
    const before = snapshot();
    store.deletedAccounts = ["u1"];
    for (const [method, path, body] of changes) {
      const res = await ask(method, path, { body });
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(res.body.error).toMatchObject({ code: "unauthorized", reason: "invalid_token" });
    }
    expect(snapshot()).toBe(before);
  });

  it("shares the website's write limits, and answers 429 with when to try again", async () => {
    const { reads, changes, deletes } = await everyRequest();
    const before = snapshot();
    rateLimit.mockClear();
    rateLimit.mockImplementation(async () => ({
      ok: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    }));
    for (const [method, path, body] of [...changes, ...deletes]) {
      const res = await ask(method, path, { body });
      expect(res.status, `${method} ${path}`).toBe(429);
      expect(res.body.error).toMatchObject({ code: "rate_limited", retryAfter: 30 });
      expect(res.headers.get("retry-after")).toBe("30");
      const bucket = path.startsWith("goals") ? "goals:u1" : "milestones:u1";
      expect(rateLimit.mock.lastCall!.slice(0, 2)).toEqual([bucket, RATE_POLICIES.goalWrite]);
    }
    for (const [method, path] of reads) {
      expect((await ask(method, path)).status).toBe(429);
      expect(rateLimit.mock.lastCall![0]).toBe("v1:apiRead:u:u1");
    }
    expect(snapshot()).toBe(before);
  });

  it("is never kept by a cache", async () => {
    const { reads, changes, deletes } = await everyRequest();
    for (const [method, path, body] of [...reads, ...changes, ...deletes]) {
      const res = await ask(method, path, { body });
      expect(res.headers.get("cache-control"), `${method} ${path}`).toBe("private, no-store");
    }
  });
});

describe("another member's goals, and ids that are nobody's", () => {
  it("are unknown to every request, and nothing of theirs changes", async () => {
    const theirs = await makeGoal({ checklist: [{ label: "Theirs" }] }, "vfa_marcus");
    const mine = await makeGoal({ checklist: [{ label: "Mine" }] });
    await ask("POST", `goals/${theirs.id}/complete`, { token: "vfa_marcus" });
    const theirStep = theirs.checklist[0].id;
    const before = snapshot();

    for (const id of [theirs.id, "nothing", "x".repeat(101), "a%00b", "%F0%9F%99%8F"]) {
      const step = `goals/${id}/checklist`;
      for (const [method, path, body] of [
        ["GET", `goals/${id}`],
        ["PATCH", `goals/${id}`, { title: "Mine now" }],
        ["POST", `goals/${id}/complete`],
        ["POST", `goals/${id}/archive`],
        ["POST", `goals/${id}/restore`],
        ["POST", step, { label: "Mine now" }],
        ["PATCH", `${step}/${theirStep}`, { isCompleted: true }],
        // Their step on a goal of one's own.
        ["PATCH", `goals/${mine.id}/checklist/${theirStep}`, { isCompleted: true }],
        ["PATCH", `goals/${mine.id}/checklist/${id}`, { isCompleted: true }],
      ] as [string, string, object?][]) {
        const res = await ask(method, path, { body });
        expect(res.status, `${method} ${path}`).toBe(404);
        expect(res.body.error).toEqual({ code: "not_found", message: expect.any(String) });
      }
      // To delete what is not there is done already, and says nothing about whose it is.
      for (const path of [
        `goals/${id}`,
        `${step}/${theirStep}`,
        `goals/${mine.id}/checklist/${theirStep}`,
        `milestones/${id}`,
        `milestones/${store.milestones[0]!.id}`,
      ]) {
        const res = await ask("DELETE", path);
        expect([res.status, res.body], `DELETE ${path}`).toEqual([204, null]);
      }
    }
    expect(snapshot()).toBe(before);
  });

  it("are not in the lists, nor in the counts", async () => {
    await makeGoal({ title: "Theirs", completed: true }, "vfa_marcus");
    await makeGoal({ title: "Mine" });
    const list = await ask("GET", "goals");
    expect(titles(list)).toEqual(["Mine"]);
    expect(list.body.counts).toEqual({ active: 1, archived: 0, completed: 0 });
    expect((await ask("GET", "milestones")).body.items).toEqual([]);
  });
});

describe("POST /me/goals", () => {
  it("creates a goal with its steps, and answers with all of it", async () => {
    const res = await ask("POST", "goals", {
      body: {
        title: "  Pray the Rosary  ",
        description: "Every day\r\nafter dinner ",
        dueDate: "2026-12-25",
        checklist: [{ label: " Find the beads " }, { label: "Learn the mysteries" }],
      },
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      goal: {
        id: expect.any(String),
        title: "Pray the Rosary",
        description: "Every day\nafter dinner",
        status: "active",
        dueDate: "2026-12-25",
        completedAt: null,
        checklist: [
          { id: expect.any(String), label: "Find the beads", isCompleted: false },
          { id: expect.any(String), label: "Learn the mysteries", isCompleted: false },
        ],
        createdAt: expect.stringMatching(/^2026-12-12T09:/),
        updatedAt: expect.stringMatching(/^2026-12-12T09:/),
      },
      milestone: null,
    });
    // The same goal is there to be read again, and the day is kept as the website keeps it.
    expect((await ask("GET", `goals/${res.body.goal.id}`)).body).toEqual({ goal: res.body.goal });
    expect(store.goals[0]!.dueDate).toEqual(new Date("2026-12-25T00:00:00.000Z"));
  });

  it("needs only a title; an empty description or none means there is none", async () => {
    for (const body of [
      { title: "T" },
      { title: "T", description: "", dueDate: null },
      { title: "T", description: " \n ", checklist: [] },
      { title: "T", description: null },
    ]) {
      const { body: made } = await ask("POST", "goals", { body });
      expect(made.goal).toMatchObject({ description: null, dueDate: null, checklist: [] });
    }
  });

  it("takes a day from 1970 to 2099, a title of 200, a description of 4,000 and 50 steps", async () => {
    for (const dueDate of ["1970-01-01", "2028-02-29", "2099-12-31"]) {
      expect((await makeGoal({ dueDate })).dueDate).toBe(dueDate);
    }
    const goal = await makeGoal({
      title: "t".repeat(200),
      description: "d".repeat(4000),
      checklist: Array.from({ length: 50 }, (_, i) => ({ label: `${i} `.padEnd(200, "s") })),
    });
    expect(goal.checklist).toHaveLength(50);
    expect(goal.checklist[49].label).toMatch(/^49 s+$/);
  });

  it.each([
    ["no title", {}, "title"],
    ["a blank title", { title: "  " }, "title"],
    ["a title that is not text", { title: 5 }, "title"],
    ["a long title", { title: "t".repeat(201) }, "title"],
    ["a long description", { title: "T", description: "d".repeat(4001) }, "description"],
    ["a description that is not text", { title: "T", description: 5 }, "description"],
    ["a date that never was", { title: "T", dueDate: "2026-02-30" }, "dueDate"],
    ["a date out of range", { title: "T", dueDate: "2100-01-01" }, "dueDate"],
    ["a moment for a date", { title: "T", dueDate: "2026-12-25T00:00:00Z" }, "dueDate"],
    [
      "a blank step",
      { title: "T", checklist: [{ label: "A" }, { label: " " }] },
      "checklist.1.label",
    ],
    ["a long step", { title: "T", checklist: [{ label: "s".repeat(201) }] }, "checklist.0.label"],
    [
      "51 steps",
      { title: "T", checklist: Array.from({ length: 51 }, () => ({ label: "s" })) },
      "checklist",
    ],
    ["an id that is too short", { title: "T", id: "c123" }, "id"],
    ["an id in capitals", { title: "T", id: "C".repeat(25) }, "id"],
    ["completed as a word", { title: "T", completed: "yes" }, "completed"],
  ])("refuses %s, naming the field", async (_, body, path) => {
    const res = await ask("POST", "goals", { body });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
    expect(res.body.error.issues).toContainEqual({ path, message: expect.any(String) });
    expect(store.goals).toEqual([]);
  });

  it("refuses a body that is too large, not JSON, or not sent as JSON", async () => {
    const large = await ask("POST", "goals", {
      body: { title: "T", description: "x".repeat(130 * 1024) },
    });
    expect(large.status).toBe(413);
    expect(large.body.error).toMatchObject({ code: "too_large", limitBytes: 128 * 1024 });
    expect((await ask("POST", "goals", { body: "{nope" })).status).toBe(400);
    const plain = await ask("POST", "goals", {
      body: '{"title":"T"}',
      headers: { "content-type": "text/plain" },
    });
    expect(plain.status).toBe(400);
    expect(store.goals).toEqual([]);
  });

  it("cleans the text as the website does: no NUL, no half of an emoji", async () => {
    const goal = await makeGoal({ title: "A\0B", description: "x\ud83d" });
    expect(goal).toMatchObject({ title: "AB", description: "x�" });
  });

  it("refuses a title, a step or a milestone in which nothing shows", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const at = `goals/${goal.id}`;
    const before = snapshot();
    for (const nothing of ["\u200b", " \u2060\ufeff ", "\u2800", "\u3164"]) {
      for (const [method, path, body] of [
        ["POST", "goals", { title: nothing }],
        ["POST", "goals", { title: "G", checklist: [{ label: nothing }] }],
        ["PATCH", at, { title: nothing }],
        ["POST", `${at}/checklist`, { label: nothing }],
        ["PATCH", `${at}/checklist/${goal.checklist[0].id}`, { label: nothing }],
        ["POST", "milestones", { tier: "personal", slug: "personal-x", title: nothing }],
      ] as [string, string, object][]) {
        const res = await ask(method, path, { body });
        expect([res.status, res.body.error.code], path).toEqual([400, "invalid_request"]);
      }
    }
    expect(snapshot()).toBe(before);
  });

  it("records a goal finished before, with its milestone", async () => {
    const res = await ask("POST", "goals", {
      body: { title: "Walked to Santiago", completed: true },
    });
    expect(res.status).toBe(201);
    expect(res.body.goal).toMatchObject({
      status: "completed",
      completedAt: expect.stringMatching(/Z$/),
    });
    expect(res.body.milestone).toEqual({
      id: expect.any(String),
      tier: "personal",
      slug: `goal-${res.body.goal.id}`,
      title: "Walked to Santiago",
      description: null,
      goalId: res.body.goal.id,
      createdAt: expect.stringMatching(/Z$/),
    });
  });

  it("makes one goal of a request sent again, and answers with it as it is by then", async () => {
    const id = makeClientId();
    const body = { id, title: "Pray daily", checklist: [{ label: "Kneel" }] };
    const first = await ask("POST", "goals", { body });
    expect([first.status, first.body.goal.id]).toEqual([201, id]);
    const second = await ask("POST", "goals", { body });
    expect([second.status, second.body]).toEqual([200, first.body]);

    const changed = await ask("PATCH", `goals/${id}`, { body: { title: "Pray at dawn" } });
    const third = await ask("POST", "goals", { body });
    expect([third.status, third.body]).toEqual([200, { goal: changed.body.goal, milestone: null }]);
    expect(store.goals).toHaveLength(1);
    expect(store.steps).toHaveLength(1);
  });

  it("finishes a goal whose first try stopped half way, once", async () => {
    const id = makeClientId();
    // Made, and the connection was gone before it was finished.
    await makeGoal({ id });
    const body = { id, title: "Pray daily", completed: true };
    const done = await ask("POST", "goals", { body });
    expect(done.status).toBe(200);
    expect(done.body.goal.status).toBe("completed");
    const again = await ask("POST", "goals", { body });
    expect([again.status, again.body]).toEqual([200, done.body]);
    // Even asked without it, a finished goal comes with its milestone.
    expect((await ask("POST", "goals", { body: { id, title: "T" } })).body).toEqual(done.body);
    expect(store.milestones).toHaveLength(1);
  });

  it("refuses an id that is another member's, without saying whose", async () => {
    const id = makeClientId();
    await makeGoal({ id }, "vfa_marcus");
    const res = await ask("POST", "goals", { body: { id, title: "Mine" } });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: "conflict",
      message: expect.any(String),
      reason: "id_taken",
    });
    expect(store.goals).toHaveLength(1);
  });
});

describe("GET /me/goals", () => {
  it("lists the goals in hand, what was changed last first, and the finished ones apart", async () => {
    const a = await makeGoal({ title: "a" });
    const b = await makeGoal({ title: "b" });
    const c = await makeGoal({ title: "c" });
    await makeGoal({ title: "d", completed: true });
    await ask("POST", `goals/${b.id}/archive`);
    await ask("PATCH", `goals/${a.id}`, { body: { title: "a, changed" } });

    const current = await ask("GET", "goals");
    expect(titles(current)).toEqual(["a, changed", "b", "c"]);
    expect(current.body.items.map((g: { status: string }) => g.status)).toEqual([
      "active",
      "archived",
      "active",
    ]);
    const counts = { active: 2, archived: 1, completed: 1 };
    expect(current.body.counts).toEqual(counts);
    expect(current.body.page).toEqual({ number: 1, size: 50, total: 3, count: 1 });

    store.goals.find((g) => g.title === "d")!.completedAt = new Date("2026-12-01T09:00:00Z");
    await ask("POST", `goals/${c.id}/complete`);
    const completed = await ask("GET", "goals?list=completed");
    expect(titles(completed)).toEqual(["c", "d"]);
    expect(completed.body.page.total).toBe(2);
    expect(completed.body.counts).toEqual({ active: 1, archived: 1, completed: 2 });
  });

  it("reads a goal once stored as overdue as the active one it is", async () => {
    const goal = await makeGoal({ dueDate: "2020-01-01" });
    store.goals[0]!.status = "OVERDUE";
    const list = await ask("GET", "goals");
    expect(list.body.items[0]).toMatchObject({ id: goal.id, status: "active" });
    expect(list.body.counts.active).toBe(1);
  });

  it("pages, clamps the page size, reads a bad page as the first, and knows two lists", async () => {
    for (const title of ["1", "2", "3", "4", "5"]) await makeGoal({ title });
    const second = await ask("GET", "goals?page=2&pageSize=2");
    expect(titles(second)).toEqual(["3", "2"]);
    expect(second.body.page).toEqual({ number: 2, size: 2, total: 5, count: 3 });
    expect(titles(await ask("GET", "goals?page=9&pageSize=2"))).toEqual([]);
    expect((await ask("GET", "goals?pageSize=5000")).body.page.size).toBe(100);
    expect((await ask("GET", "goals?page=x")).body.page.number).toBe(1);
    const none = await ask("GET", "goals?list=completed");
    expect(none.body.page).toEqual({ number: 1, size: 50, total: 0, count: 1 });
    const other = await ask("GET", "goals?list=everything");
    expect(other.status).toBe(400);
    expect(other.body.error.issues[0].path).toBe("list");
  });
});

describe("PATCH /me/goals/{id}", () => {
  const FULL = { title: "T", description: "D", dueDate: "2026-12-25" };

  it("changes what is sent and leaves the rest", async () => {
    const goal = await makeGoal(FULL);
    for (const [body, after] of [
      [{ title: " New " }, { title: "New", description: "D", dueDate: "2026-12-25" }],
      [{ dueDate: "2027-03-28" }, { title: "New", description: "D", dueDate: "2027-03-28" }],
      [{ description: null }, { title: "New", description: null, dueDate: "2027-03-28" }],
      [{ dueDate: null }, { title: "New", description: null, dueDate: null }],
      [FULL, FULL],
      [{ description: "  " }, { ...FULL, description: null }],
    ]) {
      const res = await ask("PATCH", `goals/${goal.id}`, { body });
      expect(res.status, JSON.stringify(body)).toBe(200);
      expect(res.body.goal).toMatchObject(after!);
      expect((await ask("GET", `goals/${goal.id}`)).body).toEqual(res.body);
    }
  });

  it("refuses an empty change and a status, and the same limits as a new goal", async () => {
    const goal = await makeGoal(FULL);
    for (const [body, path] of [
      [{}, ""],
      // Finished here, it would have neither its date nor its milestone.
      [{ status: "COMPLETED" }, ""],
      [{ title: "" }, "title"],
      [{ title: null }, "title"],
      [{ description: "d".repeat(4001) }, "description"],
      [{ dueDate: "" }, "dueDate"],
    ] as const) {
      const res = await ask("PATCH", `goals/${goal.id}`, { body });
      expect(res.status, JSON.stringify(body).slice(0, 40)).toBe(400);
      expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual([path]);
    }
    expect((await ask("GET", `goals/${goal.id}`)).body.goal).toMatchObject({
      ...FULL,
      status: "active",
    });
  });

  it("changes an archived goal where it is", async () => {
    const goal = await makeGoal();
    await ask("POST", `goals/${goal.id}/archive`);
    const res = await ask("PATCH", `goals/${goal.id}`, { body: { title: "New" } });
    expect(res.body.goal).toMatchObject({ title: "New", status: "archived" });
  });
});

describe("PATCH /me/goals/{id} with the version it was made on", () => {
  const change = (id: string, body: object) => ask("PATCH", `goals/${id}`, { body });

  it("never overwrites newer words, and answers with the goal as it is", async () => {
    const opened = await makeGoal({ title: "T", description: "D" });
    const newer = (await change(opened.id, { description: "From the other phone" })).body.goal;

    const late = await change(opened.id, {
      description: "Written offline",
      baseUpdatedAt: opened.updatedAt,
    });
    expect(late.status).toBe(409);
    expect(late.body.error).toEqual({
      code: "conflict",
      reason: "changed_elsewhere",
      message: expect.any(String),
      goal: newer,
    });
    expect((await ask("GET", `goals/${opened.id}`)).body.goal).toEqual(newer);

    // Whoever has seen it may still put their own words in its place.
    const chosen = await change(opened.id, {
      description: "Written offline",
      baseUpdatedAt: newer.updatedAt,
    });
    expect(chosen.status).toBe(200);
    expect(chosen.body.goal.description).toBe("Written offline");
    expect(chosen.body.goal.updatedAt > newer.updatedAt).toBe(true);
  });

  it("is a success when the same words are sent again, finished or not", async () => {
    const opened = await makeGoal({ title: "T", description: "D", dueDate: "2026-12-25" });
    const body = {
      title: "New",
      description: "  ",
      dueDate: "2027-03-28",
      baseUpdatedAt: opened.updatedAt,
    };
    const saved = await change(opened.id, body);
    expect(saved.body.goal).toMatchObject({ title: "New", description: null });
    const again = await change(opened.id, body);
    expect([again.status, again.body]).toEqual([200, saved.body]);

    const { goal } = (await ask("POST", `goals/${opened.id}/complete`)).body;
    const third = await change(opened.id, body);
    expect([third.status, third.body]).toEqual([200, { goal }]);
    const other = await change(opened.id, { ...body, title: "Other words" });
    expect([other.status, other.body.error.reason]).toEqual([409, "completed"]);
  });

  it("is not turned down for a step that was ticked meanwhile", async () => {
    const opened = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const step = `goals/${opened.id}/checklist/${opened.checklist[0].id}`;
    const ticked = (await ask("PATCH", step, { body: { isCompleted: true } })).body.goal;
    expect(ticked.updatedAt > opened.updatedAt).toBe(true);
    const saved = await change(opened.id, { title: "New", baseUpdatedAt: opened.updatedAt });
    expect(saved.status).toBe(200);
    expect(saved.body.goal).toMatchObject({ title: "New", checklist: [{ isCompleted: true }] });

    // The time a goal is shown with may be a step's. What was saved after it is newer still,
    // also where the server's clock has been put back since.
    store.clock -= 60;
    const back = (await change(opened.id, { title: "Newer" })).body.goal;
    expect(back.updatedAt > saved.body.goal.updatedAt).toBe(true);
    const late = await change(opened.id, {
      title: "Late",
      baseUpdatedAt: saved.body.goal.updatedAt,
    });
    expect([late.status, late.body.error.goal]).toEqual([409, back]);
  });

  it("refuses a time that is none, and one with nothing to change", async () => {
    const goal = await makeGoal();
    for (const [body, path] of [
      [{ title: "New", baseUpdatedAt: "yesterday" }, "baseUpdatedAt"],
      [{ title: "New", baseUpdatedAt: 5 }, "baseUpdatedAt"],
      [{ baseUpdatedAt: goal.updatedAt }, ""],
    ] as const) {
      const res = await change(goal.id, body);
      expect([res.status, res.body.error.issues[0].path]).toEqual([400, path]);
    }
    expect((await ask("GET", `goals/${goal.id}`)).body.goal).toEqual(goal);
  });
});

describe("finishing a goal", () => {
  it("gives the day and one milestone, and the same of both however often it is asked", async () => {
    const goal = await makeGoal({ description: "D" });
    const first = await ask("POST", `goals/${goal.id}/complete`);
    expect(first.status).toBe(200);
    expect(first.body.goal).toMatchObject({ id: goal.id, status: "completed" });
    expect(first.body.milestone).toMatchObject({
      tier: "personal",
      slug: `goal-${goal.id}`,
      title: "Pray daily",
      description: "D",
      goalId: goal.id,
    });
    for (let i = 0; i < 2; i++) {
      const again = await ask("POST", `goals/${goal.id}/complete`);
      expect([again.status, again.body]).toEqual([200, first.body]);
    }
    expect(store.milestones).toHaveLength(1);
  });

  it("leaves a milestone the member has removed removed, and the goal finished", async () => {
    const goal = await makeGoal();
    const { milestone } = (await ask("POST", `goals/${goal.id}/complete`)).body;
    expect((await ask("DELETE", `milestones/${milestone.id}`)).status).toBe(204);
    const again = await ask("POST", `goals/${goal.id}/complete`);
    expect(again.body).toMatchObject({ goal: { status: "completed" }, milestone: null });
    expect(store.milestones).toEqual([]);
  });

  it("finishes an archived goal too", async () => {
    const goal = await makeGoal();
    await ask("POST", `goals/${goal.id}/archive`);
    const res = await ask("POST", `goals/${goal.id}/complete`);
    expect(res.body.goal.status).toBe("completed");
  });

  it("makes it a record: it can be deleted, and nothing else", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const step = `goals/${goal.id}/checklist/${goal.checklist[0].id}`;
    await ask("POST", `goals/${goal.id}/complete`);
    const before = snapshot();
    for (const [method, path, body] of [
      ["PATCH", `goals/${goal.id}`, { title: "New" }],
      ["POST", `goals/${goal.id}/archive`],
      ["POST", `goals/${goal.id}/restore`],
      ["POST", `goals/${goal.id}/checklist`, { label: "Another" }],
      ["PATCH", step, { isCompleted: true }],
    ] as [string, string, object?][]) {
      const res = await ask(method, path, { body });
      expect(res.status, `${method} ${path}`).toBe(409);
      expect(res.body.error).toMatchObject({ code: "conflict", reason: "completed" });
    }
    expect(snapshot()).toBe(before);
    expect((await ask("DELETE", step)).status).toBe(204);
    expect((await ask("DELETE", `goals/${goal.id}`)).status).toBe(204);
    // Its milestone stays, on its own.
    const { items } = (await ask("GET", "milestones")).body;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ slug: `goal-${goal.id}`, goalId: null });
  });
});

describe("archiving, restoring and deleting", () => {
  it("puts a goal away and brings it back; asking again answers the same", async () => {
    const goal = await makeGoal();
    const away = await ask("POST", `goals/${goal.id}/archive`);
    expect([away.status, away.body.goal.status]).toEqual([200, "archived"]);
    expect((await ask("POST", `goals/${goal.id}/archive`)).body).toEqual(away.body);
    const back = await ask("POST", `goals/${goal.id}/restore`);
    expect([back.status, back.body.goal.status]).toEqual([200, "active"]);
    expect((await ask("POST", `goals/${goal.id}/restore`)).body).toEqual(back.body);
  });

  it("deletes a goal and its steps, and says 204 again", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const other = await makeGoal({ checklist: [{ label: "Stand" }] });
    for (let i = 0; i < 2; i++) {
      expect((await ask("DELETE", `goals/${goal.id}`)).status).toBe(204);
    }
    expect((await ask("GET", `goals/${goal.id}`)).status).toBe(404);
    expect((await ask("GET", "goals")).body.items).toEqual([other]);
  });
});

describe("a goal's steps", () => {
  it("adds a step after the others, once however often it is sent", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const id = makeClientId();
    const body = { id, label: " Pray " };
    const first = await ask("POST", `goals/${goal.id}/checklist`, { body });
    expect(first.status).toBe(201);
    expect(first.body.item).toEqual({ id, label: "Pray", isCompleted: false });
    expect(first.body.goal.checklist).toEqual([goal.checklist[0], first.body.item]);
    expect((await ask("GET", `goals/${goal.id}`)).body.goal).toEqual(first.body.goal);
    const again = await ask("POST", `goals/${goal.id}/checklist`, { body });
    expect([again.status, again.body]).toEqual([200, first.body]);
    expect(store.steps).toHaveLength(2);

    // The goal has been finished since: the step that was asked for is there all the same.
    await ask("POST", `goals/${goal.id}/complete`);
    const late = await ask("POST", `goals/${goal.id}/checklist`, { body });
    expect([late.status, late.body.item]).toEqual([200, first.body.item]);
  });

  it("refuses an id that is another goal's step, and a step with no words", async () => {
    const id = makeClientId();
    const [one, two] = [await makeGoal(), await makeGoal()];
    await ask("POST", `goals/${one.id}/checklist`, { body: { id, label: "Kneel" } });
    const taken = await ask("POST", `goals/${two.id}/checklist`, { body: { id, label: "Kneel" } });
    expect([taken.status, taken.body.error.reason]).toEqual([409, "id_taken"]);
    for (const label of [undefined, "", " ", "s".repeat(201), 5]) {
      const res = await ask("POST", `goals/${two.id}/checklist`, { body: { label } });
      expect([res.status, res.body.error.issues[0].path]).toEqual([400, "label"]);
    }
    expect(store.steps).toHaveLength(1);
  });

  it("ticks, unticks and rewords a step, and shows it in the goal's own date", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }, { label: "Pray" }] });
    const [kneel, pray] = goal.checklist;
    const path = `goals/${goal.id}/checklist/${kneel.id}`;
    const ticked = await ask("PATCH", path, { body: { isCompleted: true } });
    expect(ticked.status).toBe(200);
    expect(ticked.body.item).toEqual({ ...kneel, isCompleted: true });
    expect(ticked.body.goal.checklist).toEqual([{ ...kneel, isCompleted: true }, pray]);
    expect(ticked.body.goal.updatedAt > goal.updatedAt).toBe(true);
    expect((await ask("GET", `goals/${goal.id}`)).body.goal).toEqual(ticked.body.goal);
    expect((await ask("PATCH", path, { body: { isCompleted: true } })).body.item).toEqual(
      ticked.body.item,
    );
    const both = await ask("PATCH", path, { body: { isCompleted: false, label: " Kneel down " } });
    expect(both.body.item).toEqual({ id: kneel.id, label: "Kneel down", isCompleted: false });
  });

  it("refuses an empty change to a step, and one that is not yes or no", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    for (const [body, path] of [
      [{}, ""],
      [{ sortOrder: 3 }, ""],
      [{ isCompleted: "true" }, "isCompleted"],
      [{ label: " " }, "label"],
    ] as const) {
      const res = await ask("PATCH", `goals/${goal.id}/checklist/${goal.checklist[0].id}`, {
        body,
      });
      expect([res.status, res.body.error.issues[0].path]).toEqual([400, path]);
    }
  });

  it("removes a step, says 204 again, and a new one still goes last", async () => {
    const goal = await makeGoal({ checklist: [{ label: "a" }, { label: "b" }, { label: "c" }] });
    const path = `goals/${goal.id}/checklist`;
    for (let i = 0; i < 2; i++) {
      expect((await ask("DELETE", `${path}/${goal.checklist[1].id}`)).status).toBe(204);
    }
    const res = await ask("POST", path, { body: { label: "d" } });
    expect(res.body.goal.checklist.map((s: { label: string }) => s.label)).toEqual(["a", "c", "d"]);
  });
});

describe("milestones", () => {
  const post = (body: object, token?: Token) => ask("POST", "milestones", { body, token });

  it("records each of the website's presets under the website's own title", async () => {
    for (const [tier, presets] of Object.entries(MILESTONE_PRESETS)) {
      for (const { slug, title } of presets) {
        const res = await post({ tier, slug, title: "Anything else" });
        expect([res.status, res.body.milestone]).toEqual([
          201,
          {
            id: expect.any(String),
            tier,
            slug,
            title,
            description: null,
            goalId: null,
            createdAt: expect.stringMatching(/Z$/),
          },
        ]);
      }
    }
    expect(store.milestones).toHaveLength(16);
  });

  it("records each order of Holy Orders apart, and still the Holy Orders of before", async () => {
    const titlesOf = async (...slugs: string[]) => {
      const out: string[] = [];
      for (const slug of slugs) {
        const res = await post({ tier: "sacrament", slug });
        expect([slug, res.status]).toEqual([slug, 201]);
        out.push(res.body.milestone.title);
      }
      return out;
    };
    expect(
      await titlesOf("holy-orders-deacon", "holy-orders-priest", "holy-orders-bishop"),
    ).toEqual(["Holy Orders (Deacon)", "Holy Orders (Priest)", "Holy Orders (Bishop)"]);
    // The 1.4 apps send the one with no order; it is kept as it always was.
    expect(await titlesOf("holy-orders")).toEqual(["Holy Orders"]);
    const listed = await ask("GET", "milestones");
    expect(listed.body.items.map((m: { slug: string }) => m.slug).sort()).toEqual([
      "holy-orders",
      "holy-orders-bishop",
      "holy-orders-deacon",
      "holy-orders-priest",
    ]);
  });

  it("records one once however often it is sent, and each member's apart", async () => {
    const first = await post({ tier: "sacrament", slug: "baptism" });
    const again = await post({ tier: "sacrament", slug: "baptism" });
    expect([again.status, again.body]).toEqual([200, first.body]);
    const theirs = await post({ tier: "sacrament", slug: "baptism" }, "vfa_marcus");
    expect(theirs.status).toBe(201);
    expect(theirs.body.milestone.id).not.toBe(first.body.milestone.id);

    const slug = `personal-${makeClientId()}`;
    const own = { tier: "personal", slug, title: " First retreat ", description: "Three days " };
    const mine = await post(own);
    expect(mine.status).toBe(201);
    expect(mine.body.milestone).toMatchObject({
      tier: "personal",
      slug,
      title: "First retreat",
      description: "Three days",
    });
    const sentAgain = await post(own);
    expect([sentAgain.status, sentAgain.body]).toEqual([200, mine.body]);
  });

  it.each([
    ["no kind", { slug: "baptism" }, "tier"],
    ["a kind there is not", { tier: "PERSONAL", slug: "personal-a", title: "T" }, "tier"],
    ["no slug", { tier: "sacrament" }, "slug"],
    ["a preset there is not", { tier: "sacrament", slug: "knighthood" }, "slug"],
    ["an order there is not", { tier: "sacrament", slug: "holy-orders-pope" }, "slug"],
    ["an order as a spiritual one", { tier: "spiritual", slug: "holy-orders-priest" }, "slug"],
    ["a preset of the other kind", { tier: "sacrament", slug: "retreat" }, "slug"],
    // Those belong to finished goals.
    ["a goal's slug", { tier: "personal", slug: "goal-x", title: "T" }, "slug"],
    ["a preset's slug as one's own", { tier: "personal", slug: "baptism", title: "T" }, "slug"],
    ["a slug with a space", { tier: "personal", slug: "personal-a b", title: "T" }, "slug"],
    ["no title", { tier: "personal", slug: "personal-a" }, "title"],
    ["a long title", { tier: "personal", slug: "personal-a", title: "t".repeat(201) }, "title"],
    [
      "a long description",
      { tier: "personal", slug: "personal-a", title: "T", description: "d".repeat(4001) },
      "description",
    ],
  ])("refuses %s, naming the field", async (_, body, path) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toContain(path);
    expect(store.milestones).toEqual([]);
  });

  it("lists sacraments, then spiritual, then personal ones, the newest of each first", async () => {
    await post({ tier: "personal", slug: "personal-a", title: "Personal" });
    await post({ tier: "spiritual", slug: "retreat" });
    await post({ tier: "sacrament", slug: "baptism" });
    await post({ tier: "sacrament", slug: "confirmation" });
    await makeGoal({ title: "A goal finished", completed: true });
    const all = await ask("GET", "milestones");
    expect(titles(all)).toEqual([
      "Confirmation",
      "Baptism",
      "Spiritual Retreat",
      "A goal finished",
      "Personal",
    ]);
    expect(all.body.page).toEqual({ number: 1, size: 50, total: 5, count: 1 });
    const second = await ask("GET", "milestones?page=2&pageSize=2");
    expect(titles(second)).toEqual(["Spiritual Retreat", "A goal finished"]);
    expect(second.body.page).toEqual({ number: 2, size: 2, total: 5, count: 3 });
  });

  it("removes one, says 204 again, and it can be recorded anew", async () => {
    const { milestone } = (await post({ tier: "sacrament", slug: "baptism" })).body;
    for (let i = 0; i < 2; i++) {
      expect((await ask("DELETE", `milestones/${milestone.id}`)).status).toBe(204);
    }
    expect((await ask("GET", "milestones")).body.items).toEqual([]);
    expect((await post({ tier: "sacrament", slug: "baptism" })).status).toBe(201);
  });
});
