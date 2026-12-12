/**
 * Goals in the app API (docs/api-v1.md §7.11): the goal as an app reads it, what it sends,
 * and the answer to a change that was turned down.
 */
import { z } from "zod";

import { calendarDate } from "@/lib/data/calendar-date";
import { clientId, goalDescription, goalSteps, goalTitle, stepLabel } from "@/lib/data/goal-fields";
import type { GoalWithSteps } from "@/lib/data/goals";
import { versionTime } from "@/lib/data/versions";

import { notFound, V1Error, zPage, zPageSize } from "./http";
import { idTaken } from "./ids";

export function presentStep(step: GoalWithSteps["checklist"][number]) {
  return { id: step.id, label: step.label, isCompleted: step.isCompleted };
}

/**
 * `Goal` as the apps read it. Whether an active goal is overdue is for the app to work out
 * from its due date and the phone's own day. `updatedAt` is the newest of the goal's and its
 * steps', since ticking a step does not touch the goal's own.
 */
export function presentGoal(goal: GoalWithSteps) {
  const changed = Math.max(...[goal, ...goal.checklist].map((row) => row.updatedAt.getTime()));
  return {
    id: goal.id,
    title: goal.title,
    description: goal.description || null,
    status:
      goal.status === "COMPLETED"
        ? "completed"
        : goal.status === "ARCHIVED"
          ? "archived"
          : "active",
    dueDate: goal.dueDate?.toISOString().slice(0, 10) ?? null,
    completedAt: goal.completedAt?.toISOString() ?? null,
    checklist: goal.checklist.map(presentStep),
    createdAt: goal.createdAt.toISOString(),
    updatedAt: new Date(changed).toISOString(),
  };
}

export const GOALS_QUERY = z.object({
  list: z
    .enum(["current", "completed"], { message: "Expected current or completed." })
    .optional()
    .default("current"),
  page: zPage.optional().default(1),
  pageSize: zPageSize(50, 100).optional().default(50),
});

const trueOrFalse = z.boolean({ message: "Expected true or false." });

export const GOAL_CREATE = z.object({
  id: clientId.optional(),
  title: goalTitle,
  description: goalDescription.optional(),
  dueDate: calendarDate.nullish(),
  checklist: goalSteps.optional(),
  completed: trueOrFalse.optional().default(false),
});

/** Never the status: finishing, archiving and restoring have their own endpoints. */
export const GOAL_PATCH = z
  .object({
    title: goalTitle.optional(),
    description: goalDescription.optional(),
    dueDate: calendarDate.nullish(),
    /** The `updatedAt` of the version it was made on: a newer one is then never overwritten. */
    baseUpdatedAt: versionTime.optional(),
  })
  .refine((v) => v.title !== undefined || v.description !== undefined || v.dueDate !== undefined, {
    message: "Send at least one of title, description and dueDate.",
  });

export const STEP_CREATE = z.object({ id: clientId.optional(), label: stepLabel });

export const STEP_PATCH = z
  .object({ label: stepLabel.optional(), isCompleted: trueOrFalse.optional() })
  .refine((v) => v.label !== undefined || v.isCompleted !== undefined, {
    message: "Send at least one of label and isCompleted.",
  });

export const NO_GOAL = "No goal of yours has this id.";

/** A change the data layer turned down. Another member's goal is as unknown as none. */
export function goalRefusal(
  reason: "not_found" | "forbidden" | "completed" | "id_taken",
  missing = NO_GOAL,
): V1Error {
  if (reason === "id_taken") return idTaken();
  if (reason === "completed") {
    return new V1Error("conflict", "This goal is finished. It can be deleted, but not changed.", {
      reason: "completed",
    });
  }
  return notFound(missing);
}
