import { create } from "zustand";

import type { GoalFailure } from "@/api/goals";
import { newId } from "@/api/ids";
import {
  GOAL_WORDS,
  goalFrom,
  type Goal,
  type GoalHere,
  type GoalList,
  type GoalTick,
  type GoalWords,
} from "@/goals/model";
import { stopSendingGoals } from "@/goals/send";
import {
  inLists,
  listsWith,
  newStep,
  settled,
  unsentGoalsFrom,
  withoutGoal,
  withTick,
  writtenFor,
  type GoalDraft,
  type GoalLists,
  type UnsentGoals,
  type WaitingGoal,
  type WaitingStep,
} from "@/goals/unsent";
import {
  change,
  changedSince,
  changeThing,
  isoNow,
  sendingIn,
  without,
  withoutThing,
  withThing,
  type Changes,
} from "@/waiting/kept";
import { backInTheList } from "@/waiting/listed";
import type { Why } from "@/waiting/model";
import { remembered } from "@/waiting/remembered";
import { leftOf } from "@/waiting/send";
import { raw } from "@/waiting/stored";
import { stillSignedIn, useAccount } from "./account";
import { useJournals } from "./journals";
import { changeKept, persist } from "./phone";
import { isText } from "./stored";

export { sendWaitingGoals } from "@/goals/send";

/**
 * The member's goals on this phone (1.4, design D5): the two lists as the server last gave them,
 * so they read offline; what was written here and is not in the account yet (goals, changes and
 * steps that were saved, the words of a form that was not: src/goals/unsent.ts); and the steps
 * ticked here that wait to be sent (src/sync/account.ts). They are the member's own (`owner`
 * says whose): the whole store is emptied when the login ends or the account is deleted
 * (src/account/door.ts). What the account does not have by then is put on the member's shelf
 * first (src/account/shelf.ts).
 */
export const NEW_GOAL = "new";

/**
 * A goal from the server: "read" when it was only asked for, "changed" after a change (both keep
 * its place), "latest" after a change that puts it first in its list.
 */
type How = "read" | "changed" | "latest";

type GoalsState = Changes &
  // In progress and archived in the server's order (latest change first), and latest finished
  // first, as the account last gave them: the pages read `goalsHere`.
  GoalLists &
  UnsentGoals & {
    owner: string | null;
    /** Each list has come from the server at least once (so "none yet" is true, not a guess). */
    fetched: Record<GoalList, boolean>;
    /** Counts the ticks made here, so the sync is asked for each. */
    edits: number;
    /** The last try could not send them: they wait (the page says so). */
    ticksHeld: boolean;
    /** A tick the server refused, by goal: the step went back, and the goal's page says why. */
    refused: Record<string, GoalFailure>;
    /** The server has no goals yet (not kept: asked again each time the page is shown). */
    unavailable: boolean;
    /** Whose goals these are: another account's are dropped first. */
    claim: (userId: string) => void;
    /** One list, as the server gave it when it was asked at `changes` `asked`. */
    setList: (list: GoalList, goals: Goal[], asked?: number) => void;
    keep: (goal: Goal, how: How, asked?: number) => void;
    /** The member deleted it: nothing of it stays. */
    remove: (id: string) => void;
    /** It is no longer in the account; what was written here and did not arrive there stays. */
    lost: (id: string) => void;
    removeStep: (goalId: string, stepId: string) => void;
    tick: (tick: GoalTick) => void;
    dropTicks: (gone: (tick: GoalTick) => boolean) => void;
    setTicksHeld: (held: boolean) => void;
    setRefused: (goalId: string, failure: GoalFailure | null) => void;
    setDraft: (key: string, draft: GoalDraft | null) => void;
    setStep: (goalId: string, typed: string) => void;
    setUnavailable: (unavailable: boolean) => void;
    /** Saved here: it waits from now on, in the place of what waited under its id. */
    wait: (goal: Pick<WaitingGoal, "id" | "fields" | "base" | "completed">) => void;
    /**
     * What waits under `id` takes these words and waits as it did: one that waits as gone from
     * the account keeps that reason, and what it was written over (polish lane data, round 4:
     * saveGoal).
     */
    rewrite: (id: string, fields: GoalWords) => void;
    waitStep: (step: Pick<WaitingStep, "id" | "goalId" | "label">) => void;
    /** The member removes what is only here: a new goal with all that is in it, or a new step. */
    drop: (id: string) => void;
    /**
     * The member lets go of what they wrote for a goal that the account has: the change that
     * waits, and for one that was finished the steps that it did not take.
     */
    letGo: (goalId: string) => void;
    /** The account has been told that it is gone. */
    told: (id: string) => void;
    setWhy: (id: string, why: Why | null) => void;
    /** These words go out for the goal `id` (Side.sending); `finishing`: to make it finished. */
    sending: (id: string, words: Partial<GoalWords>, finishing: boolean) => () => void;
    /** The step goes out; what it gives back is run when the server has not taken it. */
    sendingStep: (id: string) => () => void;
    /** The account has what waited as `words` (Side.arrived). */
    arrived: (id: string, words: GoalWords, goal: Goal) => void;
    /** The account has the step now. */
    stepArrived: (id: string, goal: Goal) => void;
    /** Another row has its id: the goal, or the step, gets a new one, which is the answer. */
    rename: (id: string) => string;
  };

export const GOALS_STORAGE_KEY = "viafidei-goals";

const EMPTY = {
  owner: null as string | null,
  current: [] as Goal[],
  completed: [] as Goal[],
  fetched: { current: false, completed: false },
  ...unsentGoalsFrom({}),
  ticksHeld: false,
  refused: {} as Record<string, GoalFailure>,
  unavailable: false,
  changed: {} as Record<string, number>,
};

const other = (list: GoalList): GoalList => (list === "current" ? "completed" : "current");

function cleanGoals(v: unknown, list: GoalList): Goal[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): Goal[] => {
    const goal = goalFrom(x);
    return goal && (goal.status === "completed") === (list === "completed") ? [goal] : [];
  });
}

/** `s` with a goal as the account has it now. */
function withGoal(s: GoalsState, goal: Goal, how: How): Partial<GoalsState> {
  const list: GoalList = goal.status === "completed" ? "completed" : "current";
  const there = s[list].some((g) => g.id === goal.id);
  return {
    [list]:
      there && how !== "latest"
        ? s[list].map((g) => (g.id === goal.id ? goal : g))
        : [goal, ...withoutThing(s[list], goal.id)],
    [other(list)]: withoutThing(s[other(list)], goal.id),
    ...(how === "read" ? null : change(s, goal.id)),
    // 1.5: one that waited as gone from the account, which has it, is a change of it again.
    ...settled({ ...s, waiting: backInTheList(GOAL_WORDS, s.waiting, [goal]) }, goal),
  };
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
      setList: (list, goals, asked = Infinity) =>
        set((s) => {
          const own = changedSince(s, asked);
          const fresh = goals.filter((g) => !own(g.id));
          const here = new Set(fresh.map((g) => g.id));
          // One that is not in it any more while something was written for it here is read by
          // itself (refreshGoals): until then nothing of it is lost.
          const written = writtenFor(s);
          const stays = ({ id }: Goal) => own(id) || (written.has(id) && !here.has(id));
          // 1.5: one that waited as gone from the account, and is in its list after all, is a
          // change of it again (src/waiting/listed.ts); then settled as any other.
          const back = { ...s, waiting: backInTheList(GOAL_WORDS, s.waiting, fresh) };
          return {
            ...fresh.reduce(settled, back),
            [list]: [...s[list].filter(stays), ...fresh],
            // A goal is in one list only: finished elsewhere, it leaves the other.
            [other(list)]: s[other(list)].filter((g) => !here.has(g.id)),
            fetched: { ...s.fetched, [list]: true },
          };
        }),
      keep: (goal, how, asked = Infinity) =>
        set((s) =>
          how === "read" && changedSince(s, asked)(goal.id) ? {} : withGoal(s, goal, how),
        ),
      remove: (id) =>
        set((s) => ({
          current: withoutThing(s.current, id),
          completed: withoutThing(s.completed, id),
          drafts: without(s.drafts, id),
          steps: without(s.steps, id),
          waiting: withoutThing(s.waiting, id),
          waitingSteps: s.waitingSteps.filter((w) => w.goalId !== id),
          gone: s.gone.filter((g) => g.id !== id && g.goalId !== id),
          ticks: s.ticks.filter((k) => k.goalId !== id),
          refused: without(s.refused, id),
          ...change(s, id),
        })),
      lost: (id) =>
        set((s) => {
          const left = withoutGoal(s, id);
          return left ? { ...left, refused: without(s.refused, id), ...change(s, id) } : {};
        }),
      removeStep: (goalId, stepId) =>
        set((s) => {
          const less = (g: Goal) =>
            g.id === goalId ? { ...g, checklist: withoutThing(g.checklist, stepId) } : g;
          return {
            current: s.current.map(less),
            completed: s.completed.map(less),
            ticks: s.ticks.filter((k) => k.stepId !== stepId),
            ...change(s, goalId),
          };
        }),
      tick: (tick) =>
        set((s) => {
          const { stepId, goalId, isCompleted } = tick;
          // A step that waits takes its tick with it.
          if (s.waitingSteps.some((w) => w.id === stepId)) {
            return { waitingSteps: changeThing(s.waitingSteps, stepId, () => ({ isCompleted })) };
          }
          return {
            ticks: withTick(s.ticks, tick),
            refused: without(s.refused, goalId),
            edits: s.edits + 1,
          };
        }),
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
        set((s) => ({ drafts: draft ? { ...s.drafts, [key]: draft } : without(s.drafts, key) })),
      setStep: (goalId, typed) =>
        set((s) => ({
          steps: typed ? { ...s.steps, [goalId]: typed } : without(s.steps, goalId),
        })),
      setUnavailable: (unavailable) => set({ unavailable }),
      wait: (goal) =>
        set((s) => {
          const before = s.waiting.find((w) => w.id === goal.id);
          const { at, sent, finishing } = before ?? { at: isoNow(), sent: [], finishing: false };
          return { waiting: withThing(s.waiting, { ...goal, at, sent, finishing, why: null }) };
        }),
      rewrite: (id, fields) =>
        set((s) => ({ waiting: changeThing(s.waiting, id, () => ({ fields })) })),
      waitStep: ({ id, goalId, label }) =>
        set((s) => {
          const title = findGoal(s, goalId)?.title ?? "";
          return { waitingSteps: [...s.waitingSteps, newStep({ id: goalId, title }, label, id)] };
        }),
      drop: (id) =>
        set((s) => {
          const step = s.waitingSteps.find((w) => w.id === id);
          if (step) {
            const { goalId } = step;
            return {
              waitingSteps: withoutThing(s.waitingSteps, id),
              // It may have arrived without this phone's knowing: the account is told.
              gone: step.sent ? [...s.gone, { id, goalId, completed: false }] : s.gone,
            };
          }
          const own = s.waiting.find((w) => w.id === id);
          if (!own || own.base) return {};
          return {
            waiting: withoutThing(s.waiting, id),
            drafts: without(s.drafts, id),
            steps: without(s.steps, id),
            waitingSteps: s.waitingSteps.filter((w) => w.goalId !== id),
            gone: own.sent.length
              ? [...s.gone, { id, goalId: null, completed: own.completed || own.finishing }]
              : s.gone,
          };
        }),
      letGo: (goalId) =>
        set((s) => ({
          waiting: withoutThing(s.waiting, goalId),
          drafts: without(s.drafts, goalId),
          waitingSteps: s.waitingSteps.filter((w) => w.goalId !== goalId || w.why !== "completed"),
        })),
      told: (id) => set((s) => ({ gone: withoutThing(s.gone, id) })),
      setWhy: (id, why) =>
        set((s) => ({
          waiting: changeThing(s.waiting, id, () => ({ why })),
          waitingSteps: changeThing(s.waitingSteps, id, () => ({ why })),
        })),
      sending: (goalId, words, finishing) => {
        const to = (id: string, next: (w: WaitingGoal) => Partial<WaitingGoal>) =>
          set((s) => ({ waiting: changeThing(s.waiting, id, next) }));
        const before = get().waiting.find((w) => w.id === goalId)?.finishing ?? false;
        const back = sendingIn<GoalWords, WaitingGoal>(to, goalId, words);
        if (finishing) to(goalId, () => ({ finishing }));
        return () => {
          back();
          if (finishing) to(goalId, () => ({ finishing: before }));
        };
      },
      sendingStep: (id) => {
        const to = (sent: boolean) =>
          set((s) => ({ waitingSteps: changeThing(s.waitingSteps, id, () => ({ sent })) }));
        const before = get().waitingSteps.find((w) => w.id === id)?.sent ?? false;
        to(true);
        return () => to(before);
      },
      arrived: (id, words, goal) =>
        set((s) => {
          const own = s.waiting.find((w) => w.id === id);
          const left = own ? leftOf(GOAL_WORDS, own, words, goal) : null;
          const waiting = withoutThing(s.waiting, id);
          if (left) waiting.push({ ...left, completed: false, finishing: false });
          return { unavailable: false, ...withGoal({ ...s, waiting }, goal, "latest") };
        }),
      stepArrived: (id, goal) =>
        set((s) => {
          const there = goal.checklist.find((x) => x.id === id);
          // As the account words it, it is settled like one that is found there.
          const waitingSteps = there
            ? changeThing(s.waitingSteps, id, () => ({ label: there.label }))
            : withoutThing(s.waitingSteps, id);
          return withGoal({ ...s, waitingSteps }, goal, "changed");
        }),
      rename: (id) => {
        const next = newId();
        set((s) => {
          const draft = s.drafts[id];
          const typed = s.steps[id];
          return {
            waiting: changeThing(s.waiting, id, () => ({ id: next, sent: [], finishing: false })),
            waitingSteps: s.waitingSteps.map((w) => ({
              ...w,
              ...(w.id === id ? { id: next, sent: false } : null),
              ...(w.goalId === id ? { goalId: next } : null),
            })),
            drafts: draft ? { ...without(s.drafts, id), [next]: draft } : s.drafts,
            steps: typed ? { ...without(s.steps, id), [next]: typed } : s.steps,
          };
        });
        return next;
      },
    }),
    {
      name: GOALS_STORAGE_KEY,
      version: 1,
      partialize: ({ owner, current, completed, fetched, ...s }) => ({
        owner,
        current,
        completed,
        fetched,
        drafts: s.drafts,
        steps: s.steps,
        waiting: s.waiting,
        waitingSteps: s.waitingSteps,
        gone: s.gone,
        ticks: s.ticks,
      }),
      same: { ticks: (tick) => tick.stepId },
      merge: (persisted, current) => {
        const p = raw(persisted) ?? {};
        const fetched = raw(p.fetched) ?? {};
        return {
          ...current,
          owner: isText(p.owner) ? p.owner : null,
          current: cleanGoals(p.current, "current"),
          completed: cleanGoals(p.completed, "completed"),
          fetched: { current: fetched.current === true, completed: fetched.completed === true },
          ...unsentGoalsFrom(p),
        };
      },
    },
  ),
);

const here = remembered(listsWith);

/** The member's goals as they are on this phone: the account's, with what waits in its place. */
export const goalsHere = (s: GoalsState): GoalLists<GoalHere> =>
  here(s.current, s.completed, s.waiting, s.waitingSteps, s.gone);

/** The goal with this id as it is on this phone, in either list, or null. */
export const findGoal = (s: GoalsState, id: string): GoalHere | null => inLists(goalsHere(s), id);

/** The same goal as the account last gave it. */
export const accountGoal = (s: GoalLists, id: string): Goal | null => inLists<Goal>(s, id);

/** The goal that a new step or entry of it has to follow: one that is not in the account yet. */
export const newGoalOf = (id: string): WaitingGoal | undefined =>
  useGoals.getState().waiting.find((w) => w.id === id && !w.base);

/**
 * A goal that is no longer in the account leaves the phone; what was written for it here and did
 * not arrive stays. Its journal entries stay among the member's journals, as on the website.
 */
export function goalGone(id: string): void {
  useGoals.getState().lost(id);
  useJournals.getState().letGoalGo(id);
}

/** The member deleted a goal: nothing of it stays but its journal entries. */
export function goalDeleted(id: string): void {
  useGoals.getState().remove(id);
  useJournals.getState().letGoalGo(id);
}

/** Signed out, deleted, another account: every goal, draft and waiting tick leaves this phone. */
export function forgetGoals(): void {
  stopSendingGoals();
  changeKept(useGoals, () => EMPTY);
}

/**
 * What exists only on this phone, as plain data, for when its member leaves (null: nothing). It
 * stays where it is: forgetGoals takes it away.
 */
export function takeUnsentGoals(): unknown {
  const { owner, drafts, steps, waiting, waitingSteps, gone, ticks } = useGoals.getState();
  const some =
    Object.keys(drafts).length +
    Object.keys(steps).length +
    waiting.length +
    waitingSteps.length +
    gone.length +
    ticks.length;
  return owner && some ? { owner, drafts, steps, waiting, waitingSteps, gone, ticks } : null;
}

/** `ours` with what of `theirs` is not among them. */
const joined = <W>(theirs: W[], ours: W[], name: (w: W) => string): W[] => [
  ...theirs.filter((w) => !ours.some((x) => name(x) === name(w))),
  ...ours,
];

/**
 * Puts such a part in again, for the member whose it is, looked at like anything read from the
 * phone. What is here already stands, so it may run twice.
 */
export function giveBackGoals(part: unknown): void {
  const p = raw(part);
  if (!p || !isText(p.owner) || !p.owner) return;
  if (useAccount.getState().user && !stillSignedIn(p.owner)) return;
  useGoals.getState().claim(p.owner);
  const back = unsentGoalsFrom(p);
  useGoals.setState((s) => ({
    drafts: { ...back.drafts, ...s.drafts },
    steps: { ...back.steps, ...s.steps },
    waiting: joined(back.waiting, s.waiting, (w) => w.id),
    waitingSteps: joined(back.waitingSteps, s.waitingSteps, (w) => w.id),
    gone: joined(back.gone, s.gone, (w) => w.id),
    ticks: joined(back.ticks, s.ticks, (k) => k.stepId),
    edits: s.edits + (back.ticks.length ? 1 : 0),
  }));
}
