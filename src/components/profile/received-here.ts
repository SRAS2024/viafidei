import { useState, useSyncExternalStore } from "react";

import type { SacramentKey } from "@/lib/sacraments/received";

/** One record of a sacrament the member has received (Holy Orders may hold more than one). */
export type HeldRecord = { id: string; slug: string };

/**
 * What the member has added or removed here, on a sacrament's page, since the page was
 * loaded. Back and Forward bring a page as it was last read, and its own word can be older
 * than what was pressed since; the later of the two counts (as saved-here.ts does for Save).
 */
type Press = { records: readonly HeldRecord[]; order: number };

const presses = new Map<SacramentKey, Press>();
let order = 0;
/** For each reading of the server, the presses there had been when it was first shown. */
const shownAfter = new WeakMap<object, number>();

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The member's records of a sacrament are now these, at their word. */
export function noteReceived(key: SacramentKey, records: readonly HeldRecord[]): void {
  presses.set(key, { records, order: ++order });
  for (const listener of listeners) listener();
}

/**
 * The member's records of a sacrament: what the server said (`read`), or what was done here
 * since. `reading` is any object that came from the server with `read`; Back brings the same.
 */
export function useReceived(
  key: SacramentKey,
  read: readonly HeldRecord[],
  reading?: object,
): readonly HeldRecord[] {
  const [own] = useState<object>(() => ({}));
  const at = reading ?? own;
  if (!shownAfter.has(at)) shownAfter.set(at, order);
  const press = useSyncExternalStore(
    subscribe,
    () => presses.get(key),
    () => undefined,
  );
  return press && press.order > shownAfter.get(at)! ? press.records : read;
}
