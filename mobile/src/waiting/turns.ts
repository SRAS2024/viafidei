import { ApiError } from "@/api/errors";

/** Runs something when its turn comes, and gives what it gives. */
export type InTurn = <T>(mine: () => boolean, run: () => Promise<T>) => Promise<T>;

/**
 * A row of requests about one kind of thing: one at a time, in the order they were asked for, so
 * the answer of an earlier one never arrives after a later one's (something changed and then
 * removed would come back), and nothing is sent twice at once. `mine`: the member who asked is
 * still the one here. It is asked when the turn comes: nothing is sent for someone who has gone.
 */
export function takingTurns(): InTurn {
  let last: Promise<unknown> = Promise.resolve();
  return (mine, run) => {
    const turn = last.then(() => {
      if (!mine()) throw new ApiError("unauthorized", 401);
      return run();
    });
    last = turn.catch(() => undefined);
    return turn;
  };
}
