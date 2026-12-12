import { getGoalsApi, goalFailure, type GoalFailure, type NewGoal } from "@/api/goals";
import { newId } from "@/api/ids";
import { milestonesChanged } from "@/milestones/changed";
import { useAccount } from "@/store/account";
import { findGoal, goalGone, NEW_GOAL, useGoals, type GoalDraft } from "@/store/goals";
import { sendGoalTicks } from "@/sync/account";
import { inTurn } from "./inTurn";
import {
  changedFields,
  draftFields,
  storableFields,
  storableGoalText,
  type Goal,
  type GoalFields,
  type GoalList,
} from "./model";

/**
 * How something asked of the server ended. "signed_out": nobody is signed in, or the member who
 * asked has gone meanwhile: nothing is kept, and there is nobody to tell.
 */
export type Outcome<T = unknown> =
  { ok: true; value: T } | { ok: false; failure: GoalFailure | "signed_out" };

const SIGNED_OUT = { ok: false, failure: "signed_out" } as const;

/** Sends one change, in its turn (inTurn.ts). */
type Change = <T>(request: () => Promise<T>) => Promise<T>;

/**
 * Asks the server for the signed-in member, whose goals the phone's copy is claimed for first.
 * `keep` takes the answer; `failed` hears why there was none, and is waited for. Neither runs
 * once the member has gone: the phone forgot their goals when they left, and nothing may bring
 * them back for the next person. `route`: what is asked is the goals' own address (goalFailure).
 */
async function asMember<T>(
  ask: (change: Change) => Promise<T>,
  keep: (answer: T) => void,
  failed: (failure: GoalFailure) => unknown,
  route = false,
): Promise<Outcome<T>> {
  const user = useAccount.getState().user;
  if (!user) return SIGNED_OUT;
  useGoals.getState().claim(user.id);
  const mine = () =>
    useAccount.getState().user?.id === user.id && useGoals.getState().owner === user.id;
  try {
    const answer = await ask((request) => inTurn(mine, request));
    if (!mine()) return SIGNED_OUT;
    keep(answer);
    return { ok: true, value: answer };
  } catch (e) {
    if (!mine()) return SIGNED_OUT;
    const failure = goalFailure(e, route);
    if (failure === "unavailable") useGoals.getState().setUnavailable(true);
    await failed(failure);
    return mine() ? { ok: false, failure } : SIGNED_OUT;
  }
}

/**
 * What the server says now. An answer asked for before one of the app's own changes was made
 * there is asked for again, so it never undoes what the member has just done.
 */
async function fresh<T>(read: () => Promise<T>): Promise<T> {
  for (let left = 2; ; left--) {
    const before = useGoals.getState().changes;
    const answer = await read();
    if (!left || useGoals.getState().changes === before) return answer;
  }
}

/**
 * After a refusal that says the goal has gone, or was finished elsewhere, it is read again
 * before the refusal is told, so the page then shows it as it is.
 */
async function settle(id: string, failure: GoalFailure): Promise<void> {
  if (failure === "missing" || failure === "completed") await loadGoal(id);
}

/** One of the two lists, from the server; the phone's copy stays when it cannot be had. */
export function refreshGoals(list: GoalList): Promise<Outcome> {
  return asMember(
    () => fresh(() => getGoalsApi().list(list)),
    (goals) => {
      useGoals.getState().setList(list, goals);
      useGoals.getState().setUnavailable(false);
    },
    () => undefined,
    true,
  );
}

/** One goal, from the server; the phone's copy stays when it cannot be had, unless it has gone. */
export function loadGoal(id: string): Promise<Outcome> {
  return asMember(
    () => fresh(() => getGoalsApi().get(id)),
    (goal) => useGoals.getState().keep(goal, "read"),
    (failure) => {
      if (failure === "missing") goalGone(id);
    },
  );
}

/**
 * Keeps what a form has that is not saved (nothing in it: none to keep) for the member who
 * opened the form only: one that closes because its account signed out writes nothing as it
 * goes. The id and the outcome of a save that was tried stay with the words. A goal that has
 * gone, or was finished meanwhile, takes no more changes.
 */
export function keepGoalDraft(me: string | null, key: string, words: Partial<GoalFields>): void {
  if (me === null || useAccount.getState().user?.id !== me) return;
  useGoals.getState().claim(me);
  const goals = useGoals.getState();
  if (!Object.keys(words).length) {
    goals.setDraft(key, null);
    return;
  }
  const goal = findGoal(goals, key);
  if (key !== NEW_GOAL && (!goal || goal.status === "completed")) return;
  const before = goals.drafts[key] ?? { id: null, completed: false, failed: false };
  goals.setDraft(key, { ...before, fields: words });
}

/**
 * Start Goal, and Already Completed (`completed`). The id is made, and kept with the words,
 * before anything is sent: after a lost answer, trying again finds the goal the first try made.
 * The words stay on the phone until the server has the goal.
 */
export function createGoal(fields: GoalFields, completed: boolean): Promise<Outcome<Goal>> {
  let draft: GoalDraft = { fields, id: null, completed, failed: false };
  const keepDraft = (more: Partial<GoalDraft>) => {
    draft = { ...draft, ...more };
    useGoals.getState().setDraft(NEW_GOAL, draft);
  };
  return asMember(
    async (change) => {
      const sent = useGoals.getState().drafts[NEW_GOAL]?.id ?? null;
      const id = sent ?? newId();
      keepDraft({ id });
      const goal = { id, ...storableFields(fields) };
      if (sent) return createAgain(change, goal, completed);
      return (await change(() => getGoalsApi().create(goal, completed))).goal;
    },
    (goal) => {
      useGoals.getState().keep(goal, "latest");
      useGoals.getState().setDraft(NEW_GOAL, null);
      if (goal.status === "completed") milestonesChanged();
    },
    // An id that is someone else's goal is made anew for the next try.
    (failure) => keepDraft({ failed: true, ...(failure === "id_taken" ? { id: null } : null) }),
    true,
  );
}

/**
 * A try with this id was sent before. The server may have the goal as that try made it: it is
 * changed to say what is written and asked for now. One that was finished can no longer be
 * changed: it is taken away, its milestone first, and made anew.
 */
async function createAgain(change: Change, goal: NewGoal, completed: boolean): Promise<Goal> {
  const api = getGoalsApi();
  const first = await change(() => api.create(goal, false));
  const words = changedFields(first.goal, {
    ...goal,
    description: goal.description ?? "",
  });
  if (first.goal.status !== "completed") {
    const made = words ? await change(() => api.update(goal.id, words)) : first.goal;
    return completed ? (await change(() => api.complete(goal.id))).goal : made;
  }
  if (completed && !words) return first.goal;
  const milestone = first.milestoneId;
  if (milestone) await change(() => api.removeMilestone(milestone));
  await change(() => api.remove(goal.id));
  return (await change(() => api.create(goal, completed))).goal;
}

/**
 * Edit's Save. Only what differs from the words the form opened with is sent, so a change made
 * elsewhere to the rest stays; with nothing changed, nothing is asked.
 */
export function saveGoal(
  id: string,
  opened: GoalFields,
  fields: GoalFields,
): Promise<Outcome<Goal | null>> {
  const words = changedFields(storableFields(opened), fields);
  const keepDraft = (failed: boolean) =>
    useGoals.getState().setDraft(id, {
      fields: draftFields(opened, fields),
      id: null,
      completed: false,
      failed,
    });
  return asMember(
    async (change) => {
      if (!words) return null;
      keepDraft(false);
      return change(() => getGoalsApi().update(id, words));
    },
    (goal) => {
      if (goal) useGoals.getState().keep(goal, "latest");
      useGoals.getState().setDraft(id, null);
    },
    (failure) => {
      keepDraft(true);
      return settle(id, failure);
    },
  );
}

/**
 * Finishes a goal: it becomes a milestone too, and can no longer be changed. What was ticked
 * here is sent first; when that cannot be, the goal stays as it is.
 */
export async function completeGoal(id: string): Promise<Outcome> {
  const waiting = () => useGoals.getState().ticks.some((k) => k.goalId === id);
  if (waiting()) {
    const failure = await sendGoalTicks();
    if (waiting()) return { ok: false, failure: failure ?? "server" };
  }
  return asMember(
    (change) => change(() => getGoalsApi().complete(id)),
    ({ goal }) => {
      useGoals.getState().keep(goal, "latest");
      milestonesChanged();
    },
    (failure) => settle(id, failure),
  );
}

/** Archive puts a goal away; Restore brings it back to In progress. */
export function setArchived(id: string, archived: boolean): Promise<Outcome> {
  return asMember(
    (change) => change(() => (archived ? getGoalsApi().archive(id) : getGoalsApi().restore(id))),
    (goal) => useGoals.getState().keep(goal, "latest"),
    (failure) => settle(id, failure),
  );
}

export function deleteGoal(id: string): Promise<Outcome> {
  return asMember(
    (change) => change(() => getGoalsApi().remove(id)),
    () => goalGone(id),
    () => undefined,
  );
}

/** A step ticked or unticked: drawn at once, and sent as soon as it can be (src/sync/account.ts). */
export function tickStep(goalId: string, stepId: string, isCompleted: boolean): void {
  const user = useAccount.getState().user;
  if (!user) return;
  useGoals.getState().claim(user.id);
  useGoals.getState().tick({ goalId, stepId, isCompleted });
}

/** Keeps what is typed in a goal's New step ("" for nothing), with the id of an earlier try. */
export function writeStep(goalId: string, label: string): void {
  const user = useAccount.getState().user;
  if (!user) return;
  useGoals.getState().claim(user.id);
  const { steps, setStep } = useGoals.getState();
  setStep(goalId, label ? { id: steps[goalId]?.id ?? null, label } : null);
}

/**
 * Add step: what is typed in New step, under an id kept until the server has it (createGoal).
 * What is typed after it while it is on its way stays in the field, as the next step.
 */
export function addStep(goalId: string): Promise<Outcome> {
  let sent = "";
  return asMember(
    async (change) => {
      const typed = useGoals.getState().steps[goalId];
      sent = typed?.label ?? "";
      const step = { id: typed?.id ?? newId(), label: storableGoalText(sent) };
      useGoals.getState().setStep(goalId, { id: step.id, label: sent });
      const goal = await change(() => getGoalsApi().addStep(goalId, step));
      // Added by an earlier try, with other words: it says what is typed now.
      const there = goal.checklist.find((s) => s.id === step.id);
      return there && there.label !== step.label
        ? change(() => getGoalsApi().updateStep(goalId, step.id, { label: step.label }))
        : goal;
    },
    (goal) => {
      const typed = useGoals.getState().steps[goalId]?.label ?? "";
      const next = typed.startsWith(sent) ? typed.slice(sent.length).trimStart() : typed;
      useGoals.getState().setStep(goalId, next ? { id: null, label: next } : null);
      useGoals.getState().keep(goal, "changed");
    },
    (failure) => {
      const { steps, setStep } = useGoals.getState();
      const typed = steps[goalId];
      if (failure === "id_taken" && typed) setStep(goalId, { ...typed, id: null });
      return settle(goalId, failure);
    },
  );
}

export function removeStep(goalId: string, stepId: string): Promise<Outcome> {
  return asMember(
    (change) => change(() => getGoalsApi().removeStep(goalId, stepId)),
    () => useGoals.getState().removeStep(goalId, stepId),
    (failure) => settle(goalId, failure),
  );
}
