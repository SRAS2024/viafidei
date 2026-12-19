import { stillTheirs } from "@/account/theirOwn";
import { ApiError } from "@/api/errors";
import { getGoalsApi, goalFailure } from "@/api/goals";
import { sendWaitingJournals } from "@/journal/send";
import { milestonesChanged } from "@/milestones/changed";
import { useAccount } from "@/store/account";
import { accountGoal, goalDeleted, goalGone, newGoalOf, useGoals } from "@/store/goals";
import { useJournals } from "@/store/journals";
import { sameWords } from "@/waiting/compare";
import { inOrder, isSettled, type Sent } from "@/waiting/model";
import { refusal, roundsOf, type Refusal } from "@/waiting/rounds";
import {
  ChangedElsewhere,
  MemberChooses,
  MemberLeft,
  refusedOutright,
  sendThing,
  type Side,
} from "@/waiting/send";
import { inTurn } from "./inTurn";
import { GOAL_WORDS, type Goal, type GoalWords } from "./model";
import type { Gone, WaitingGoal, WaitingStep } from "./unsent";

const store = () => useGoals.getState();
const waitingOf = (id: string) => store().waiting.find((w) => w.id === id);
const stepOf = (id: string) => store().waitingSteps.find((w) => w.id === id);

/** The signed-in member, as far as the goals here are theirs. */
function member(): { mine: () => boolean } | null {
  const me = useAccount.getState().user?.id;
  return me && store().owner === me ? { mine: () => stillTheirs(useGoals, me) } : null;
}

// --- A goal ------------------------------------------------------------------------------------

/**
 * Makes a new goal, finished at once for Already Completed. When a try was sent before, the
 * account may have the goal as that try made it. One that is to be finished then gets the words
 * of now first, unless they were changed elsewhere meanwhile: like any other, it is then compared
 * with what is written here (sendThing). One that the earlier try made finished can no longer be
 * changed: it is taken away, its milestone first, and made anew. One that was finished elsewhere
 * stays as it is.
 */
async function make({ id, fields, sent, completed, finishing }: WaitingGoal): Promise<Goal> {
  const api = getGoalsApi();
  const again = sent.length > 0;
  const { goal, milestoneId } = await api.create({ id, ...fields }, completed && !again);
  if (!again) return goal;
  const there = GOAL_WORDS.of(goal);
  const same = sameWords(fields, there);
  if (goal.status !== "completed") {
    const ours = same || sent.some((words) => sameWords(there, words as GoalWords));
    if (!completed || !ours) return goal;
    if (!same) await api.update(id, fields);
    return (await api.complete(id)).goal;
  }
  if (!finishing || (completed && same)) return goal;
  if (milestoneId) await api.removeMilestone(milestoneId);
  await api.remove(id);
  return (await api.create({ id, ...fields }, completed)).goal;
}

const side: Side<GoalWords, Goal, WaitingGoal> = {
  words: GOAL_WORDS,
  find: waitingOf,
  kept: (id) => accountGoal(store(), id),
  make,
  change: ({ id, updatedAt }, words) =>
    getGoalsApi().update(id, { ...words, ...(updatedAt ? { baseUpdatedAt: updatedAt } : {}) }),
  read: (id) => getGoalsApi().get(id),
  keep: (goal) => store().keep(goal, "changed"),
  sending: (id, words) => {
    const waiting = waitingOf(id);
    return store().sending(id, words, Boolean(waiting && !waiting.base && waiting.completed));
  },
  arrived: (id, words, goal) => {
    store().arrived(id, words, goal);
    if (goal.status === "completed") milestonesChanged();
  },
  rename: (id) => {
    const next = store().rename(id);
    useJournals.getState().renameGoal(id, next);
    return next;
  },
};

/**
 * The goal as the account has it now, after a refusal that says it was finished there: its page
 * then shows it as it is, with what was written for it (src/goals/unsent.ts, settled). Where it
 * cannot be read, `id` at least says why it waits.
 */
async function readFinished(goalId: string, id: string, mine: () => boolean): Promise<void> {
  try {
    const goal = await inTurn(mine, () => getGoalsApi().get(goalId));
    if (mine()) store().keep(goal, "changed");
  } catch (e) {
    if (mine() && goalFailure(e, false) === "missing") goalGone(goalId);
    else if (mine()) store().setWhy(id, "completed");
  }
}

/** Why a goal, or a step (`goalId` is its goal then), did not go, and what its store keeps of it. */
async function refused(
  e: unknown,
  id: string,
  goalId: string,
  mine: () => boolean,
): Promise<Refusal> {
  if (e instanceof MemberLeft || !mine()) return { why: "signed_out" };
  if (e instanceof ChangedElsewhere) {
    store().setWhy(id, "changed");
    return { why: "changed" };
  }
  // Kept by 1.4, and the account has it: it waits for the member as it is (sendThing).
  if (e instanceof MemberChooses) return { why: "unsure" };
  const isNew = id === goalId && !waitingOf(id)?.base;
  const why = goalFailure(e, isNew);
  if (why === "missing") goalGone(goalId);
  else if (why === "completed") await readFinished(goalId, id, mine);
  else store().setWhy(id, why === "offline" ? null : why);
  // A server without goals yet takes none: their page says so.
  if (why === "unavailable") store().setUnavailable(true);
  return mine() ? refusal(e, why) : { why: "signed_out" };
}

/** Sends one that waits: the id it has in the end, and why it did not go (null: it is there). */
async function send(id: string): Promise<{ id: string; refused: Refusal | null }> {
  const me = member();
  if (!me) return { id, refused: { why: "signed_out" } };
  let last = id;
  try {
    const sent = await inTurn(me.mine, () => sendThing(side, id, me.mine));
    last = sent.id;
    if (sent.error !== undefined) throw sent.error;
  } catch (e) {
    return { id: last, refused: await refused(e, last, last, me.mine) };
  }
  // The entries that were written for it meanwhile can follow it now.
  const { waiting } = useJournals.getState();
  if (waiting.some((w) => !w.base && w.goalId === last)) void sendWaitingJournals();
  return { id: last, refused: null };
}

// --- A step ------------------------------------------------------------------------------------

async function sendStep(id: string): Promise<Refusal | null> {
  const me = member();
  const goalId = stepOf(id)?.goalId;
  if (!me) return { why: "signed_out" };
  if (!goalId) return null;
  let last = id;
  const add = async (): Promise<void> => {
    // It may have gone, or been removed, before its turn came.
    const step = stepOf(last);
    if (!step) return;
    const back = store().sendingStep(last);
    try {
      const goal = await getGoalsApi().addStep(goalId, { id: last, label: step.label });
      if (!me.mine()) throw new MemberLeft();
      store().stepArrived(last, goal);
    } catch (e) {
      if (refusedOutright(e)) back();
      if (!(e instanceof ApiError) || e.reason !== "id_taken") throw e;
      last = store().rename(last);
      await add();
    }
  };
  try {
    await inTurn(me.mine, add);
    return null;
  } catch (e) {
    return refused(e, last, goalId, me.mine);
  }
}

// --- What was removed here -----------------------------------------------------------------------

/**
 * Tells the account that a goal or a step is gone, which it may have from a try whose answer was
 * lost. A finished goal's milestone goes with it.
 */
async function takeAway({ id, goalId, completed }: Gone): Promise<void> {
  const api = getGoalsApi();
  if (goalId) return api.removeStep(goalId, id);
  if (completed) {
    const goal = await api.get(id).catch((e: unknown) => {
      if (goalFailure(e, false) === "missing") return null;
      throw e;
    });
    const milestone = goal?.status === "completed" ? (await api.complete(id)).milestoneId : null;
    if (milestone) await api.removeMilestone(milestone);
  }
  return api.remove(id);
}

async function tellGone(gone: Gone): Promise<Refusal | null> {
  const me = member();
  if (!me) return { why: "signed_out" };
  const { id, goalId, completed } = gone;
  try {
    await inTurn(me.mine, () => takeAway(gone));
  } catch (e) {
    if (!me.mine()) return { why: "signed_out" };
    const failure = goalFailure(e, false);
    // Its goal has gone too, or was finished: there is nothing left to take away.
    const over = failure === "missing" || failure === "completed";
    if (!over) return refusal(e, failure);
  }
  if (!me.mine()) return { why: "signed_out" };
  store().told(id);
  if (goalId) store().removeStep(goalId, id);
  else goalDeleted(id);
  if (completed) milestonesChanged();
  return null;
}

// --- All of it ---------------------------------------------------------------------------------

/** Whether something of the goals can still go by itself, now or later. */
const isLeft = (w: Pick<WaitingGoal, "why">) => !isSettled(w.why);

const rounds = roundsOf({
  next: (seen) => {
    if (!member()) return null;
    const { gone, waiting, waitingSteps } = store();
    const told = gone.find((g) => !seen.has(g.id));
    if (told) return { key: told.id, send: () => tellGone(told) };
    const goal = inOrder(waiting).find((w) => !seen.has(w.id) && isLeft(w));
    if (goal) return { key: goal.id, send: async () => (await send(goal.id)).refused };
    const step = inOrder(waitingSteps).find(
      (w) => !seen.has(w.id) && isLeft(w) && !newGoalOf(w.goalId),
    );
    return step ? { key: step.id, send: () => sendStep(step.id) } : null;
  },
  rest: () => {
    const { gone, waiting, waitingSteps } = store();
    const follows = (w: WaitingStep) => isSettled(newGoalOf(w.goalId)?.why ?? null);
    const some =
      gone.length > 0 || waiting.some(isLeft) || waitingSteps.some((w) => isLeft(w) && !follows(w));
    if (!some) return "done";
    return member() ? "later" : "held";
  },
});

/**
 * Sends the goals that wait, in the order they were saved, then the steps, each once, and tells
 * the account which of them were removed here. It is asked at launch, on each return to the app,
 * when the internet is back and before the login on this phone ends (src/sync/account.ts). The
 * steps that were only ticked go by that file's own way.
 */
export const sendWaitingGoals = (): Promise<Sent> => rounds.now();

/** Sends the goal that the member has just saved, before anything else. */
export async function sendGoal(id: string): Promise<{ id: string; refused: Refusal | null }> {
  let last = id;
  const refused = await rounds.one(async () => {
    const sent = await send(id);
    last = sent.id;
    return sent.refused;
  });
  return { id: last, refused };
}

/** Sends the step that the member has just added. */
export const sendNewStep = (id: string): Promise<Refusal | null> => rounds.one(() => sendStep(id));

/**
 * Sends all that waits of one goal, before something is asked for it that only a goal in the
 * account can be: to be finished, archived or brought back.
 */
export async function sendAllOf(id: string): Promise<{ id: string; refused: Refusal | null }> {
  const goal = waitingOf(id);
  const sent = goal ? await sendGoal(id) : { id, refused: null };
  if (sent.refused) return sent;
  for (const step of inOrder(store().waitingSteps)) {
    if (step.goalId !== sent.id) continue;
    const refused = await sendNewStep(step.id);
    if (refused) return { id: sent.id, refused };
  }
  return sent;
}

/** Nothing goes by itself any more: the goals have left this phone. */
export const stopSendingGoals = (): void => rounds.stop();
