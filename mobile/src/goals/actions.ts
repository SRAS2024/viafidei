import { claimBy, claimFor, SIGNED_OUT, stillTheirs, type Ended } from "@/account/theirOwn";
import { getGoalsApi, goalFailure, type GoalFailure } from "@/api/goals";
import { newId } from "@/api/ids";
import { writeJournal } from "@/journal/actions";
import type { JournalFields, JournalHere } from "@/journal/model";
import { sendWaitingJournals } from "@/journal/send";
import { milestonesChanged } from "@/milestones/changed";
import {
  accountGoal,
  findGoal,
  goalDeleted,
  goalGone,
  NEW_GOAL,
  newGoalOf,
  useGoals,
} from "@/store/goals";
import { useJournals } from "@/store/journals";
import { sendGoalTicks } from "@/sync/account";
import { onto } from "@/waiting/compare";
import { isChoice, isSettled, type Why } from "@/waiting/model";
import { changeOf, savedIn, written, type Saved } from "@/waiting/send";
import { inTurn } from "./inTurn";
import {
  GOAL_WORDS,
  storableFields,
  storableGoalText,
  waitsOf,
  type Goal,
  type GoalFields,
  type GoalHere,
  type GoalList,
} from "./model";
import { sendAllOf, sendGoal, sendNewStep, sendWaitingGoals } from "./send";
import { writtenFor, type GoalDraft } from "./unsent";

/** Why something asked for a goal was not done. */
export type GoalProblem = Why | "offline";
export type Outcome<T = unknown> = Ended<T, GoalProblem>;

const store = () => useGoals.getState();
const claim = () => claimFor(useGoals);
const waitingOf = (id: string) => store().waiting.find((w) => w.id === id);

/**
 * Asks the server for the signed-in member, whose goals the phone's copy is claimed for first.
 * `keep` takes the answer; `failed` hears why there was none, and is waited for. Neither runs
 * once the member has gone (stillTheirs). `route`: what is asked is the goals' own address
 * (goalFailure).
 */
async function asMember<T>(
  ask: (mine: () => boolean) => Promise<T>,
  keep: (answer: T) => void,
  failed: (failure: GoalFailure) => unknown = () => undefined,
  route = false,
): Promise<Outcome<T>> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const mine = () => stillTheirs(useGoals, me);
  try {
    const answer = await ask(mine);
    if (!mine()) return SIGNED_OUT;
    keep(answer);
    return { ok: true, value: answer };
  } catch (e) {
    if (!mine()) return SIGNED_OUT;
    const failure = goalFailure(e, route);
    if (failure === "unavailable") store().setUnavailable(true);
    await failed(failure);
    return mine() ? { ok: false, failure } : SIGNED_OUT;
  }
}

// --- Reading -------------------------------------------------------------------------------------

/** The goals that wait as gone from the account. */
const missingGoals = () => store().waiting.flatMap((w) => (w.why === "missing" ? [w.id] : []));

/**
 * One of the two lists, from the server; the phone's copy stays when it cannot be had. What was
 * changed here after it was asked stays as it was changed. A goal that is in neither list any
 * more, while something that was written for it here waits, is asked for by itself: what is to
 * become of that depends on whether the goal is still there.
 */
export async function refreshGoals(list: GoalList): Promise<Outcome> {
  const asked = store().changes;
  const result = await asMember(
    () => getGoalsApi().list(list),
    (goals) => {
      const missing = missingGoals();
      store().setList(list, goals, asked);
      store().setUnavailable(false);
      // 1.5: what waited as gone from the account, which lists it after all, goes now.
      if (missing.some((id) => !missingGoals().includes(id))) void sendWaitingGoals();
    },
    undefined,
    true,
  );
  if (!result.ok) return result;
  const elsewhere = store()[list === "current" ? "completed" : "current"];
  const known = new Set([...result.value, ...elsewhere].map((g) => g.id));
  for (const id of writtenFor(store())) if (id !== NEW_GOAL && !known.has(id)) await loadGoal(id);
  return result;
}

/**
 * One goal, from the server; the phone's copy stays when it cannot be had, unless it has gone.
 * One that is only on this phone so far is not asked for.
 */
export async function loadGoal(id: string): Promise<Outcome> {
  if (newGoalOf(id)) return { ok: true, value: undefined };
  const asked = store().changes;
  return asMember(
    () => getGoalsApi().get(id),
    (goal) => store().keep(goal, "read", asked),
    (failure) => {
      if (failure === "missing") goalGone(id);
    },
  );
}

/**
 * After a refusal that says the goal has gone, or was finished elsewhere, it is read again
 * before the refusal is told, so the page then shows it as it is.
 */
async function settle(id: string, failure: GoalFailure): Promise<void> {
  if (failure === "missing" || failure === "completed") await loadGoal(id);
}

// --- Writing -------------------------------------------------------------------------------------

/**
 * Keeps what a form has that is not saved (null: nothing) for the member who opened the form
 * only. What was written for a goal that has gone, or was finished meanwhile, waits for the
 * member to say what is to become of it (src/goals/unsent.ts): its form would not open any more.
 */
export function keepGoalDraft(me: string | null, key: string, draft: GoalDraft | null): void {
  if (!claimBy(useGoals, me)) return;
  store().setDraft(key, draft);
  if (!draft || key === NEW_GOAL) return;
  const goal = accountGoal(store(), key);
  if (goal?.status === "completed") store().keep(goal, "read");
  else if (!findGoal(store(), key)) goalGone(key);
}

/** What a form saves. */
export type GoalSave = {
  fields: GoalFields;
  /** The words the form had when the writing began; what differs from them was changed here. */
  opened: GoalFields;
  /** The goal the page opened with; null for a new one. */
  goal: Goal | null;
  /** What it is saved as: the goal's id, or the one that an earlier save of this form got. */
  id: string | null;
  /** Already Completed: a new one that is finished as it is made. */
  completed: boolean;
};

/** What waits once this is saved; null when it says nothing that the account does not have. */
function toWait(save: GoalSave): Parameters<ReturnType<typeof store>["wait"]>[0] | null {
  const { id, goal, completed } = save;
  const fields = storableFields(save.fields);
  const opened = storableFields(save.opened);
  const own = id ? waitingOf(id) : undefined;
  if (own) {
    const words = written(own.fields, fields, opened);
    return { ...own, fields: words, completed: completed && !own.base };
  }
  const opening = goal?.id === id ? goal : null;
  const there = id ? (accountGoal(store(), id) ?? opening) : null;
  if (!there) return { id: newId(), fields, base: null, completed };
  const change = changeOf(GOAL_WORDS, there, fields, opened);
  return change && { id: there.id, ...change, completed: false };
}

/**
 * Start Goal, Already Completed, and Edit's Save: the goal is saved on this phone first, where it
 * stands in its list from then on, then in the account, unless it has to wait for the internet.
 * Only what was changed is sent, so a change made elsewhere to the rest stays. One that the
 * account refuses keeps its words and why (src/waiting/model.ts), so the form, or its page later,
 * says so and goes on from there.
 *
 * One that waits as gone from the account ("missing") keeps that reason with the form's words,
 * and goes as Save as a new goal on its page does (sendGoalAgain): asked for by its id first.
 * Polish lane data, round 4: the form's Save and Save as a new goal made it a new one, made anew
 * under its id; the account that has it after all answered with the goal as it stood, and the
 * words written here were lost (without the internet, by itself later, with no word).
 */
export async function saveGoal(save: GoalSave): Promise<Saved<GoalHere>> {
  if (!claim()) return SIGNED_OUT;
  const waiting = toWait(save);
  const gone = waiting !== null && waitingOf(waiting.id)?.why === "missing";
  if (gone) store().rewrite(waiting.id, waiting.fields);
  else if (waiting) store().wait(waiting);
  store().setDraft(save.id ?? NEW_GOAL, null);
  if (gone) return sendGoalAgain(waiting.id);
  if (waiting) return sendSaved(waiting.id);
  return { ok: true, value: findGoal(store(), save.id!) ?? save.goal! };
}

/**
 * How it stands with the goal `id`, its words and its steps, once what waits of it was sent and
 * `refused` came of that: one of which nothing waits is the account's, whatever was said of it.
 */
async function stands(
  id: string,
  refused: { why: GoalProblem | "signed_out" } | null,
): Promise<Saved<GoalHere>> {
  const here = () => {
    const goal = findGoal(store(), id);
    return goal && { ...goal, waits: waitsOf(goal) };
  };
  const goal = here();
  if (!goal || refused?.why === "signed_out") return SIGNED_OUT;
  if (!refused || refused.why === "offline" || !goal.waits) return savedIn(useGoals, here);
  return { ok: false, failure: refused.why, id };
}

async function sendSaved(id: string): Promise<Saved<GoalHere>> {
  const { id: last, refused } = await sendGoal(id);
  return stands(last, refused);
}

/**
 * Sends what waits of a goal now, with its steps: Try again. One that has gone from the account
 * goes as a new one (Save as a new goal, on its page or its form: saveGoal).
 */
export async function sendGoalAgain(id: string): Promise<Saved<GoalHere>> {
  if (!claim()) return SIGNED_OUT;
  const own = waitingOf(id);
  if (own?.why === "missing") {
    // 1.5: asked for by its id first, as a journal is (src/journal/actions.ts, sendAgain): the
    // account that has it after all makes it a change of it again, with its steps; one that 1.4
    // kept so waits for the member to say which words stand ("unsure": it is not sent).
    const read = await asMember(
      () => getGoalsApi().get(id),
      (goal) => store().keep(goal, "read"),
    );
    if (!read.ok) {
      if (read.failure === "signed_out") return SIGNED_OUT;
      if (read.failure === "agreement") return { ok: false, failure: "agreement", id };
      // Not answered (offline), or refused for too many at once or a fault of the server: it stays
      // as it was, and the member is told why (polish lane data: 1.5 said "offline" for all).
      if (read.failure === "offline") return { ok: false, failure: "offline", id };
      if (read.failure !== "missing")
        return { ok: false, failure: read.failure, id, asItWas: true };
      store().wait(own);
    }
  }
  const { id: last, refused } = await sendAllOf(id);
  return stands(last, refused);
}

/**
 * The goal was changed elsewhere too, and the member's own words are to stand: what they changed
 * goes over what the account says now; the rest stays as it is there.
 */
export async function keepMine(id: string): Promise<Saved<GoalHere>> {
  const own = waitingOf(id);
  if (!claim() || !own) return SIGNED_OUT;
  const newest = accountGoal(store(), id);
  if (own.base && newest) {
    const change = { mine: own.fields, base: GOAL_WORDS.of(own.base) };
    store().wait({ ...own, fields: onto(change, GOAL_WORDS.of(newest)).mine, base: newest });
  }
  return sendSaved(id);
}

/** The same from the form, with the words that are in it. */
export async function saveMine(save: GoalSave): Promise<Saved<GoalHere>> {
  if (!claim()) return SIGNED_OUT;
  const waiting = toWait(save);
  if (!waiting || !isChoice(waitingOf(waiting.id)?.why ?? null)) return saveGoal(save);
  store().wait(waiting);
  store().setDraft(waiting.id, null);
  return keepMine(waiting.id);
}

/** The member lets go of what waits for a goal here: the goal is what the account has. */
export function discardMine(id: string): void {
  if (claim()) store().letGo(id);
}

/**
 * What was written for a goal that was finished meanwhile is kept as an entry of its journal
 * (`fields`: src/goals/words.ts, asJournal).
 */
export async function keepAsJournal(
  id: string,
  fields: JournalFields,
): Promise<Saved<JournalHere>> {
  if (!claim()) return SIGNED_OUT;
  const saving = writeJournal(fields, id);
  // It is an entry that waits by now: nothing of it is lost with this.
  store().letGo(id);
  return saving;
}

// --- What can be done with one -------------------------------------------------------------------

/**
 * Brings all that waits of a goal to the account, before something that can only be asked of one
 * that is whole there. Gives its id there, or why it could not be.
 */
async function brought(id: string): Promise<Outcome<string>> {
  const { id: last, refused } = await sendAllOf(id);
  if (!refused) return { ok: true, value: last };
  return refused.why === "signed_out" ? SIGNED_OUT : { ok: false, failure: refused.why };
}

/**
 * Finishes a goal: it becomes a milestone too, and can no longer be changed. What was written and
 * ticked here is sent first; when that cannot be, the goal stays as it is.
 */
export async function completeGoal(id: string): Promise<Outcome> {
  const there = await brought(id);
  if (!there.ok) return there;
  const goalId = there.value;
  const waiting = () => store().ticks.some((k) => k.goalId === goalId);
  if (waiting()) {
    const failure = await sendGoalTicks();
    if (waiting()) return { ok: false, failure: failure ?? "server" };
  }
  return asMember(
    (mine) => inTurn(mine, () => getGoalsApi().complete(goalId)),
    ({ goal }) => {
      store().keep(goal, "latest");
      milestonesChanged();
    },
    (failure) => settle(goalId, failure),
  );
}

/**
 * Archive puts a goal away; Restore brings it back to In progress. What waits of it goes first; a
 * change on which the member has to decide does not stop it, where the account has the goal.
 */
export async function setArchived(id: string, archived: boolean): Promise<Outcome> {
  const there = await brought(id);
  const undecided =
    !there.ok &&
    (there.failure === "changed" || there.failure === "unsure" || there.failure === "invalid");
  if (!there.ok && !(undecided && !newGoalOf(id))) return there;
  const goalId = there.ok ? there.value : id;
  const api = getGoalsApi();
  return asMember(
    (mine) => inTurn(mine, () => (archived ? api.archive(goalId) : api.restore(goalId))),
    (goal) => store().keep(goal, "latest"),
    (failure) => settle(goalId, failure),
  );
}

/**
 * Deletes a goal. One that only this phone has goes at once; one that the account has needs the
 * internet for it.
 */
export async function deleteGoal(id: string): Promise<Outcome> {
  if (newGoalOf(id)) {
    if (!claim()) return SIGNED_OUT;
    store().drop(id);
    useJournals.getState().letGoalGo(id);
    // A try whose answer was lost may have made it: the account is told. Its entries do not
    // have to wait for it any more.
    void sendWaitingGoals().then(sendWaitingJournals);
    return { ok: true, value: undefined };
  }
  return asMember(
    (mine) => inTurn(mine, () => getGoalsApi().remove(id)),
    () => goalDeleted(id),
  );
}

// --- Its steps -----------------------------------------------------------------------------------

/** A step ticked or unticked: drawn at once, and sent as soon as it can be (src/sync/account.ts). */
export function tickStep(goalId: string, stepId: string, isCompleted: boolean): void {
  if (claim()) store().tick({ goalId, stepId, isCompleted });
}

/** Keeps what is typed in a goal's New step ("" for nothing). */
export function writeStep(goalId: string, label: string): void {
  if (claim()) store().setStep(goalId, label);
}

/**
 * Add step: what is typed in New step stands in the goal at once, and goes to the account after
 * its goal. Gives the goal as it stands then; a step that was refused waits with it
 * (sendGoalAgain).
 */
export async function addStep(goalId: string): Promise<Saved<GoalHere>> {
  if (!claim()) return SIGNED_OUT;
  const id = newId();
  store().waitStep({ id, goalId, label: storableGoalText(store().steps[goalId] ?? "") });
  store().setStep(goalId, "");
  const before = newGoalOf(goalId);
  if (!before) return stands(goalId, await sendNewStep(id));
  return isSettled(before.why) ? stands(goalId, null) : sendGoalAgain(goalId);
}

/** Removes a step: one that only this phone has at once, else in the account. */
export async function removeStep(goalId: string, stepId: string): Promise<Outcome> {
  if (store().waitingSteps.some((w) => w.id === stepId)) {
    if (!claim()) return SIGNED_OUT;
    store().drop(stepId);
    void sendWaitingGoals();
    return { ok: true, value: undefined };
  }
  return asMember(
    (mine) => inTurn(mine, () => getGoalsApi().removeStep(goalId, stepId)),
    () => store().removeStep(goalId, stepId),
    (failure) => settle(goalId, failure),
  );
}
