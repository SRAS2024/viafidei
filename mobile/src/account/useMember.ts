import { useState } from "react";

import { useAccount, type AccountState } from "@/store/account";

export type Member = NonNullable<AccountState["user"]>;

/** The member's name; the email address stands for one that was left empty. */
export function nameOf(member: Pick<Member, "email" | "firstName" | "lastName">): string {
  return `${member.firstName} ${member.lastName}`.trim() || member.email;
}

/**
 * `value` as it was while somebody was signed in. After Log out, a deletion, or the server
 * ending the login, the pages inside the app are drawn for a moment more while the landing
 * takes over (the sign-in wall, src/onboarding/gate.ts): they go on drawing what they drew, so
 * no row or word vanishes and no other page flashes on the way out.
 */
export function useWhileSignedIn<T>(value: T): T {
  const signedIn = useAccount((a) => a.user !== null);
  const [kept, setKept] = useState<{ value: T }>(() => ({ value }));
  if (signedIn && kept.value !== value) setKept({ value });
  return signedIn ? value : kept.value;
}

/**
 * The member a page inside the app is about, kept as above. Null only where nobody was signed
 * in when the page opened. A page of the landing, which stays when the login ends, asks the
 * store itself.
 */
export function useMember(): Member | null {
  return useWhileSignedIn(useAccount((a) => a.user));
}
