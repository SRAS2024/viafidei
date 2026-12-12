import { stillTheirs } from "@/account/theirOwn";
import { getMilestonesApi, milestoneFailure } from "@/api/milestones";
import { useAccount } from "@/store/account";
import { useMilestones } from "@/store/milestones";
import { inOrder, isSettled, type Sent } from "@/waiting/model";
import { refusal, roundsOf, type Refusal } from "@/waiting/rounds";
import { MemberLeft, refusedOutright } from "@/waiting/send";
import { takingTurns } from "@/waiting/turns";
import type { Milestone } from "./model";
import { saysTheSame, type WaitingMilestone } from "./unsent";

/** The milestones' changes, one at a time. */
export const inTurn = takingTurns();

const store = () => useMilestones.getState();
const waitingOf = (slug: string) => store().waiting.find((w) => w.id === slug);

/** The signed-in member, as far as the milestones here are theirs. */
function member(): { mine: () => boolean } | null {
  const me = useAccount.getState().user?.id;
  return me && store().owner === me ? { mine: () => stillTheirs(useMilestones, me) } : null;
}

/**
 * Records one. The account keeps what a slug was first recorded with: when a try was sent before
 * and its answer was lost, it may have the words of that one, and they have been changed here
 * since. That milestone is removed then, which frees its slug, and the words of now are recorded
 * under it. Whatever stops half way, the next try ends the same: one milestone, in these words.
 */
async function record(w: WaitingMilestone): Promise<Milestone> {
  const api = getMilestonesApi();
  if (w.tier !== "personal") return api.recordPreset(w.tier, w.id);
  const there = await api.recordPersonal(w.id, w);
  if (!w.sent || saysTheSame(there, w)) return there;
  await api.remove(there.id);
  return api.recordPersonal(w.id, w);
}

/** Sends one that waits, until the account has what is written of it now. */
async function send(slug: string): Promise<Refusal | null> {
  const me = member();
  if (!me) return { why: "signed_out" };
  try {
    await inTurn(me.mine, async () => {
      for (let w = waitingOf(slug); w; w = waitingOf(slug)) {
        const notTaken = store().sending(slug);
        try {
          const milestone = await record(w);
          if (!me.mine()) throw new MemberLeft();
          store().arrived(w, milestone);
        } catch (e) {
          if (me.mine() && refusedOutright(e)) notTaken();
          throw e;
        }
      }
    });
    return null;
  } catch (e) {
    if (!me.mine()) return { why: "signed_out" };
    const why = milestoneFailure(e);
    store().setWhy(slug, why === "offline" ? null : why);
    // A server without milestones yet takes none: their page says so.
    if (why === "unavailable") store().setUnavailable(true);
    return refusal(e, why);
  }
}

/** Takes one away from the account, which may have it from a try whose answer was lost. */
async function tellGone(slug: string): Promise<Refusal | null> {
  const me = member();
  if (!me) return { why: "signed_out" };
  try {
    await inTurn(me.mine, async () => {
      const api = getMilestonesApi();
      const known = store().items.find((m) => m.slug === slug);
      const there = known ?? (await api.list()).find((m) => m.slug === slug);
      if (there) await api.remove(there.id);
    });
    if (!me.mine()) return { why: "signed_out" };
    store().told(slug);
    return null;
  } catch (e) {
    return me.mine() ? refusal(e, milestoneFailure(e)) : { why: "signed_out" };
  }
}

const rounds = roundsOf({
  next: (seen) => {
    if (!member()) return null;
    const { gone, waiting } = store();
    const told = gone.find((slug) => !seen.has(`gone ${slug}`));
    if (told) return { key: `gone ${told}`, send: () => tellGone(told) };
    const next = inOrder(waiting).find((w) => !seen.has(w.id) && !isSettled(w.why));
    return next ? { key: next.id, send: () => send(next.id) } : null;
  },
  rest: () => {
    const { gone, waiting } = store();
    if (!gone.length && waiting.every((w) => isSettled(w.why))) return "done";
    return member() ? "later" : "held";
  },
});

/**
 * Sends the milestones that wait, in the order they were recorded, each once, and tells the
 * account which of them were removed here. It is asked at launch, on each return to the app, when
 * the internet is back and before the login on this phone ends (src/sync/account.ts).
 */
export const sendWaitingMilestones = (): Promise<Sent> => rounds.now();

/** Sends the one that the member has just recorded, before any other. */
export const sendMilestone = (slug: string): Promise<Refusal | null> =>
  rounds.one(() => send(slug));

/** Nothing goes by itself any more: the milestones have left this phone. */
export const stopSendingMilestones = (): void => rounds.stop();
