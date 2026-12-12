import { claimBy, claimFor, SIGNED_OUT, stillTheirs, type Ended } from "@/account/theirOwn";
import { getMilestonesApi, milestoneFailure, type MilestoneFailure } from "@/api/milestones";
import { findMilestone, milestonesHere, NEW_MILESTONE, useMilestones } from "@/store/milestones";
import type { Refusal } from "@/waiting/rounds";
import { savedIn, type Saved } from "@/waiting/send";
import type { Form } from "@/waiting/useSaving";
import {
  newPersonalSlug,
  storableWords,
  type Milestone,
  type MilestonePreset,
  type MilestoneWords,
} from "./model";
import { inTurn, sendMilestone, sendWaitingMilestones } from "./send";
import { saysTheSame, type MilestoneHere } from "./unsent";

export type Outcome<T = undefined> = Ended<T, MilestoneFailure>;

const store = () => useMilestones.getState();
const claim = () => claimFor(useMilestones);
const stillMine = (me: string) => stillTheirs(useMilestones, me);

/** The list being asked for, and for whom: the pages and the Goals pages share one request. */
let asking: { me: string; run: Promise<Outcome<MilestoneHere[]>> } | null = null;

/**
 * Asks the server for the list. A failure keeps what is on the phone: the page shows the copy
 * it has and says why it is not newer, and a server with no milestones yet says so calmly.
 */
export function refreshMilestones(): Promise<Outcome<MilestoneHere[]>> {
  const me = claim();
  if (!me) return Promise.resolve(SIGNED_OUT);
  if (asking?.me === me) return asking.run;
  const run = ask(me).finally(() => {
    if (asking?.run === run) asking = null;
  });
  asking = { me, run };
  return run;
}

/**
 * A list that was asked for before something was recorded or removed may not know of it, so it is
 * asked for again: an old answer never undoes what the member has just done.
 */
async function ask(me: string): Promise<Outcome<MilestoneHere[]>> {
  for (;;) {
    const before = store().changes;
    try {
      const items = await getMilestonesApi().list();
      if (!stillMine(me)) return SIGNED_OUT;
      if (store().changes !== before) continue;
      store().setList(items);
      store().setUnavailable(false);
      return { ok: true, value: milestonesHere(store()) };
    } catch (e) {
      return failed(me, e);
    }
  }
}

/** A call that did not work: an older server is remembered, so the page says so calmly. */
function failed(me: string, e: unknown): Extract<Outcome, { ok: false }> {
  if (!stillMine(me)) return SIGNED_OUT;
  const failure = milestoneFailure(e);
  if (failure === "unavailable") store().setUnavailable(true);
  return { ok: false, failure };
}

/**
 * The Goals pages finished a goal, and the server made its milestone: the kept list is out of
 * date. With the milestone itself (when the caller has it) the page shows it at once; either way
 * the list is asked for again, quietly: what cannot be reached now is asked for when the page is
 * next shown.
 */
export function noteChanged(milestone?: Milestone): void {
  if (!claim()) return;
  if (milestone) store().upsert(milestone);
  else store().outdate();
  void refreshMilestones();
}

// --- Recording one -------------------------------------------------------------------------------

/** How it stands with the one under `slug` once it was sent, and `refused` came of that. */
async function stands(slug: string, refused: Refusal | null): Promise<Saved<MilestoneHere>> {
  const here = () => findMilestone(store(), slug);
  const milestone = here();
  if (!milestone || refused?.why === "signed_out") return SIGNED_OUT;
  if (!refused || refused.why === "offline" || !milestone.waits) {
    return savedIn(useMilestones, here);
  }
  return { ok: false, failure: refused.why, id: slug };
}

/**
 * Records one of the website's presets: on this phone first, where it stands in the list from
 * then on, then in the account, unless it has to wait for the internet. Pressed twice, or sent
 * again because its answer was lost, it is recorded once: the server answers with the one that is
 * there. One that the account refuses stays, with why.
 */
export async function recordPreset(preset: MilestonePreset): Promise<Saved<MilestoneHere>> {
  if (!claim()) return SIGNED_OUT;
  const { slug, tier, title } = preset;
  store().wait({ id: slug, tier, title, description: null });
  return stands(slug, await sendMilestone(slug));
}

/** Keeps unsaved words on the phone (null: none), for the member who opened the page only. */
export function keepDraft(userId: string | null, key: string, words: MilestoneWords | null): void {
  if (claimBy(useMilestones, userId)) store().setDraft(key, words);
}

/**
 * Records a personal milestone, in the same way. `id`: the slug of the one whose words these are
 * from now on, which waits here; null for a new one.
 */
export async function savePersonal({
  fields,
  id,
}: Pick<Form<MilestoneWords>, "fields" | "id">): Promise<Saved<MilestoneHere>> {
  if (!claim()) return SIGNED_OUT;
  const words = { tier: "personal" as const, ...storableWords(fields) };
  store().setDraft(id ?? NEW_MILESTONE, null);
  const there = id ? findMilestone(store(), id) : null;
  if (there && !there.waits && saysTheSame(there, words)) return { ok: true, value: there };
  const slug = id ?? newPersonalSlug();
  store().wait({ id: slug, ...words });
  return stands(slug, await sendMilestone(slug));
}

/** Sends one that waits now: Try again. */
export async function sendMilestoneAgain(slug: string): Promise<Saved<MilestoneHere>> {
  if (!claim()) return SIGNED_OUT;
  return stands(slug, await sendMilestone(slug));
}

// --- Removing one --------------------------------------------------------------------------------

/**
 * Removes a milestone. One that only this phone has goes at once; one that the account has needs
 * the internet for it (the server answers the same when it is already gone). The goal it came
 * from stays finished, and its preset can be recorded again.
 */
export async function removeMilestone(milestone: Pick<Milestone, "id" | "slug">): Promise<Outcome> {
  const me = claim();
  if (!me) return SIGNED_OUT;
  const { slug } = milestone;
  // It may have gone to the account while the question stood there.
  const now = findMilestone(store(), slug);
  if (now?.waits) {
    store().drop(slug);
    // A try whose answer was lost may have recorded it: the account is told.
    void sendWaitingMilestones();
    return { ok: true, value: undefined };
  }
  const { id } = now ?? milestone;
  try {
    await inTurn(
      () => stillMine(me),
      () => getMilestonesApi().remove(id),
    );
    if (!stillMine(me)) return SIGNED_OUT;
    store().remove(id);
    return { ok: true, value: undefined };
  } catch (e) {
    return failed(me, e);
  }
}

/** Tests only: no list is being asked for, as in a fresh start. */
export function resetMilestonesForTests(): void {
  asking = null;
}
