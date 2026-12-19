import { stillTheirs } from "@/account/theirOwn";
import { ApiError } from "@/api/errors";
import { getJournalApi, journalFailure } from "@/api/journal";
import { useAccount } from "@/store/account";
import { newGoalOf } from "@/store/goals";
import { useJournals } from "@/store/journals";
import { inOrder, isSettled, type Sent } from "@/waiting/model";
import { refusal, roundsOf, type Refusal } from "@/waiting/rounds";
import { ChangedElsewhere, MemberChooses, MemberLeft, sendThing, type Side } from "@/waiting/send";
import { takingTurns } from "@/waiting/turns";
import { JOURNAL_WORDS, type JournalEntry, type JournalFields } from "./model";
import type { WaitingJournal } from "./unsent";

/** The journals' changes, one at a time. */
const inTurn = takingTurns();

const store = () => useJournals.getState();
const waitingOf = (id: string) => store().waiting.find((w) => w.id === id);

/** The signed-in member, as far as the journals here are theirs. */
function member(): { mine: () => boolean } | null {
  const me = useAccount.getState().user?.id;
  return me && store().owner === me ? { mine: () => stillTheirs(useJournals, me) } : null;
}

/**
 * Writes a new entry. One whose goal was deleted meanwhile is kept without it (the answer's
 * `goalId` says so, and the page tells the member).
 */
async function make({ id, fields, goalId }: WaitingJournal): Promise<JournalEntry> {
  const api = getJournalApi();
  return api.create({ id, ...fields, ...(goalId ? { goalId } : {}) }).catch((e: unknown) => {
    if (!(goalId && e instanceof ApiError && e.status === 404)) throw e;
    return api.create({ id, ...fields });
  });
}

const side: Side<JournalFields, JournalEntry, WaitingJournal> = {
  words: JOURNAL_WORDS,
  find: waitingOf,
  kept: (id) => store().entries.find((e) => e.id === id) ?? null,
  make,
  change: ({ id, updatedAt }, words) =>
    getJournalApi().update(id, { ...words, ...(updatedAt ? { baseUpdatedAt: updatedAt } : {}) }),
  read: (id) => getJournalApi().get(id),
  keep: (entry) => store().upsert(entry),
  sending: (id, words) => store().sending(id, words),
  arrived: (id, words, entry) => store().arrived(id, words, entry),
  rename: (id) => store().rename(id),
};

/** Why a journal did not go, and what its store has to know of it. */
function refused(e: unknown, id: string): Refusal {
  if (e instanceof MemberLeft || !member()) return { why: "signed_out" };
  if (e instanceof ChangedElsewhere) {
    store().setWhy(id, "changed");
    return { why: "changed" };
  }
  // Kept by 1.4, and the account has it: it waits for the member as it is (sendThing).
  if (e instanceof MemberChooses) return { why: "unsure" };
  const isNew = !waitingOf(id)?.base;
  const why = journalFailure(e, isNew);
  if (why === "missing") store().lost(id);
  else store().setWhy(id, why === "offline" ? null : why);
  // A server without journals yet takes none: their list says so.
  if (why === "unavailable") store().setUnavailable(true);
  return refusal(e, why);
}

/** Sends one that waits: the id it has in the end, and why it did not go (null: it is there). */
async function send(id: string): Promise<{ id: string; refused: Refusal | null }> {
  const me = member();
  if (!me) return { id, refused: { why: "signed_out" } };
  try {
    const { id: last, error } = await inTurn(me.mine, () => sendThing(side, id, me.mine));
    return { id: last, refused: error === undefined ? null : refused(error, last) };
  } catch (e) {
    return { id, refused: refused(e, id) };
  }
}

/** Tells the account that one is gone (it answers the same when it never had it). */
export async function tellGone(id: string): Promise<Refusal | null> {
  const me = member();
  if (!me) return { why: "signed_out" };
  try {
    await inTurn(me.mine, () => getJournalApi().remove(id));
    if (!me.mine()) return { why: "signed_out" };
    store().remove(id);
    return null;
  } catch (e) {
    return me.mine() ? refusal(e, journalFailure(e, false)) : { why: "signed_out" };
  }
}

/** The goal that a new entry has to follow, while that one is not in the account yet. */
export const goalBefore = ({ base, goalId }: Pick<WaitingJournal, "base" | "goalId">) =>
  base || !goalId ? undefined : newGoalOf(goalId);

const rounds = roundsOf({
  next: (seen) => {
    if (!member()) return null;
    const { gone, waiting } = store();
    const told = gone.find((id) => !seen.has(`gone ${id}`));
    if (told) return { key: `gone ${told}`, send: () => tellGone(told) };
    const next = inOrder(waiting).find(
      (w) => !seen.has(w.id) && !isSettled(w.why) && !goalBefore(w),
    );
    return next ? { key: next.id, send: async () => (await send(next.id)).refused } : null;
  },
  rest: () => {
    const { gone, waiting } = store();
    const isLeft = (w: WaitingJournal) =>
      !isSettled(w.why) && !isSettled(goalBefore(w)?.why ?? null);
    if (!gone.length && !waiting.some(isLeft)) return "done";
    return member() ? "later" : "held";
  },
});

/**
 * Sends the journals that wait, in the order they were saved, each once, and tells the account
 * which of them were removed here. It is asked at launch, on each return to the app, when the
 * internet is back and before the login on this phone ends (src/sync/account.ts).
 */
export const sendWaitingJournals = (): Promise<Sent> => rounds.now();

/** Sends the one that the member has just saved, before any other. */
export async function sendJournal(id: string): Promise<{ id: string; refused: Refusal | null }> {
  let last = id;
  const refused = await rounds.one(async () => {
    const sent = await send(id);
    last = sent.id;
    return sent.refused;
  });
  return { id: last, refused };
}

/** Nothing goes by itself any more: the journals have left this phone. */
export const stopSendingJournals = (): void => rounds.stop();
