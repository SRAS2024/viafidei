import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock, runMemberTransactions } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import { archiveGoal, completeGoal, restoreGoal, updateGoal } from "@/lib/data/goals";

const updatedAt = new Date("2026-05-01T09:00:00.000Z");
const CHECKLIST = [
  { id: "i1", goalId: "g1", label: "Step one", isCompleted: true, sortOrder: 0, updatedAt },
  { id: "i2", goalId: "g1", label: "Step two", isCompleted: true, sortOrder: 1, updatedAt },
];

/** The goal as the database holds it. The transaction runs on the same mock. */
function given(goal: object = {}) {
  const row = {
    id: "g1",
    userId: "user-A",
    title: "Rosary novena",
    description: "9 days",
    status: "ACTIVE",
    completedAt: null as Date | null,
    updatedAt,
    checklist: CHECKLIST,
    ...goal,
  };
  prismaMock.goal.findUnique.mockResolvedValue(row);
  prismaMock.goal.findFirst.mockResolvedValue(row);
  prismaMock.goal.update.mockImplementation(async ({ data }: { data: object }) => ({
    ...row,
    ...data,
  }));
  return row;
}

beforeEach(() => {
  resetPrismaMock();
  runMemberTransactions();
  prismaMock.milestone.findUnique.mockResolvedValue(null);
  prismaMock.milestone.create.mockImplementation(async ({ data }: { data: object }) => ({
    id: "m1",
    ...data,
  }));
});

describe("completeGoal — history preservation + milestone uniqueness", () => {
  it("preserves the existing checklist when marking a goal COMPLETED", async () => {
    given();
    const result = await completeGoal("user-A", "g1");
    if (!result.ok) throw new Error(result.reason);
    // Checklist entries (history) are still present on the returned goal.
    expect(result.goal.checklist).toEqual(CHECKLIST);
    expect(result.goal.completedAt).toBeInstanceOf(Date);
    // Status flipped to COMPLETED, not deleted.
    expect(result.goal.status).toBe("COMPLETED");
  });

  it("records one personal milestone, under the one slug this goal can have", async () => {
    given();
    const result = await completeGoal("user-A", "g1");
    expect(result).toMatchObject({ ok: true, milestone: { id: "m1", slug: "goal-g1" } });
    expect(prismaMock.milestone.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.milestone.create).toHaveBeenCalledWith({
      data: {
        userId: "user-A",
        goalId: "g1",
        tier: "PERSONAL",
        slug: "goal-g1",
        title: "Rosary novena",
        description: "9 days",
      },
    });
    // The lookup is keyed on the composite (userId, slug) unique key.
    expect(prismaMock.milestone.findUnique).toHaveBeenCalledWith({
      where: { userId_slug: { userId: "user-A", slug: "goal-g1" } },
    });
  });

  it("changes nothing when the goal is finished already: the same day, the same milestone", async () => {
    const completedAt = new Date("2026-05-01T10:00:00.000Z");
    const goal = given({ status: "COMPLETED", completedAt });
    const milestone = { id: "m-existing", goalId: "g1", slug: "goal-g1" };
    prismaMock.milestone.findUnique.mockResolvedValue(milestone);
    expect(await completeGoal("user-A", "g1")).toEqual({ ok: true, goal, milestone });
    expect(prismaMock.goal.update).not.toHaveBeenCalled();
    expect(prismaMock.milestone.create).not.toHaveBeenCalled();
  });

  it("leaves a milestone the member has removed removed", async () => {
    const goal = given({ status: "COMPLETED", completedAt: new Date() });
    expect(await completeGoal("user-A", "g1")).toEqual({ ok: true, goal, milestone: null });
    expect(prismaMock.milestone.create).not.toHaveBeenCalled();
  });

  it("makes no second milestone for a goal that has one from an earlier finish", async () => {
    given();
    const milestone = { id: "m-existing", goalId: "g1", slug: "goal-g1" };
    prismaMock.milestone.findUnique.mockResolvedValue(milestone);
    expect(await completeGoal("user-A", "g1")).toMatchObject({
      ok: true,
      goal: { status: "COMPLETED" },
      milestone,
    });
    expect(prismaMock.milestone.create).not.toHaveBeenCalled();
  });

  it("skips milestone creation when promote=false", async () => {
    given();
    const result = await completeGoal("user-A", "g1", false);
    expect(result).toMatchObject({ ok: true, milestone: null });
    expect(prismaMock.milestone.create).not.toHaveBeenCalled();
    expect(prismaMock.milestone.findUnique).not.toHaveBeenCalled();
  });

  it("returns forbidden without touching the goal when the caller does not own it", async () => {
    given({ userId: "user-B" });
    expect(await completeGoal("user-A", "g1")).toEqual({ ok: false, reason: "forbidden" });
    // Critical: no transaction should have been opened.
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("finds nothing when the goal was deleted while it waited its turn", async () => {
    given();
    prismaMock.goal.findFirst.mockResolvedValue(null);
    expect(await completeGoal("user-A", "g1")).toEqual({ ok: false, reason: "not_found" });
    expect(prismaMock.goal.update).not.toHaveBeenCalled();
  });
});

describe("a finished goal is a record", () => {
  it.each([
    ["changed", () => updateGoal("user-A", "g1", { title: "Another" })],
    ["archived", () => archiveGoal("user-A", "g1")],
    ["restored", () => restoreGoal("user-A", "g1")],
  ])("cannot be %s", async (_, change) => {
    given({ status: "COMPLETED", completedAt: new Date() });
    expect(await change()).toEqual({ ok: false, reason: "completed" });
    expect(prismaMock.goal.update).not.toHaveBeenCalled();
  });
});

describe("putting a goal away and bringing it back", () => {
  it("restores an archived goal to the active ones, without a date of finishing", async () => {
    given({ status: "ARCHIVED" });
    expect(await restoreGoal("user-A", "g1")).toMatchObject({
      ok: true,
      goal: { status: "ACTIVE", completedAt: null },
    });
  });

  it.each([
    ["archiveGoal", archiveGoal, "ARCHIVED"],
    ["restoreGoal", restoreGoal, "ACTIVE"],
    // A goal past its date was once stored so: it is among the active ones already.
    ["restoreGoal", restoreGoal, "OVERDUE"],
  ] as const)("%s changes nothing when there is nothing to change", async (_, change, status) => {
    const goal = given({ status });
    expect(await change("user-A", "g1")).toEqual({ ok: true, goal });
    expect(prismaMock.goal.update).not.toHaveBeenCalled();
  });
});
