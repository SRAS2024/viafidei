import { goalFrom, type Goal, type GoalList } from "@/goals/model";
import { getApiClient } from "./index";
import { ApiError, isAgreementHold } from "./errors";
import type { ApiClient } from "./client";

/** Reading a list ends here (10,000 goals), should the server never say which page is the last. */
const MOST_PAGES = 100;

/** A new goal as it is sent: `id` is the app's own (src/api/ids.ts), so a repeat finds the first. */
export type NewGoal = { id: string } & Pick<Goal, "title" | "description" | "dueDate">;

/** A goal that was made or finished, and the milestone a finished one has (null without one). */
export type GoalAnswer = { goal: Goal; milestoneId: string | null };

/**
 * The member's goals (docs/api-v1.md §7.11): the same goals the website keeps. Bearer calls,
 * never cached by the client (the app keeps its own copy, src/store/goals.ts, and clears it when
 * the account goes). Every write can be sent twice without harm: the two creates carry an id the
 * app made, and the others say what is to be true.
 */
export class GoalsApi {
  constructor(private readonly client: Pick<ApiClient, "send">) {}

  /**
   * One of the two lists, whole, in the server's order: "current" is in progress and archived,
   * latest change first; "completed" is latest finished first.
   */
  async list(list: GoalList): Promise<Goal[]> {
    const all = new Map<string, Goal>();
    for (let page = 1; page <= MOST_PAGES; page++) {
      const res = await this.client.send<{ items?: unknown[]; page?: { count?: number } }>(
        "GET",
        `/me/goals?list=${list}&page=${page}&pageSize=100`,
        undefined,
        { auth: true },
      );
      const items = Array.isArray(res?.items) ? res.items : [];
      // A goal made or finished while the pages are read moves the rest along: each is kept once.
      for (const goal of items.map(goalFrom)) if (goal && !all.has(goal.id)) all.set(goal.id, goal);
      const pages = res?.page?.count;
      if (!(pages != null ? page < pages : items.length >= 100)) break;
    }
    return [...all.values()];
  }

  async get(id: string): Promise<Goal> {
    return goalOf(await this.send("GET", path(id)));
  }

  /** Makes a goal; `completed` finishes it at once (the website's Already Completed). */
  async create(goal: NewGoal, completed: boolean): Promise<GoalAnswer> {
    return answerOf(
      await this.send("POST", "/me/goals", {
        id: goal.id,
        title: goal.title,
        ...(goal.description ? { description: goal.description } : {}),
        ...(goal.dueDate ? { dueDate: goal.dueDate } : {}),
        ...(completed ? { completed: true } : {}),
      }),
    );
  }

  /** Changes only what is given; a null description or due date removes it. */
  async update(
    id: string,
    changes: Partial<Pick<Goal, "title" | "description" | "dueDate">>,
  ): Promise<Goal> {
    return goalOf(await this.send("PATCH", path(id), changes));
  }

  /** Finishes the goal: it becomes a milestone too, and cannot be taken back. */
  async complete(id: string): Promise<GoalAnswer> {
    return answerOf(await this.send("POST", `${path(id)}/complete`));
  }

  async archive(id: string): Promise<Goal> {
    return goalOf(await this.send("POST", `${path(id)}/archive`));
  }

  async restore(id: string): Promise<Goal> {
    return goalOf(await this.send("POST", `${path(id)}/restore`));
  }

  /** A goal that is already gone answers the same (204). */
  async remove(id: string): Promise<void> {
    await this.send("DELETE", path(id));
  }

  async addStep(goalId: string, step: { id: string; label: string }): Promise<Goal> {
    return goalOf(
      await this.send("POST", `${path(goalId)}/checklist`, { id: step.id, label: step.label }),
    );
  }

  async updateStep(
    goalId: string,
    stepId: string,
    changes: { label?: string; isCompleted?: boolean },
  ): Promise<Goal> {
    return goalOf(await this.send("PATCH", stepPath(goalId, stepId), changes));
  }

  /** A step that is already gone answers the same (204). */
  async removeStep(goalId: string, stepId: string): Promise<void> {
    await this.send("DELETE", stepPath(goalId, stepId));
  }

  /** The milestone a goal made by a lost request left behind (src/goals/actions.ts). */
  async removeMilestone(id: string): Promise<void> {
    await this.send("DELETE", `/me/milestones/${encodeURIComponent(id)}`);
  }

  private send(method: "GET" | "POST" | "PATCH" | "DELETE", to: string, body?: unknown) {
    return this.client.send<unknown>(method, to, body, { auth: true });
  }
}

const path = (id: string) => `/me/goals/${encodeURIComponent(id)}`;
const stepPath = (goalId: string, stepId: string) =>
  `${path(goalId)}/checklist/${encodeURIComponent(stepId)}`;

function goalOf(res: unknown): Goal {
  const goal = goalFrom((res as { goal?: unknown } | null)?.goal);
  if (!goal) throw new ApiError("server_error", 500);
  return goal;
}

function answerOf(res: unknown): GoalAnswer {
  const milestone = (res as { milestone?: { id?: unknown } | null } | null)?.milestone;
  return {
    goal: goalOf(res),
    milestoneId: typeof milestone?.id === "string" ? milestone.id : null,
  };
}

let api: GoalsApi | null = null;

export function getGoalsApi(): GoalsApi {
  api ??= new GoalsApi(getApiClient());
  return api;
}

/** Why a goals call did not work, in the few ways the pages tell apart. */
export type GoalFailure =
  | "offline"
  /** The server has no goals for the app yet (an older one). */
  | "unavailable"
  /** This goal, or this step, is no longer there. */
  | "missing"
  /** The goal was finished elsewhere: it cannot be changed. */
  | "completed"
  /** The id the app made is another row's: a new one is made. */
  | "id_taken"
  | "rate_limited"
  | "invalid"
  | "agreement"
  | "server";

/**
 * Pure and tested: the failure as the pages say it. `route` is true for the calls to the goals
 * route itself (a list and a new goal): a 404 there means the server has no goals yet; a 404 for
 * one goal's address means that goal, or its step, is gone.
 */
export function goalFailure(e: unknown, route: boolean): GoalFailure {
  if (!(e instanceof ApiError)) return "server";
  if (e.code === "offline") return "offline";
  switch (e.status) {
    case 404:
      return route ? "unavailable" : "missing";
    case 409:
      return e.reason === "completed" || e.reason === "id_taken" ? e.reason : "server";
    case 429:
      return "rate_limited";
    case 400:
    case 413:
      return "invalid";
    case 403:
      return isAgreementHold(e) ? "agreement" : "server";
    default:
      return "server";
  }
}
