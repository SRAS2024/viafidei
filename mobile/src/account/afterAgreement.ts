import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

import { useAccount } from "@/store/account";
import { showAgreement } from "@/sync/account";

/**
 * What the server holds until the member accepts the current Terms & Conditions (403
 * agreement_required: isAgreementHold in src/api/errors.ts), and what is done once they have.
 * They are always shown the same way, showAgreement in src/sync/account.ts. Two things can
 * follow: what a page goes on with when the member is back on it (useAfterAgreement), and what
 * the app has promised to do wherever they are by then (whenAccepted).
 */

/**
 * For a page whose change the server held. The function it gives back shows the Agreement; once
 * the member is back with it accepted, `again` runs, so what they asked for is done without
 * asking twice. Closed without accepting, nothing runs: the page goes on saying why it waits.
 * The page is only just back by then: what comes of `again` is said with announceAfterClosing,
 * or the page's own move of the screen reader cuts it off.
 */
export function useAfterAgreement(): (again: () => void) => void {
  const waiting = useRef<(() => void) | null>(null);
  useFocusEffect(
    useCallback(() => {
      const again = waiting.current;
      waiting.current = null;
      const { user, agreementRequired } = useAccount.getState();
      if (again && user && !agreementRequired) again();
    }, []),
  );
  return useCallback((again) => {
    waiting.current = again;
    showAgreement();
  }, []);
}

/**
 * What waited is done this long after the acceptance: the page beneath has its cursor back, and
 * the Agreement's page, as it closed, has said that it was accepted.
 */
const AFTER_ACCEPTING_MS = 900;

/** What the server held, by what it is about: the latest of each. */
const waiting = new Map<string, () => void>();
let stopWatching: (() => void) | null = null;

/**
 * Has `run` done once the member accepts, here or on the website, now or later: wherever they
 * are by then, since the page they pressed on may have been left before the answer came.
 * Signing out drops it.
 */
export function whenAccepted(what: string, run: () => void): void {
  waiting.set(what, run);
  const me = useAccount.getState().user?.id;
  stopWatching ??= useAccount.subscribe(({ user, agreementRequired }) => {
    const here = user?.id === me;
    if (here && agreementRequired) return;
    stopWatching?.();
    stopWatching = null;
    if (!here) return waiting.clear();
    setTimeout(() => {
      const runs = [...waiting.values()];
      waiting.clear();
      if (useAccount.getState().user?.id === me) for (const each of runs) each();
    }, AFTER_ACCEPTING_MS);
  });
}

/** It is being sent again, or its words have changed: what waited is not done any more. */
export function noLongerWaits(what: string): void {
  waiting.delete(what);
}
