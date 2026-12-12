import { stillSignedIn, useAccount } from "@/store/account";

/**
 * What goals, journals and milestones share: each is the member's alone, kept in a store that
 * knows whose it is (`owner`) and is emptied when the account leaves the phone
 * (src/account/index.ts).
 */

/**
 * How something asked of the server for the member ended. "signed_out": nobody is signed in, or
 * the member who asked has gone meanwhile: nothing is kept, and there is nobody to tell.
 */
export type Ended<T, Failure extends string> =
  { ok: true; value: T } | { ok: false; failure: Failure | "signed_out" };

export const SIGNED_OUT = { ok: false, failure: "signed_out" } as const;

type TheirOwn = { getState: () => { owner: string | null; claim: (userId: string) => void } };

/** The signed-in member's id, or null. What `store` has is claimed for them first. */
export function claimFor(store: TheirOwn): string | null {
  const user = useAccount.getState().user;
  if (!user) return null;
  store.getState().claim(user.id);
  return user.id;
}

/**
 * Whether the member who opened a page (`userId`) is still the one here; `store` is claimed for
 * them first. A form that closes because its account signed out keeps nothing as it goes.
 */
export function claimBy(store: TheirOwn, userId: string | null): boolean {
  return stillSignedIn(userId) && claimFor(store) !== null;
}

/**
 * The member who asked is still the one here, and what `store` has is still theirs. An answer
 * that arrives after they signed out (or their account was deleted) is not written: the phone
 * forgot what was theirs when they left, and nothing may bring it back for the next person.
 */
export function stillTheirs(store: TheirOwn, userId: string): boolean {
  return stillSignedIn(userId) && store.getState().owner === userId;
}
