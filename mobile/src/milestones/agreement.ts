import { promptAgreement } from "@/account/agreementPrompt";
import { useAccount } from "@/store/account";
import { AFTER_RETURN_MS } from "./say";

/** The page with the current Terms & Conditions to accept, over whatever is shown. */
export const AGREEMENT_PATH = "/account/agreement";

/**
 * The server held a milestone until the current Terms & Conditions are accepted: the account is
 * held, as for its other writes, and they are shown now. Not only the first time, as for the
 * sync's own writes (src/sync/account.ts): the member asked for this one. True when they open
 * (false just after they were shown for something else: the page has its own way to them).
 */
export function showAgreement(): boolean {
  useAccount.getState().setAgreementRequired(true);
  return promptAgreement("held-write");
}

/** What the server held, by what it is about: the latest of each. */
const waiting = new Map<string, () => void>();
let stopWatching: (() => void) | null = null;

/**
 * Has `run` done once the member accepts them, as the app says it will: wherever they are by
 * then, since the page they pressed on may have been left before the answer came. It comes after
 * the page beneath has its cursor back and the acceptance has been said. Signing out drops it.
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
    }, AFTER_RETURN_MS);
  });
}

/** It is being sent again, or its words have changed: what waited is not done any more. */
export function noLongerWaits(what: string): void {
  waiting.delete(what);
}
