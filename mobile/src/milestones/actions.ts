import {
  getMilestonesApi,
  milestoneFailure,
  type MilestoneFailure,
  type MilestonesApi,
} from "@/api/milestones";
import { useAccount } from "@/store/account";
import { useMilestones, type MilestoneDraft } from "@/store/milestones";
import {
  saysTheSame,
  storableWords,
  type Milestone,
  type MilestonePreset,
  type MilestoneWords,
} from "./model";

/**
 * How something asked of the server ended. "signed_out": nobody is signed in, or the member who
 * asked has gone meanwhile: nothing is kept, and there is nobody to tell.
 */
export type Outcome<T = undefined> =
  { ok: true; value: T } | { ok: false; failure: MilestoneFailure | "signed_out" };

const SIGNED_OUT = { ok: false, failure: "signed_out" } as const;

/** The signed-in member's id (the phone's milestones are claimed for them first), or null. */
function claim(): string | null {
  const user = useAccount.getState().user;
  if (!user) return null;
  useMilestones.getState().claim(user.id);
  return user.id;
}

/**
 * The member who asked is still the one here, and the milestones are still theirs. An answer
 * that arrives after they signed out (or their account was deleted) is not written: the phone
 * forgot their milestones when they left, and nothing may bring them back for the next person.
 */
function stillMine(userId: string): boolean {
  return useAccount.getState().user?.id === userId && useMilestones.getState().owner === userId;
}

/**
 * Counts the changes the server has answered (and those made on the Goals pages). A list that
 * was asked for before one of them may not have it, so it is asked for again: an old answer
 * never undoes what the member has just done.
 */
let changes = 0;

/** The list being asked for, and for whom: the pages and the Goals pages share one request. */
let asking: { me: string; run: Promise<Outcome<Milestone[]>> } | null = null;

/**
 * Asks the server for the list. A failure keeps what is on the phone: the page shows the copy
 * it has and says why it is not newer, and a server with no milestones yet says so calmly.
 */
export function refreshMilestones(): Promise<Outcome<Milestone[]>> {
  const me = claim();
  if (!me) return Promise.resolve(SIGNED_OUT);
  if (asking?.me === me) return asking.run;
  const run = ask(me).finally(() => {
    if (asking?.run === run) asking = null;
  });
  asking = { me, run };
  return run;
}

async function ask(me: string): Promise<Outcome<Milestone[]>> {
  for (;;) {
    const before = changes;
    try {
      const items = await getMilestonesApi().list();
      if (!stillMine(me)) return SIGNED_OUT;
      if (changes !== before) continue;
      const store = useMilestones.getState();
      store.setList(items);
      store.setUnavailable(false);
      return { ok: true, value: useMilestones.getState().items };
    } catch (e) {
      return failed(me, e);
    }
  }
}

/** A call that did not work: an older server is remembered, so the page says so calmly. */
function failed(me: string, e: unknown): Extract<Outcome, { ok: false }> {
  if (!stillMine(me)) return SIGNED_OUT;
  const failure = milestoneFailure(e);
  if (failure === "unavailable") useMilestones.getState().setUnavailable(true);
  return { ok: false, failure };
}

function keep(milestone: Milestone): void {
  changes += 1;
  const store = useMilestones.getState();
  store.upsert(milestone);
  store.setUnavailable(false);
}

function drop(id: string): void {
  changes += 1;
  useMilestones.getState().remove(id);
}

/**
 * The Goals pages finished a goal, and the server made its milestone: the kept list is out of
 * date. With the milestone itself (when the caller has it) the page shows it at once; either way
 * the list is asked for again, quietly: what cannot be reached now is asked for when the page is
 * next shown.
 */
export function noteChanged(milestone?: Milestone): void {
  if (!claim()) return;
  changes += 1;
  if (milestone) useMilestones.getState().upsert(milestone);
  void refreshMilestones();
}

/**
 * Records one of the website's presets. Pressed twice, or sent again because its answer was
 * lost, it is recorded once: the server answers with the one that is there.
 */
export async function recordPreset(preset: MilestonePreset): Promise<Outcome<Milestone>> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  try {
    const milestone = await getMilestonesApi().recordPreset(preset.tier, preset.slug);
    if (!stillMine(me)) return SIGNED_OUT;
    keep(milestone);
    return { ok: true, value: milestone };
  } catch (e) {
    return failed(me, e);
  }
}

/**
 * Keeps unsaved words on the phone (null: none to keep) for the member who opened the page only:
 * a form that closes because its account signed out writes nothing as it goes.
 */
export function keepDraft(userId: string | null, draft: MilestoneDraft | null): void {
  if (userId === null || useAccount.getState().user?.id !== userId) return;
  useMilestones.getState().claim(userId);
  useMilestones.getState().setDraft(draft);
}

/**
 * Records a personal milestone in the words of the member who opened the page, under the slug
 * made for them then. The words stay on the phone as a draft until the server has them.
 */
export async function savePersonal(
  userId: string | null,
  slug: string,
  words: MilestoneWords,
): Promise<Outcome<Milestone>> {
  const me = claim();
  if (!me || me !== userId) return SIGNED_OUT;
  useMilestones.getState().setDraft({ slug, ...words });
  try {
    const milestone = await recordWords(me, getMilestonesApi(), slug, words);
    if (!milestone) return SIGNED_OUT;
    keep(milestone);
    useMilestones.getState().setDraft(null);
    return { ok: true, value: milestone };
  } catch (e) {
    return failed(me, e);
  }
}

/**
 * The server keeps what a slug was first recorded with. When an earlier try arrived after all
 * (only its answer was lost) and the member has changed the words since, the server answers with
 * the earlier ones: that milestone is removed, which frees its slug, and the words as they are
 * now are recorded under it. Whatever stops half way, the next try ends the same: one milestone,
 * in the latest words. Null: the member has gone meanwhile.
 */
async function recordWords(
  me: string,
  api: MilestonesApi,
  slug: string,
  words: MilestoneWords,
): Promise<Milestone | null> {
  const kept = storableWords(words);
  const recorded = await api.recordPersonal(slug, kept);
  if (!stillMine(me)) return null;
  if (saysTheSame(recorded, words)) return recorded;
  await api.remove(recorded.id);
  if (!stillMine(me)) return null;
  drop(recorded.id);
  const again = await api.recordPersonal(slug, kept);
  return stillMine(me) ? again : null;
}

/**
 * Removes a milestone (the server answers the same when it is already gone). The goal it came
 * from stays finished, and its preset can be recorded again.
 */
export async function removeMilestone(id: string): Promise<Outcome> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  try {
    await getMilestonesApi().remove(id);
    if (!stillMine(me)) return SIGNED_OUT;
    drop(id);
    return { ok: true, value: undefined };
  } catch (e) {
    return failed(me, e);
  }
}

/** Tests only: no list is being asked for, as in a fresh start. */
export function resetMilestonesForTests(): void {
  asking = null;
}
