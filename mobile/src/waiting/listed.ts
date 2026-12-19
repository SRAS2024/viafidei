/**
 * 1.5 (review): what waits here as gone from the account ("missing") while the account has it all
 * the same. 1.4 took the host's answer, while the website was down (December 2026), for the
 * account's own word that the thing was not there (src/api/errors.ts, hostRefused), and what was
 * written in it waited as a journal or goal of its own, to be saved anew. When the account's list
 * has it after all, it is a change of that thing again, and goes as any other.
 *
 * Polish lane data: whether it was changed there meanwhile is known from the account's own times
 * alone: the one it lists now, against the newest this phone had when the thing was taken for gone
 * (`seen`). 1.5 compared the phone's clock with the account's, and a phone whose clock was ahead
 * sent what was written here over newer words; and it took the thing as listed now for what the
 * writing was over, so that all of the newer words that differed were written over.
 */
import { sameWords } from "./compare";
import type { Waiting } from "./model";
import type { Words } from "./send";

/** Something the account has, and when it was last changed there. */
type Kept = { id: string; updatedAt: string };

/** The account's time of `kept`, as a number; NaN when there is none that can be read. */
const timeOf = (at: string | undefined): number => (at ? Date.parse(at) : NaN);

/**
 * Pure and tested: what one taken for gone keeps of the account (Waiting's `was` and `seen`): what
 * it was written over, and the newest of the account's times that this phone had of it.
 */
export function lastKnown<T extends Kept>(
  was: T | null | undefined,
  ...had: (Kept | null | undefined)[]
): { was?: T; seen?: string } {
  let seen: string | undefined;
  for (const kept of [was, ...had]) {
    const at = kept?.updatedAt;
    if (Number.isFinite(timeOf(at)) && !(timeOf(at) <= timeOf(seen))) seen = at;
  }
  return { ...(was ? { was } : null), ...(seen ? { seen } : null) };
}

/**
 * Pure and tested: what becomes of `waiting` now that the account lists `thing` under its id.
 * Only one that waits as gone ("missing") changes. The account has its words already, or nothing
 * of them was changed here: nothing waits any more (null). Else it is a change again, of what it
 * was written over (`was`). Listed with a later time than the newest this phone had (`seen`), or
 * kept without one (by 1.4), it may have been changed there meanwhile: the member says which words
 * stand, as for any change elsewhere ("changed"). Else it is sent as any other; and the account
 * still refuses it, and the member is asked, if the thing was changed there since.
 */
export function listedAgain<F extends object, T extends Kept, W extends Waiting<F, T>>(
  { of }: Pick<Words<F, T>, "of">,
  waiting: W,
  thing: T,
): W | null {
  if (waiting.why !== "missing" || waiting.base || waiting.id !== thing.id) return waiting;
  const { was, seen } = waiting;
  if (sameWords(waiting.fields, of(thing))) return null;
  if (was && sameWords(waiting.fields, of(was))) return null;
  const unchanged = timeOf(thing.updatedAt) <= timeOf(seen);
  const again: W = { ...waiting, base: was ?? thing, sent: [], why: unchanged ? null : "changed" };
  // What was kept for this alone goes with its being taken for gone.
  delete again.was;
  delete again.seen;
  return again;
}

/** Pure and tested: `waiting` with each that `listed` has again (listedAgain); the same if none. */
export function backInTheList<F extends object, T extends Kept, W extends Waiting<F, T>>(
  words: Pick<Words<F, T>, "of">,
  waiting: W[],
  listed: readonly T[],
): W[] {
  const there = new Map(listed.map((thing) => [thing.id, thing]));
  if (!waiting.some((w) => w.why === "missing" && there.has(w.id))) return waiting;
  return waiting.flatMap((w) => {
    const thing = there.get(w.id);
    if (!thing) return [w];
    const now = listedAgain(words, w, thing);
    return now ? [now] : [];
  });
}
