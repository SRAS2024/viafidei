import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { goalRefused } from "@/lib/http/goal-routes";
import { memberRoute } from "@/lib/http/member-route";
import { calendarDateTime } from "@/lib/data/calendar-date";
import { clientId, goalDescription, goalSteps, goalTitle, slugName } from "@/lib/data/goal-fields";
import { createGoal, completeGoal, listGoals } from "@/lib/data/goals";
import type { GoalStatus } from "@prisma/client";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

const STATUS_VALUES: GoalStatus[] = ["ACTIVE", "COMPLETED", "OVERDUE", "ARCHIVED"];

const createSchema = z.object({
  id: clientId.optional(),
  title: goalTitle,
  description: goalDescription.optional(),
  dueDate: calendarDateTime.nullish(),
  templateSlug: slugName.nullish(),
  checklist: goalSteps.optional(),
  // "Already Completed" path: create the goal then immediately mark it done
  // (and award its milestone) for users who finished it before using the app.
  completed: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");
  const url = new URL(req.url);
  const statusParam = url.searchParams.get("status");
  const status = STATUS_VALUES.includes(statusParam as GoalStatus)
    ? (statusParam as GoalStatus)
    : undefined;
  const goals = await listGoals(user.id, status);
  return jsonOk({ goals });
}

export const POST = memberRoute(async (req: NextRequest) => {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);
  const needsAgreement = await agreementWriteRefusal(req, user.id);
  if (needsAgreement) return needsAgreement;

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = createSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const made = await createGoal({
    userId: user.id,
    id: parsed.data.id,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    dueDate: parsed.data.dueDate ?? null,
    templateSlug: parsed.data.templateSlug ?? null,
    checklist: parsed.data.checklist,
  });
  if (!made.ok) return goalRefused(made.reason);

  // "Already Completed": mark it done now and award the milestone, so a goal
  // the user finished before joining still earns its badge.
  if (parsed.data.completed) {
    const done = await completeGoal(user.id, made.goal.id);
    if (!done.ok) return goalRefused(done.reason);
    return jsonOk({ goal: done.goal, milestone: done.milestone });
  }

  return jsonOk({ goal: made.goal });
});
