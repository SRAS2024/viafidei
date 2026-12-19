/**
 * 1.5 (review): what waits here as gone from the account ("missing") while the account has it all
 * the same. 1.4 took the host's answer, while the website was down (December 2026), for the
 * account's own word that the thing was not there (src/api/errors.ts, hostRefused), and what was
 * written in it waited as a journal or goal of its own, to be saved anew. When the account's list
 * has it after all, it is a change of that thing again, and goes as any other.
 */
import { sameWords } from "./compare";
import type { Waiting } from "./model";
import type { Words } from "./send";

/** Something the account has, and when it was last changed there. */
type Kept = { id: string; updatedAt: string };

/**
 * Pure and tested: what becomes of `waiting` now that the account lists `thing` under its id.
 * Only one that waits as gone ("missing") changes. The account has its words already: nothing
 * waits any more (null). The thing was changed there after it was written here: the member says
 * which words stand, as for any change elsewhere ("changed"). Else it is a change of the thing as
 * it is listed, sent as any other; and the account still refuses it, and the member is asked, if
 * the thing is changed there again before it arrives.
 */
export function listedAgain<F extends object, T extends Kept, W extends Waiting<F, T>>(
  { of }: Pick<Words<F, T>, "of">,
  waiting: W,
  thing: T,
): W | null {
  if (waiting.why !== "missing" || waiting.base || waiting.id !== thing.id) return waiting;
  if (sameWords(waiting.fields, of(thing))) return null;
  const changedThere = Date.parse(thing.updatedAt) > Date.parse(waiting.at);
  return { ...waiting, base: thing, sent: [], why: changedThere ? "changed" : null };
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
