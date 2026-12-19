/**
 * What a member wrote of their goals on this phone and the account does not have yet (1.4), and
 * the rules about it: what the phone kept of it, what is settled when the account answers, what
 * becomes of it when the goal has gone there, and how the pages show the goals with it. All of it
 * is pure and tested; src/store/goals.ts keeps it, send.ts sends it.
 */
import { newId } from "@/api/ids";
import { isText } from "@/store/stored";
import { sameWords } from "@/waiting/compare";
import { isoNow, without, withoutThing, withThing } from "@/waiting/kept";
import { lastKnown } from "@/waiting/listed";
import { inOrder, isChoice, type Waiting, type Waits, type Why } from "@/waiting/model";
import { written } from "@/waiting/send";
import { raw, waitingFrom, whyFrom } from "@/waiting/stored";
import {
  GOAL_WORDS,
  goalFrom,
  storableFields,
  storableGoalText,
  type Goal,
  type GoalFields,
  type GoalHere,
  type GoalStep,
  type GoalTick,
  type GoalWords,
} from "./model";

/** A form's words that were not saved. */
export type GoalDraft = {
  fields: GoalFields;
  /** The words the form had when the writing began. */
  opened: GoalFields;
};

/** A goal that waits: a new one, or a change to one. */
export type WaitingGoal = Waiting<GoalWords, Goal> & {
  /** Already Completed: a new one that is finished as it is made. */
  completed: boolean;
  /** A request to make it finished has gone out, and it is not known whether it arrived. */
  finishing: boolean;
};

/** A new step that waits. One of a goal that waits too follows it. */
export type WaitingStep = {
  id: string;
  goalId: string;
  /** The goal's title, for a goal that this phone may no longer have. */
  goalTitle: string;
  label: string;
  /** Ticked here before the account has it. */
  isCompleted: boolean;
  at: string;
  /** It has gone out, and it is not known whether it arrived. */
  sent: boolean;
  why: Why | null;
};

/** A goal or a step (then with its goal) that was removed here while the account may have it. */
export type Gone = { id: string; goalId: string | null; completed: boolean };

export type UnsentGoals = {
  /** For a new goal under NEW_GOAL, else for the goal with that id. */
  drafts: Record<string, GoalDraft>;
  /** What is typed in a goal's New step and was not added, by goal. */
  steps: Record<string, string>;
  waiting: WaitingGoal[];
  waitingSteps: WaitingStep[];
  gone: Gone[];
  /** Steps ticked here, oldest first; the latest for each step only. */
  ticks: GoalTick[];
};

/** The two lists as the account last gave them. */
export type GoalLists<G extends Goal = Goal> = { current: G[]; completed: G[] };

/** The goals that something was written for here which the account does not have. */
export const writtenFor = ({
  drafts,
  steps,
  waiting,
  waitingSteps,
}: Omit<UnsentGoals, "gone" | "ticks">): Set<string> =>
  new Set([
    ...Object.keys(drafts),
    ...Object.keys(steps),
    ...waiting.map((w) => w.id),
    ...waitingSteps.map((w) => w.goalId),
  ]);

/** The goal with this id, in either list, or null. */
export const inLists = <G extends Goal>({ current, completed }: GoalLists<G>, id: string) =>
  current.find((g) => g.id === id) ?? completed.find((g) => g.id === id) ?? null;

// --- What the phone kept -------------------------------------------------------------------------

const textOrNull = (v: unknown): v is string | null => isText(v) || v === null;

function fieldsFrom(v: unknown): GoalFields | null {
  const f = raw(v);
  return f && isText(f.title) && isText(f.description) && textOrNull(f.dueDate)
    ? { title: f.title, description: f.description, dueDate: f.dueDate }
    : null;
}

function wordsFrom(v: unknown): GoalWords | null {
  const f = raw(v);
  return f && isText(f.title) && textOrNull(f.description) && textOrNull(f.dueDate)
    ? { title: f.title, description: f.description, dueDate: f.dueDate }
    : null;
}

const rows = (v: unknown): Record<string, unknown>[] =>
  (Array.isArray(v) ? (v as unknown[]) : []).map(raw).filter((x) => x !== null);

const draftsFrom = (v: unknown): Record<string, GoalDraft> =>
  Object.fromEntries(
    Object.entries(raw(v) ?? {}).flatMap(([key, x]) => {
      const fields = fieldsFrom(raw(x)?.fields);
      const opened = fieldsFrom(raw(x)?.opened);
      return fields && opened ? [[key, { fields, opened }] as const] : [];
    }),
  );

const typedFrom = (v: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries(raw(v) ?? {}).filter((e): e is [string, string] => isText(e[1]) && e[1] !== ""),
  );

const stepsFrom = (v: unknown): WaitingStep[] =>
  rows(v).flatMap(({ id, goalId, goalTitle, label, isCompleted, at, sent, why }) =>
    isText(id) && isText(goalId) && isText(label)
      ? [
          {
            id,
            goalId,
            goalTitle: isText(goalTitle) ? goalTitle : "",
            label,
            isCompleted: isCompleted === true,
            at: isText(at) ? at : "",
            sent: sent === true,
            why: whyFrom(why),
          },
        ]
      : [],
  );

const goneFrom = (v: unknown): Gone[] =>
  rows(v).flatMap(({ id, goalId, completed }) =>
    isText(id)
      ? [{ id, goalId: isText(goalId) ? goalId : null, completed: completed === true }]
      : [],
  );

const ticksFrom = (v: unknown): GoalTick[] =>
  rows(v).flatMap(({ goalId, stepId, isCompleted }) =>
    isText(goalId) && isText(stepId) ? [{ goalId, stepId, isCompleted: isCompleted === true }] : [],
  );

/** What was kept of it, as far as it is whole. */
export const unsentGoalsFrom = (p: Record<string, unknown>): UnsentGoals => ({
  drafts: draftsFrom(p.drafts),
  steps: typedFrom(p.steps),
  waiting: waitingFrom(p.waiting, wordsFrom, goalFrom, (w) => ({
    completed: w.completed === true,
    finishing: w.finishing === true,
  })),
  waitingSteps: stepsFrom(p.waitingSteps),
  gone: goneFrom(p.gone),
  ticks: ticksFrom(p.ticks),
});

// --- What is settled when the account answers ------------------------------------------------------

/** `words` after what was written in a form and never saved; a title is never left empty. */
function withDraft(words: GoalWords, { fields, opened }: GoalDraft): GoalWords {
  const next = written(words, storableFields(fields), storableFields(opened));
  return { ...next, title: next.title || words.title };
}

export const withTick = (ticks: readonly GoalTick[], tick: GoalTick): GoalTick[] => [
  ...ticks.filter((k) => k.stepId !== tick.stepId),
  tick,
];

/** A step added here to `goal`. */
export const newStep = (
  goal: Pick<Goal, "id" | "title">,
  label: string,
  id: string = newId(),
): WaitingStep => ({
  id,
  goalId: goal.id,
  goalTitle: goal.title,
  label,
  isCompleted: false,
  at: isoNow(),
  sent: false,
  why: null,
});

type Settling = Omit<UnsentGoals, "gone"> & {
  /** Counts the ticks made here, so the sync is asked for each. */
  edits: number;
};

/**
 * What still waits once the account says `goal`. A new goal or a step whose answer was lost is
 * there after all (its id is), as it was written: it waits no longer. A goal that is finished can
 * only be read: what was written for it and did not arrive, saved or not, waits for the member to
 * say what is to become of it.
 */
export function settled(s: Settling, goal: Goal): Settling {
  let { drafts, steps, ticks, edits, waiting, waitingSteps } = s;
  const finished = goal.status === "completed";
  const now = GOAL_WORDS.of(goal);
  const own = waiting.find((w) => w.id === goal.id);
  if (own && !own.base && sameWords(own.fields, now) && (finished || !own.completed)) {
    waiting = withoutThing(waiting, goal.id);
  }
  for (const step of waitingSteps.filter((w) => w.goalId === goal.id)) {
    const there = goal.checklist.find((x) => x.id === step.id);
    if (there?.label !== step.label) continue;
    waitingSteps = withoutThing(waitingSteps, step.id);
    if (there.isCompleted === step.isCompleted || finished) continue;
    const { id: stepId, isCompleted } = step;
    ticks = withTick(ticks, { goalId: goal.id, stepId, isCompleted });
    edits += 1;
  }
  if (!finished) return { drafts, steps, ticks, edits, waiting, waitingSteps };

  if (ticks.some((k) => k.goalId === goal.id)) ticks = ticks.filter((k) => k.goalId !== goal.id);
  const draft = drafts[goal.id];
  if (draft || (own?.base && own.why !== "completed")) {
    const before = own?.fields ?? now;
    const fields = draft ? withDraft(before, draft) : before;
    drafts = without(drafts, goal.id);
    waiting = sameWords(fields, now)
      ? withoutThing(waiting, goal.id)
      : withThing(waiting, {
          id: goal.id,
          fields,
          base: own?.base ?? GOAL_WORDS.on(goal, draft ? storableFields(draft.opened) : before),
          at: own?.at ?? isoNow(),
          sent: own?.sent ?? [],
          why: "completed",
          completed: false,
          finishing: false,
        });
  }
  const typed = storableGoalText(steps[goal.id] ?? "");
  if (goal.id in steps) steps = without(steps, goal.id);
  if (typed) waitingSteps = [...waitingSteps, newStep(goal, typed)];
  if (waitingSteps.some((w) => w.goalId === goal.id && w.why !== "completed")) {
    waitingSteps = waitingSteps.map((w) =>
      w.goalId === goal.id ? { ...w, why: "completed" as const } : w,
    );
  }
  return { drafts, steps, ticks, edits, waiting, waitingSteps };
}

/**
 * What is left of a goal that has gone from the account. Without anything of it that was written
 * here and did not arrive, nothing is; else it becomes a goal that waits for the member to say
 * what is to become of it, whole, with its steps. It keeps what its words were written over, and
 * the account's time of the newest version this phone had (lastKnown): should the account list
 * it again, that says whether it was changed there meanwhile (src/waiting/listed.ts). Null for a
 * goal that the account never had: it cannot have gone from there.
 */
export function withoutGoal<S extends GoalLists & UnsentGoals>(
  s: S,
  id: string,
): (GoalLists & Omit<UnsentGoals, "gone">) | null {
  const own = s.waiting.find((w) => w.id === id);
  if (own && !own.base) return null;
  const goal = inLists<Goal>(s, id) ?? own?.base ?? null;
  const draft = s.drafts[id];
  const typed = storableGoalText(s.steps[id] ?? "");
  const added = s.waitingSteps.filter((w) => w.goalId === id);
  const left = {
    current: withoutThing(s.current, id),
    completed: withoutThing(s.completed, id),
    drafts: without(s.drafts, id),
    steps: without(s.steps, id),
    ticks: s.ticks.filter((k) => k.goalId !== id),
    waiting: s.waiting,
    waitingSteps: s.waitingSteps,
  };
  if (!own && !draft && !typed && !added.length) return left;
  const title = goal?.title ?? draft?.opened.title ?? (added[0]?.goalTitle || added[0]?.label);
  const before = own?.fields ??
    (goal && GOAL_WORDS.of(goal)) ?? { title: title || typed, description: null, dueDate: null };
  const fields = draft ? withDraft(before, draft) : before;
  const anew = { id, title: fields.title };
  const ticked = (step: GoalStep) =>
    s.ticks.find((k) => k.stepId === step.id)?.isCompleted ?? step.isCompleted;
  const over =
    own?.base ?? (goal && (draft ? GOAL_WORDS.on(goal, storableFields(draft.opened)) : goal));
  return {
    ...left,
    waiting: withThing(s.waiting, {
      id,
      fields,
      base: null,
      at: own?.at ?? isoNow(),
      sent: [],
      why: "missing",
      completed: false,
      finishing: false,
      ...lastKnown(over, goal),
    }),
    waitingSteps: [
      ...s.waitingSteps.filter((w) => w.goalId !== id),
      ...(goal?.checklist ?? [])
        .filter((step) => !added.some((w) => w.id === step.id))
        .map((step) => ({
          ...newStep(anew, step.label, step.id),
          isCompleted: ticked(step),
          // Before the ones that were added here.
          at: goal?.createdAt ?? "",
        })),
      ...added.map((w) => ({ ...w, sent: false, why: null })),
      ...(typed ? [newStep(anew, typed)] : []),
    ],
  };
}

// --- The goals as the pages show them -------------------------------------------------------------

/**
 * Changed or finished elsewhere too, or not known not to be changed there ("unsure"): the
 * account's words are read, not this phone's.
 */
const readThere = (why: Why | null): boolean => isChoice(why) || why === "completed";

const waitsAs = ({ base, why }: WaitingGoal): Waits => ({ is: base ? "change" : "new", why });

/** A goal that the account has not given this phone: a new one, or one whose list is on its way. */
function byItself(w: WaitingGoal): GoalHere {
  const { id, fields, base, at, completed } = w;
  const anew: Goal = {
    id,
    ...fields,
    status: completed ? "completed" : "active",
    completedAt: completed ? at : null,
    checklist: [],
    createdAt: at,
    updatedAt: at,
  };
  return { ...(base ?? anew), ...fields, waits: waitsAs(w) };
}

/**
 * The two lists with what waits here in its place: new goals and changed ones first, the latest
 * of them before the others, then the rest in the account's order; new steps after the others.
 */
export function listsWith(
  current: Goal[],
  completed: Goal[],
  waiting: WaitingGoal[],
  waitingSteps: WaitingStep[],
  gone: Gone[],
): GoalLists<GoalHere> {
  if (!waiting.length && !waitingSteps.length && !gone.length) return { current, completed };
  const left = new Set(gone.map((g) => g.id));
  const over = (goal: Goal): GoalHere => {
    const own = waiting.find((w) => w.id === goal.id);
    if (!own) return goal;
    return { ...goal, ...(readThere(own.why) ? null : own.fields), waits: waitsAs(own) };
  };
  const withSteps = (goal: GoalHere): GoalHere => {
    const more = inOrder(waitingSteps.filter((w) => w.goalId === goal.id));
    // A finished one has the steps it was finished with, and says that others were written.
    if (goal.status === "completed") {
      const waits = goal.waits ?? { is: "change", why: "completed" };
      return more.length ? { ...goal, waits } : goal;
    }
    if (!more.length && !goal.checklist.some((x) => left.has(x.id))) return goal;
    const steps = more.map(({ id, label, isCompleted, why }): GoalStep => ({
      id,
      label,
      isCompleted,
      waits: { is: "new", why },
    }));
    return { ...goal, checklist: [...goal.checklist.filter((x) => !left.has(x.id)), ...steps] };
  };
  const at = new Map(waiting.filter((w) => !readThere(w.why)).map((w) => [w.id, w.at]));
  const alone = waiting.filter((w) => !inLists({ current, completed }, w.id)).reverse();
  const list = (goals: Goal[], finished: boolean): GoalHere[] =>
    [
      ...alone.map(byItself).filter((g) => (g.status === "completed") === finished),
      ...goals.filter((g) => !left.has(g.id)).map(over),
    ]
      .map(withSteps)
      .sort((a, b) => {
        const [one, two] = [at.get(a.id) ?? "", at.get(b.id) ?? ""];
        return one < two ? 1 : one > two ? -1 : 0;
      });
  return { current: list(current, false), completed: list(completed, true) };
}
