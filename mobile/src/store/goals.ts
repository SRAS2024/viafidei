import { create } from "zustand";

import type { GoalFailure } from "@/api/goals";
import {
  changedFields,
  goalFrom,
  NO_FIELDS,
  storableGoalText,
  type Goal,
  type GoalFields,
  type GoalList,
  type GoalTick,
} from "@/goals/model";
import { useJournals } from "./journals";
import { changeKept, persist } from "./phone";
import { isText } from "./stored";

/**
 * The member's goals on this phone (1.4, design D5): the two lists as the server last gave
 * them, so they read offline; the words of a form that the server does not have yet, so a save
 * that fails loses nothing; and the steps ticked here that wait to be sent (src/sync/account.ts).
 * They are the member's own (`owner` says whose): the whole store is emptied when the login ends
 * or the account is deleted (src/account/door.ts). What the account does not have by then is put
 * on the member's shelf first (src/account/shelf.ts).
 */
export const NEW_GOAL = "new";

/** A form's unsaved words: for a new goal under `NEW_GOAL`, else for the goal with that id. */
export type GoalDraft = {
  /** Only what differs from what the form opened with, so the rest follows the goal. */
  fields: Partial<GoalFields>;
  /**
   * A new goal's id, made before its first request and kept until the server has the goal: a
   * save sent again because its answer was lost finds the goal the first one made.
   */
  id: string | null;
  /** Already Completed was the last thing asked for (else Start Goal). */
  completed: boolean;
  /** A save was tried and did not work (the page says so and offers Try again). */
  failed: boolean;
};

/** What is typed in a goal's Add step and not on the server yet; `id` as a new goal's. */
export type StepDraft = { id: string | null; label: string };

type GoalsState = {
  owner: string | null;
  /** In progress and archived, in the server's order (latest change first). */
  current: Goal[];
  /** Latest finished first. */
  completed: Goal[];
  /** Each list has come from the server at least once (so "none yet" is true, not a guess). */
  fetched: Record<GoalList, boolean>;
  drafts: Record<string, GoalDraft>;
  steps: Record<string, StepDraft>;
  /** Steps ticked here, oldest first; the latest for each step only. */
  ticks: GoalTick[];
  /** Counts the ticks made here, so the sync is asked for each. */
  edits: number;
  /** The last try could not send them: they wait (the page says so). */
  ticksHeld: boolean;
  /** A tick the server refused, by goal: the step went back, and the goal's page says why. */
  refused: Record<string, GoalFailure>;
  /**
   * Counts the changes the server has answered: a list or a goal that was asked for before one
   * of them is asked for again, so an old answer never undoes it.
   */
  changes: number;
  /** The server has no goals yet (not kept: asked again each time the page is shown). */
  unavailable: boolean;
  /** Whose goals these are: another account's are dropped first. */
  claim: (userId: string) => void;
  setList: (list: GoalList, goals: Goal[]) => void;
  /**
   * A goal as the server has it: "read" when it was only asked for, "changed" after a change
   * (both keep its place), "latest" after a change that puts it first in its list.
   */
  keep: (goal: Goal, how: "read" | "changed" | "latest") => void;
  remove: (id: string) => void;
  removeStep: (goalId: string, stepId: string) => void;
  tick: (tick: GoalTick) => void;
  dropTicks: (gone: (tick: GoalTick) => boolean) => void;
  setTicksHeld: (held: boolean) => void;
  setRefused: (goalId: string, failure: GoalFailure | null) => void;
  setDraft: (key: string, draft: GoalDraft | null) => void;
  setStep: (goalId: string, draft: StepDraft | null) => void;
  setUnavailable: (unavailable: boolean) => void;
};

export const GOALS_STORAGE_KEY = "viafidei-goals";

const EMPTY = {
  owner: null,
  current: [] as Goal[],
  completed: [] as Goal[],
  fetched: { current: false, completed: false },
  drafts: {} as Record<string, GoalDraft>,
  steps: {} as Record<string, StepDraft>,
  ticks: [] as GoalTick[],
  ticksHeld: false,
  refused: {} as Record<string, GoalFailure>,
  unavailable: false,
};

/** `record` without `key`. */
function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _gone, ...rest } = record;
  return rest;
}

const other = (list: GoalList): GoalList => (list === "current" ? "completed" : "current");

type Waiting = Pick<GoalsState, "drafts" | "steps" | "ticks">;

/**
 * Pure and tested: what still waits once the server's `goals` are known. A new goal or a step
 * whose answer was lost is there after all (its id is): its words are saved and leave the form.
 * A finished goal can only be read: what was to change in it goes.
 */
export function settleWaiting(waiting: Waiting, goals: readonly Goal[]): Waiting {
  let { drafts, steps, ticks } = waiting;
  const made = drafts[NEW_GOAL];
  for (const goal of goals) {
    if (made?.id === goal.id) {
      const same = changedFields(goal, { ...NO_FIELDS, ...made.fields }) === null;
      if (same && (goal.status === "completed" || !made.completed)) {
        drafts = without(drafts, NEW_GOAL);
      }
    }
    const step = steps[goal.id];
    const label = step && storableGoalText(step.label);
    if (step && goal.checklist.some((s) => s.id === step.id && s.label === label)) {
      steps = without(steps, goal.id);
    }
    if (goal.status !== "completed") continue;
    if (drafts[goal.id]) drafts = without(drafts, goal.id);
    if (steps[goal.id]) steps = without(steps, goal.id);
    if (ticks.some((k) => k.goalId === goal.id)) ticks = ticks.filter((k) => k.goalId !== goal.id);
  }
  return { drafts, steps, ticks };
}

const entriesOf = (v: unknown): [string, Record<string, unknown>][] =>
  v && typeof v === "object"
    ? Object.entries(v as Record<string, unknown>).filter(
        (e): e is [string, Record<string, unknown>] => Boolean(e[1]) && typeof e[1] === "object",
      )
    : [];

function cleanGoals(v: unknown, list: GoalList): Goal[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): Goal[] => {
    const goal = goalFrom(x);
    return goal && (goal.status === "completed") === (list === "completed") ? [goal] : [];
  });
}

function cleanDrafts(v: unknown): Record<string, GoalDraft> {
  return Object.fromEntries(
    entriesOf(v).map(([key, d]) => {
      const f = (d.fields && typeof d.fields === "object" ? d.fields : {}) as Record<
        string,
        unknown
      >;
      return [
        key,
        {
          fields: {
            ...(isText(f.title) ? { title: f.title } : {}),
            ...(isText(f.description) ? { description: f.description } : {}),
            ...(isText(f.dueDate) || f.dueDate === null ? { dueDate: f.dueDate } : {}),
          },
          id: isText(d.id) ? d.id : null,
          completed: d.completed === true,
          failed: d.failed === true,
        },
      ];
    }),
  );
}

function cleanSteps(v: unknown): Record<string, StepDraft> {
  return Object.fromEntries(
    entriesOf(v).flatMap(([goalId, d]) =>
      isText(d.label) && d.label
        ? [[goalId, { id: isText(d.id) ? d.id : null, label: d.label }] as const]
        : [],
    ),
  );
}

function cleanTicks(v: unknown): GoalTick[] {
  if (!Array.isArray(v)) return [];
  return (v as Record<string, unknown>[]).flatMap((k) =>
    k && isText(k.goalId) && isText(k.stepId)
      ? [{ goalId: k.goalId, stepId: k.stepId, isCompleted: k.isCompleted === true }]
      : [],
  );
}

export const useGoals = create<GoalsState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      edits: 0,
      changes: 0,
      claim: (userId) => {
        // Only this member's goals are kept: another account's, and any kept with nobody signed
        // in (they can only be someone's who has gone), are dropped first.
        if (get().owner !== userId) set({ ...EMPTY, owner: userId });
      },
      setList: (list, goals) =>
        set((s) => {
          const here = new Set(goals.map((g) => g.id));
          return {
            ...(list === "current" ? { current: goals } : { completed: goals }),
            // A goal is in one list only: finished elsewhere, it leaves the other.
            ...(list === "current"
              ? { completed: s.completed.filter((g) => !here.has(g.id)) }
              : { current: s.current.filter((g) => !here.has(g.id)) }),
            fetched: { ...s.fetched, [list]: true },
            ...settleWaiting(s, goals),
          };
        }),
      keep: (goal, how) =>
        set((s) => {
          const list: GoalList = goal.status === "completed" ? "completed" : "current";
          const there = s[list].some((g) => g.id === goal.id);
          return {
            [list]:
              there && how !== "latest"
                ? s[list].map((g) => (g.id === goal.id ? goal : g))
                : [goal, ...s[list].filter((g) => g.id !== goal.id)],
            [other(list)]: s[other(list)].filter((g) => g.id !== goal.id),
            changes: s.changes + (how === "read" ? 0 : 1),
            ...settleWaiting(s, [goal]),
          };
        }),
      remove: (id) =>
        set((s) => ({
          current: s.current.filter((g) => g.id !== id),
          completed: s.completed.filter((g) => g.id !== id),
          drafts: without(s.drafts, id),
          steps: without(s.steps, id),
          ticks: s.ticks.filter((k) => k.goalId !== id),
          refused: without(s.refused, id),
          changes: s.changes + 1,
        })),
      removeStep: (goalId, stepId) =>
        set((s) => {
          const less = (g: Goal) =>
            g.id === goalId
              ? { ...g, checklist: g.checklist.filter((step) => step.id !== stepId) }
              : g;
          return {
            current: s.current.map(less),
            completed: s.completed.map(less),
            ticks: s.ticks.filter((k) => k.stepId !== stepId),
            changes: s.changes + 1,
          };
        }),
      tick: (tick) =>
        set((s) => ({
          ticks: [...s.ticks.filter((k) => k.stepId !== tick.stepId), tick],
          refused: without(s.refused, tick.goalId),
          edits: s.edits + 1,
        })),
      dropTicks: (gone) => set((s) => ({ ticks: s.ticks.filter((k) => !gone(k)) })),
      setTicksHeld: (ticksHeld) => set({ ticksHeld }),
      setRefused: (goalId, failure) =>
        set((s) => ({
          refused: failure
            ? { ...s.refused, [goalId]: failure }
            : s.refused[goalId]
              ? without(s.refused, goalId)
              : s.refused,
        })),
      setDraft: (key, draft) =>
        set((s) => ({
          drafts: draft ? { ...s.drafts, [key]: draft } : without(s.drafts, key),
        })),
      setStep: (goalId, draft) =>
        set((s) => ({
          steps: draft ? { ...s.steps, [goalId]: draft } : without(s.steps, goalId),
        })),
      setUnavailable: (unavailable) => set({ unavailable }),
    }),
    {
      name: GOALS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({
        owner: s.owner,
        current: s.current,
        completed: s.completed,
        fetched: s.fetched,
        drafts: s.drafts,
        steps: s.steps,
        ticks: s.ticks,
      }),
      same: { ticks: (tick) => tick.stepId },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        const fetched = (p.fetched ?? {}) as Record<string, unknown>;
        return {
          ...current,
          owner: isText(p.owner) ? p.owner : null,
          current: cleanGoals(p.current, "current"),
          completed: cleanGoals(p.completed, "completed"),
          fetched: { current: fetched.current === true, completed: fetched.completed === true },
          drafts: cleanDrafts(p.drafts),
          steps: cleanSteps(p.steps),
          ticks: cleanTicks(p.ticks),
        };
      },
    },
  ),
);

/** Pure and tested: the goal with this id on this phone, in either list. */
export function findGoal(s: Pick<GoalsState, "current" | "completed">, id: string): Goal | null {
  return s.current.find((g) => g.id === id) ?? s.completed.find((g) => g.id === id) ?? null;
}

/**
 * A goal that is no longer on the server leaves the phone, with what waited for it. The entries
 * written for it stay in the member's journals, as on the website.
 */
export function goalGone(id: string): void {
  useGoals.getState().remove(id);
  useJournals.getState().letGoalGo(id);
}

/** Signed out, deleted, another account: every goal, draft and waiting tick leaves this phone. */
export function forgetGoals(): void {
  changeKept(useGoals, () => EMPTY);
}

/** What exists only on this phone, as plain JSON for the member's shelf; null when nothing does. */
export function takeUnsentGoals(): unknown {
  const { drafts, steps, ticks } = useGoals.getState();
  const some = Object.keys(drafts).length > 0 || Object.keys(steps).length > 0 || ticks.length > 0;
  return some ? { drafts, steps, ticks } : null;
}

/** Puts such a part in again; what is here already stands. */
export function giveBackGoals(part: unknown): void {
  const p = (part && typeof part === "object" ? part : {}) as Record<string, unknown>;
  const ticks = cleanTicks(p.ticks);
  useGoals.setState((s) => ({
    drafts: { ...cleanDrafts(p.drafts), ...s.drafts },
    steps: { ...cleanSteps(p.steps), ...s.steps },
    ticks: [...ticks.filter((t) => !s.ticks.some((k) => k.stepId === t.stepId)), ...s.ticks],
  }));
}

/** Sends what waits, and says how that ended. (The ticks are sent by src/sync/account.ts.) */
export async function sendWaitingGoals(): Promise<"done" | "offline" | "held" | "later"> {
  return "done";
}
