"use client";

import { useSyncExternalStore } from "react";

/** False on the server and during hydration, true after: whether a control is driven by script, or is still the plain link or form it starts as. */
const subscribeToNothing = () => () => undefined;

export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}
