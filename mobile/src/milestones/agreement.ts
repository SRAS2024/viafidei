import { promptAgreement } from "@/account/agreementPrompt";
import { useAccount } from "@/store/account";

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

/** Whether they still wait to be accepted. */
export function agreementWaits(): boolean {
  return useAccount.getState().agreementRequired;
}
