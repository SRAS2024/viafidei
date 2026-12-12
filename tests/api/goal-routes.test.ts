/**
 * The website's own goals and milestones routes: what the pages send and what they read
 * back. The rules are the app API's (tests/api-v1/goals-and-milestones.test.ts), since both
 * go through the same functions; here are the website's own shapes, and the things its
 * pages could not do before: clear a description or a date, bring an archived goal back,
 * and send a form again after a lost answer. The database is an in-memory one.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({ prisma: (await import("../helpers/goals-store")).prisma }));
vi.mock("@/lib/db/client", async () => ({
  prisma: (await import("../helpers/goals-store")).prisma,
}));
const requireUser = vi.fn();
vi.mock("@/lib/auth", () => ({ requireUser: () => requireUser() }));
const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});
vi.mock("@/lib/legal/acceptance", () => ({
  agreementStatusFor: async () => ({ required: false }),
}));

import { NextRequest } from "next/server";

import { POST as archive } from "@/app/api/goals/[id]/archive/route";
import {
  DELETE as stepDelete,
  PATCH as stepPatch,
} from "@/app/api/goals/[id]/checklist/[itemId]/route";
import { POST as reorder } from "@/app/api/goals/[id]/checklist/reorder/route";
import { POST as stepPost } from "@/app/api/goals/[id]/checklist/route";
import { POST as complete } from "@/app/api/goals/[id]/complete/route";
import { POST as restore } from "@/app/api/goals/[id]/restore/route";
import {
  DELETE as goalDelete,
  GET as goalGet,
  PATCH as goalPatch,
} from "@/app/api/goals/[id]/route";
import { POST as fromTemplate } from "@/app/api/goals/from-template/route";
import { GET as goalsList, POST as goalPost } from "@/app/api/goals/route";
import { DELETE as milestoneDelete } from "@/app/api/milestones/[id]/route";
import { GET as milestonesList, POST as milestonePost } from "@/app/api/milestones/route";
import { makeClientId } from "@/lib/content-shared/client-id";
import { GOAL_TEMPLATES } from "@/lib/data/goal-templates";
import { resetStore, store } from "../helpers/goals-store";

type Route = (
  req: NextRequest,
  params: { params: Promise<{ id: string; itemId: string }> },
) => Promise<Response>;

/** One request to a route, as the page sends it. */
async function send(route: Route, ids: { id?: string; itemId?: string } = {}, body?: object) {
  const req = new NextRequest("http://localhost/api/goals", {
    method: body ? "POST" : "DELETE",
    ...(body
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  const res = await route(req, { params: Promise.resolve({ id: "", itemId: "", ...ids }) });
  return { status: res.status, body: (await res.json()) as any };
}

async function makeGoal(fields: object = {}) {
  const made = await send(goalPost, {}, { title: "Pray daily", ...fields });
  expect(made.status, JSON.stringify(made.body)).toBe(200);
  return made.body.goal;
}

beforeEach(() => {
  resetStore();
  requireUser.mockReset().mockResolvedValue({ id: "u1" });
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("the website's goals", () => {
  it("makes one goal of a form sent again, finished or not", async () => {
    for (const completed of [false, true]) {
      resetStore();
      const form = { id: makeClientId(), title: "Pray daily", completed };
      const first = await send(goalPost, {}, form);
      const second = await send(goalPost, {}, form);
      expect([first.status, second.status]).toEqual([200, 200]);
      expect(second.body).toEqual(first.body);
      expect(first.body.goal).toMatchObject({
        id: form.id,
        status: completed ? "COMPLETED" : "ACTIVE",
      });
      expect(store.goals).toHaveLength(1);
      expect(store.milestones).toHaveLength(completed ? 1 : 0);
    }
  });

  it("changes a description and a date, and clears them", async () => {
    const goal = await makeGoal({ description: "Why", dueDate: "2026-12-25T00:00:00.000Z" });
    const patch = (body: object) => send(goalPatch, goal, body);
    expect((await patch({ title: "New" })).body.goal).toMatchObject({
      title: "New",
      description: "Why",
      dueDate: "2026-12-25T00:00:00.000Z",
    });
    expect((await patch({ dueDate: "2027-01-06T00:00:00.000Z" })).body.goal.dueDate).toBe(
      "2027-01-06T00:00:00.000Z",
    );
    expect((await patch({ description: null })).body.goal.description).toBeNull();
    expect((await patch({ description: "Again" })).body.goal.description).toBe("Again");
    expect((await patch({ description: " " })).body.goal.description).toBeNull();
    const cleared = await patch({ dueDate: null });
    expect(cleared.body.goal).toMatchObject({ title: "New", description: null, dueDate: null });
    // A goal is finished by its own route, which gives it its day and its milestone.
    expect((await patch({ status: "COMPLETED" })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
    expect(store.goals[0]!.status).toBe("ACTIVE");
  });

  it("archives a goal and brings it back", async () => {
    const goal = await makeGoal();
    expect((await send(archive, goal, {})).body.goal.status).toBe("ARCHIVED");
    const list = await goalsList(new NextRequest("http://localhost/api/goals?status=ARCHIVED"));
    expect((await list.json()).goals).toHaveLength(1);
    expect((await send(restore, goal, {})).body.goal.status).toBe("ACTIVE");
    expect((await send(restore, goal, {})).body.goal.status).toBe("ACTIVE");
  });

  it("finishes a goal once, and after that only deletes it", async () => {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const step = { id: goal.id, itemId: goal.checklist[0].id };
    const done = await send(complete, goal, {});
    expect(done.body.goal.status).toBe("COMPLETED");
    expect(done.body.milestone).toMatchObject({ slug: `goal-${goal.id}`, tier: "PERSONAL" });
    expect((await send(complete, goal, {})).body).toEqual(done.body);
    for (const [route, ids, body] of [
      [goalPatch, goal, { title: "New" }],
      [archive, goal, {}],
      [restore, goal, {}],
      [stepPost, goal, { label: "Pray" }],
      [stepPatch, step, { isCompleted: true }],
      [reorder, goal, { itemIds: [step.itemId] }],
    ] as [Route, object, object][]) {
      const res = await send(route, ids, body);
      expect(res).toMatchObject({ status: 409, body: { error: "conflict", message: "completed" } });
    }
    expect((await send(goalDelete, goal)).status).toBe(200);
    expect((await send(goalDelete, goal)).status).toBe(404);
    expect(store.milestones).toHaveLength(1);
  });

  it("adds, ticks, rewords, orders and removes a goal's steps", async () => {
    const goal = await makeGoal({ checklist: [{ label: "a" }, { label: "b" }] });
    const form = { id: makeClientId(), label: "c" };
    const added = await send(stepPost, goal, form);
    expect(added.body.item).toMatchObject({ ...form, isCompleted: false });
    expect((await send(stepPost, goal, form)).body).toEqual(added.body);
    const [a, b] = goal.checklist.map((s: { id: string }) => s.id);
    const step = { id: goal.id, itemId: a };
    const changed = await send(stepPatch, step, { label: "A", isCompleted: true });
    expect(changed.body.item).toMatchObject({ id: a, label: "A", isCompleted: true });
    expect((await send(stepPatch, step, {})).status).toBe(400);
    expect((await send(reorder, goal, { itemIds: [b, a] })).status).toBe(200);
    expect((await send(stepDelete, { id: goal.id, itemId: b })).status).toBe(200);
    const left = (await send(goalGet, goal)).body.goal.checklist;
    // Those asked for come first, then the one the request did not name.
    expect(left.map((s: { label: string }) => s.label)).toEqual(["A", "c"]);
  });

  it("starts a goal from a template, under its title or the reader's own", async () => {
    const { slug: templateSlug, title, checklist } = GOAL_TEMPLATES[0]!;
    const made = await send(fromTemplate, {}, { templateSlug });
    expect(made.body.goal).toMatchObject({ title, templateSlug });
    expect(made.body.goal.checklist).toHaveLength(checklist.length);
    const own = await send(fromTemplate, {}, { templateSlug, titleOverride: " Mine " });
    expect(own.body.goal.title).toBe("Mine");
    expect((await send(fromTemplate, {}, { templateSlug: "nothing" })).status).toBe(404);
  });
});

describe("the website's milestones", () => {
  it("records one once, and removes it", async () => {
    const form = { tier: "SACRAMENT", slug: "baptism", title: "Baptism" };
    const first = await send(milestonePost, {}, form);
    expect(first.body.milestone).toMatchObject({ ...form, description: null });
    expect(await send(milestonePost, {}, form)).toMatchObject({
      status: 409,
      body: { error: "conflict", message: "duplicate" },
    });
    const list = await milestonesList(new NextRequest("http://localhost/api/milestones"));
    expect((await list.json()).milestones).toHaveLength(1);
    expect((await send(milestoneDelete, first.body.milestone)).status).toBe(200);
    expect((await send(milestoneDelete, first.body.milestone)).status).toBe(404);
  });
});

describe("who may ask, how often, and for what", () => {
  /** Every change to a goal, a step and a milestone of the member's. */
  async function everyChange() {
    const goal = await makeGoal({ checklist: [{ label: "Kneel" }] });
    const ids = { id: goal.id, itemId: goal.checklist[0].id };
    const { milestone } = (
      await send(milestonePost, {}, { tier: "PERSONAL", slug: "p", title: "P" })
    ).body;
    return [
      [goalPatch, ids, { title: "New" }],
      [complete, ids, {}],
      [archive, ids, {}],
      [restore, ids, {}],
      [stepPost, ids, { label: "Pray" }],
      [stepPatch, ids, { isCompleted: true }],
      [stepDelete, ids],
      [reorder, ids, { itemIds: [ids.itemId] }],
      [goalDelete, ids],
      [milestoneDelete, milestone],
    ] as [Route, { id: string; itemId?: string }, object?][];
  }

  it("says not found for an id that is nobody's, even one the database refuses", async () => {
    const changes = await everyChange();
    const read: (typeof changes)[number] = [goalGet, changes[0]![1]];
    const before = JSON.stringify(store);
    for (const id of ["nothing", "x".repeat(101), "a\0b"]) {
      for (const [route, ids, body] of [read, ...changes]) {
        expect((await send(route, { ...ids, id }, body)).status).toBe(404);
        if (route !== stepPatch && route !== stepDelete) continue;
        expect((await send(route, { ...ids, itemId: id }, body)).status).toBe(404);
      }
    }
    expect(JSON.stringify(store)).toBe(before);
  });

  it("refuses the name of a milestone or a template that the database cannot keep", async () => {
    for (const name of ["", "a\0b", "a b", "é", "x".repeat(121)]) {
      const milestone = { tier: "PERSONAL", slug: name, title: "P" };
      expect((await send(milestonePost, {}, milestone)).status).toBe(400);
      expect((await send(goalPost, {}, { title: "G", templateSlug: name })).status).toBe(400);
      expect((await send(fromTemplate, {}, { templateSlug: name })).status).not.toBe(500);
    }
    expect(store.goals).toHaveLength(0);
    expect(store.milestones).toHaveLength(0);
  });

  it("turns away a visitor, another member and a member who asks too often", async () => {
    const writes = await everyChange();
    const before = JSON.stringify(store);
    for (const [who, limited, status] of [
      [null, false, 401],
      [{ id: "u2" }, false, 403],
      [{ id: "u1" }, true, 429],
    ] as const) {
      requireUser.mockResolvedValue(who);
      rateLimit.mockResolvedValue({ ok: !limited });
      for (const [route, params, body] of writes) {
        expect((await send(route, params, body)).status).toBe(status);
      }
    }
    expect(JSON.stringify(store)).toBe(before);
  });
});
