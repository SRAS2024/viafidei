import type { GoalStatus, Prisma } from "@prisma/client";

import { prisma } from "../db/client";
import { isUniqueViolation } from "../db/errors";
import { accountGone, withMember } from "../db/member";
import { couldBeId } from "../db/row-id";
import { getGoalTemplate } from "./goal-templates";
import { changedAt, isNewer } from "./versions";

const GOAL_INCLUDE = { checklist: { orderBy: { sortOrder: "asc" as const } } };

export type GoalWithSteps = Prisma.GoalGetPayload<{ include: { checklist: true } }>;

/** Why one goal could not be read. */
type NoGoal = { ok: false; reason: "not_found" | "forbidden" };

/** A finished goal is a record: it can be deleted, but not changed, archived or reopened. */
const FINISHED = { ok: false as const, reason: "completed" as const };

/** The id sent for a new row already names one that is not this member's, or not this goal's. */
const ID_TAKEN = { ok: false as const, reason: "id_taken" as const };

/** The goals a member is working on, with those put away: what was changed last comes first. */
export const CURRENT_GOALS = {
  where: { status: { in: ["ACTIVE", "OVERDUE", "ARCHIVED"] } },
  orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
} satisfies { where: Prisma.GoalWhereInput; orderBy: Prisma.GoalOrderByWithRelationInput[] };

/** The goals a member has finished, the latest first; one kept without its date comes last. */
export const COMPLETED_GOALS = {
  where: { status: "COMPLETED" },
  orderBy: [{ completedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
} satisfies { where: Prisma.GoalWhereInput; orderBy: Prisma.GoalOrderByWithRelationInput[] };

export function listGoals(userId: string, status?: GoalStatus) {
  return prisma.goal.findMany({
    where: { userId, ...(status ? { status } : {}) },
    include: GOAL_INCLUDE,
    orderBy: [{ status: "asc" }, { dueDate: "asc" }, { updatedAt: "desc" }, { id: "desc" }],
  });
}

/** One page of the current or the finished goals, and how many there are of each kind. */
export async function pageOfGoals(
  userId: string,
  list: "current" | "completed",
  page: { take: number; skip: number },
) {
  const { where, orderBy } = list === "completed" ? COMPLETED_GOALS : CURRENT_GOALS;
  const [goals, groups] = await Promise.all([
    prisma.goal.findMany({
      where: { userId, ...where },
      orderBy,
      take: page.take,
      skip: page.skip,
      include: GOAL_INCLUDE,
    }),
    prisma.goal.groupBy({ by: ["status"], where: { userId }, _count: { _all: true } }),
  ]);
  const count = (...statuses: GoalStatus[]) =>
    groups.reduce((sum, g) => sum + (statuses.includes(g.status) ? g._count._all : 0), 0);
  const counts = {
    active: count("ACTIVE", "OVERDUE"),
    archived: count("ARCHIVED"),
    completed: count("COMPLETED"),
  };
  return {
    goals,
    counts,
    total: list === "completed" ? counts.completed : counts.active + counts.archived,
  };
}

export async function getGoal(userId: string, goalId: string) {
  const goal = couldBeId(goalId)
    ? await prisma.goal.findUnique({ where: { id: goalId }, include: GOAL_INCLUDE })
    : null;
  if (!goal) return { ok: false as const, reason: "not_found" as const };
  if (goal.userId !== userId) return { ok: false as const, reason: "forbidden" as const };
  return { ok: true as const, goal };
}

/**
 * Change one of the member's goals while no other request can. Those that cross (a double
 * press, an app trying again after a lost answer, a phone and a browser open at once) wait
 * their turn on the goal's row, and each reads what the one before it left: so a goal is
 * finished once, two steps never take the same place, and a goal deleted a moment ago is
 * simply not found. The member's row comes before the goal's (db/member.ts).
 */
async function changeGoal<T>(
  userId: string,
  goalId: string,
  change: (tx: Prisma.TransactionClient, goal: GoalWithSteps) => Promise<T>,
): Promise<T | NoGoal> {
  const lookup = await getGoal(userId, goalId);
  if (!lookup.ok) return lookup;
  return withMember(userId, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Goal" WHERE "id" = ${goalId} FOR UPDATE`;
    const goal = await tx.goal.findFirst({
      where: { id: goalId, userId },
      include: GOAL_INCLUDE,
    });
    if (!goal) return { ok: false as const, reason: "not_found" as const };
    return change(tx, goal);
  });
}

/**
 * A new goal. With an `id` made by whoever asks (once per form), a request sent again
 * because its answer was lost makes nothing new: the answer is the goal as it stands, with
 * `created` false.
 */
export async function createGoal(input: {
  userId: string;
  id?: string;
  title: string;
  description?: string | null;
  dueDate?: Date | null;
  templateSlug?: string | null;
  checklist?: { label: string }[];
}) {
  // When a templateSlug is supplied without a custom checklist (or with an
  // empty one) we look the template up and pre-fill the checklist, due date,
  // and description from it. Callers can still override any of these by
  // passing their own values.
  let description = input.description ?? null;
  let dueDate = input.dueDate ?? null;
  let checklist = input.checklist;
  if (input.templateSlug) {
    const template = getGoalTemplate(input.templateSlug);
    if (template) {
      if (!checklist || checklist.length === 0) {
        checklist = template.checklist.map((label) => ({ label }));
      }
      if (!dueDate && template.defaultDurationDays) {
        dueDate = new Date(Date.now() + template.defaultDurationDays * 24 * 60 * 60 * 1000);
      }
      if (!description) {
        description = template.description;
      }
    }
  }

  /** The goal this id already names, or null when it names none. */
  const madeBefore = async (id: string) => {
    const lookup = await getGoal(input.userId, id);
    if (lookup.ok) return { ok: true as const, goal: lookup.goal, created: false };
    return lookup.reason === "forbidden" ? ID_TAKEN : null;
  };

  if (input.id) {
    const before = await madeBefore(input.id);
    if (before) return before;
  }
  const steps = (checklist ?? []).map(({ label }, sortOrder) => ({ label, sortOrder }));
  try {
    const goal = await prisma.goal
      .create({
        data: {
          ...(input.id ? { id: input.id } : {}),
          userId: input.userId,
          title: input.title,
          description,
          dueDate,
          templateSlug: input.templateSlug ?? null,
          // All the steps in one statement, however many there are.
          checklist: steps.length > 0 ? { createMany: { data: steps } } : undefined,
        },
        include: GOAL_INCLUDE,
      })
      .catch(accountGone);
    return { ok: true as const, goal, created: true };
  } catch (error) {
    if (!input.id || !isUniqueViolation(error)) throw error;
    // The same request arrived twice at once, and the other one was first.
    return (await madeBefore(input.id)) ?? ID_TAKEN;
  }
}

/**
 * The time of a change to the goal itself. Both APIs show a goal with the latest time of its
 * own and its steps', and a change made after that is always a newer version (versions.ts).
 */
const goalChangedAt = (goal: GoalWithSteps) => changedAt(goal, ...goal.checklist);

type GoalPatch = { title?: string; description?: string | null; dueDate?: Date | null };

const dayOf = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

/** Whether the goal is already as a change would have it. A due date is a day, with no time. */
function isAlready(goal: GoalWithSteps, { title, description, dueDate }: GoalPatch): boolean {
  return (
    (title === undefined || title === goal.title) &&
    (description === undefined || (description || null) === (goal.description || null)) &&
    (dueDate === undefined || dayOf(dueDate) === dayOf(goal.dueDate))
  );
}

/**
 * Change a goal's title, description or due date. With `base`, the time of the version the
 * change was made on (versions.ts), newer words are never lost: they are the answer, and
 * nothing is written (`changed_elsewhere`). A step that was ticked since is no newer version
 * of the goal's own words. What is there already is no change, so the same words sent again
 * after an answer that was lost are answered with the goal as it stands.
 */
export function updateGoal(userId: string, goalId: string, patch: GoalPatch, base?: Date) {
  return changeGoal(userId, goalId, async (tx, goal) => {
    if (base && isAlready(goal, patch)) return { ok: true as const, goal };
    if (goal.status === "COMPLETED") return FINISHED;
    if (base && isNewer(goal, base)) {
      return { ok: false as const, reason: "changed_elsewhere" as const, goal };
    }
    const updated = await tx.goal.update({
      where: { id: goal.id },
      data: { ...patch, updatedAt: goalChangedAt(goal) },
      include: GOAL_INCLUDE,
    });
    return { ok: true as const, goal: updated };
  });
}

/** Delete a goal and its steps. Its milestone and its journal entries stay. */
export async function deleteGoal(userId: string, goalId: string) {
  const lookup = await getGoal(userId, goalId);
  if (!lookup.ok) return lookup;
  // deleteMany: of two deletes at once, the second finds nothing and is as done as the first.
  await withMember(userId, (tx) => tx.goal.deleteMany({ where: { id: goalId, userId } }));
  return { ok: true as const };
}

/** Put a goal away, or bring it back. Doing either again changes nothing, not even its date. */
function setArchived(userId: string, goalId: string, archived: boolean) {
  return changeGoal(userId, goalId, async (tx, goal) => {
    if (goal.status === "COMPLETED") return FINISHED;
    if ((goal.status === "ARCHIVED") === archived) return { ok: true as const, goal };
    const updated = await tx.goal.update({
      where: { id: goal.id },
      data: { status: archived ? "ARCHIVED" : "ACTIVE", updatedAt: goalChangedAt(goal) },
      include: GOAL_INCLUDE,
    });
    return { ok: true as const, goal: updated };
  });
}

export const archiveGoal = (userId: string, goalId: string) => setArchived(userId, goalId, true);

export const restoreGoal = (userId: string, goalId: string) => setArchived(userId, goalId, false);

const MILESTONE_TITLE_FALLBACK = "Completed goal";

/** The one slug a finished goal's milestone can have, so that no goal earns two. */
const milestoneSlug = (goalId: string) => `goal-${goalId}`;

/**
 * Finish a goal and record its milestone. Finishing it again changes nothing: it keeps the
 * day it was finished, and a milestone the member has since removed stays removed.
 */
export function completeGoal(userId: string, goalId: string, promote = true) {
  return changeGoal(userId, goalId, async (tx, goal) => {
    const slug = milestoneSlug(goal.id);
    const existing = promote
      ? await tx.milestone.findUnique({ where: { userId_slug: { userId, slug } } })
      : null;
    if (goal.status === "COMPLETED") {
      return { ok: true as const, goal, milestone: existing };
    }
    const updated = await tx.goal.update({
      where: { id: goal.id },
      data: { status: "COMPLETED", completedAt: new Date(), updatedAt: goalChangedAt(goal) },
      include: GOAL_INCLUDE,
    });
    if (!promote || existing) return { ok: true as const, goal: updated, milestone: existing };
    const milestone = await tx.milestone.create({
      data: {
        userId,
        goalId: updated.id,
        tier: "PERSONAL",
        slug,
        title: updated.title || MILESTONE_TITLE_FALLBACK,
        description: updated.description ?? null,
      },
    });
    return { ok: true as const, goal: updated, milestone };
  });
}

export async function markOverdueGoals(now: Date = new Date()) {
  const result = await prisma.goal.updateMany({
    where: {
      status: "ACTIVE",
      dueDate: { lt: now, not: null },
    },
    data: { status: "OVERDUE" },
  });
  return result.count;
}

/** A new step, after the others. `id` as for createGoal: the same id again adds nothing. */
export async function addChecklistItem(userId: string, goalId: string, label: string, id?: string) {
  try {
    return await changeGoal(userId, goalId, async (tx, goal) => {
      const before = id ? goal.checklist.find((step) => step.id === id) : undefined;
      if (before) return { ok: true as const, item: before, goal, created: false };
      if (goal.status === "COMPLETED") return FINISHED;
      const last = goal.checklist.at(-1);
      const item = await tx.goalChecklistItem.create({
        data: { ...(id ? { id } : {}), goalId, label, sortOrder: last ? last.sortOrder + 1 : 0 },
      });
      const checklist = [...goal.checklist, item];
      return { ok: true as const, item, goal: { ...goal, checklist }, created: true };
    });
  } catch (error) {
    // The goal's own steps were looked at while it was held, so the id is another goal's.
    if (id && isUniqueViolation(error)) return ID_TAKEN;
    throw error;
  }
}

export function updateChecklistItem(
  userId: string,
  goalId: string,
  itemId: string,
  patch: { label?: string; isCompleted?: boolean },
) {
  return changeGoal(userId, goalId, async (tx, goal) => {
    if (goal.status === "COMPLETED") return FINISHED;
    if (!goal.checklist.some((step) => step.id === itemId)) {
      return { ok: false as const, reason: "not_found" as const };
    }
    const item = await tx.goalChecklistItem.update({ where: { id: itemId }, data: patch });
    const checklist = goal.checklist.map((step) => (step.id === itemId ? item : step));
    return { ok: true as const, item, goal: { ...goal, checklist } };
  });
}

/** Remove a step, from a finished goal too: taking away what one wrote is never refused. */
export function deleteChecklistItem(userId: string, goalId: string, itemId: string) {
  return changeGoal(userId, goalId, async (tx, goal) => {
    if (!goal.checklist.some((step) => step.id === itemId)) {
      return { ok: false as const, reason: "not_found" as const };
    }
    await tx.goalChecklistItem.delete({ where: { id: itemId } });
    return { ok: true as const };
  });
}
