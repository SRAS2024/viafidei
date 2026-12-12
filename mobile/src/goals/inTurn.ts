import { ApiError } from "@/api/errors";

let last: Promise<unknown> = Promise.resolve();

/**
 * One change to the goals at a time, in the order they were made, so the answer of an earlier
 * one never arrives after a later one's (a step ticked and then removed would come back).
 * `mine`: the member who asked is still the one here. Asked when its turn comes: nothing is
 * sent for someone who has gone.
 */
export function inTurn<T>(mine: () => boolean, run: () => Promise<T>): Promise<T> {
  const turn = last.then(() => {
    if (!mine()) throw new ApiError("unauthorized", 401);
    return run();
  });
  last = turn.catch(() => undefined);
  return turn;
}
