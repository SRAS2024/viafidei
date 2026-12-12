import { useState, useSyncExternalStore } from "react";

import { noteChange } from "@/app/profile/ReadAgain";

/**
 * What the reader has favorited or removed here since the page was loaded. Back and Forward
 * bring an item's page as it was last read, and its own word for the button can be older than
 * what was pressed since, on that page or in Profile > Favorites. The later of the two counts.
 */
type Press = { saved: boolean; order: number };

const presses = new Map<string, Press>();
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

/** The server has favorited an item, or removed it, at the reader's word. */
export function noteSaved(kind: string, slug: string, saved: boolean): void {
  presses.set(`${kind}/${slug}`, { saved, order: ++order });
  // The member's own pages count and list the favorites.
  noteChange();
  for (const listener of listeners) listener();
}

/**
 * Whether an item is a favorite: what the server said (`read`), or what was pressed since.
 * `reading` is any object that came from the server with `read`; Back brings the same one.
 */
export function useSaved(kind: string, slug: string, read: boolean, reading?: object): boolean {
  const [own] = useState<object>(() => ({}));
  const key = reading ?? own;
  if (!shownAfter.has(key)) shownAfter.set(key, order);
  const press = useSyncExternalStore(
    subscribe,
    () => presses.get(`${kind}/${slug}`),
    () => undefined,
  );
  return press && press.order > shownAfter.get(key)! ? press.saved : read;
}
