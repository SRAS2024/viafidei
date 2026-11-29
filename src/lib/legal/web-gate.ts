import { redirect } from "next/navigation";

import { agreementStatusFor } from "./acceptance";

/** Where the acceptance screen is, with where to go after it. */
export function agreementAcceptPath(next: string | null | undefined): string {
  return next ? `/agreement/accept?next=${encodeURIComponent(next)}` : "/agreement/accept";
}

/**
 * For a member's own pages (profile, favorites, journal, goals, milestones): a member
 * who has not accepted the current Agreement is sent to the acceptance screen first,
 * then back. Settings is never gated, so deleting the account always works. A database
 * hiccup lets the page through rather than lock the member out.
 */
export async function requireAgreementForPage(
  userId: string | null | undefined,
  here: string,
): Promise<void> {
  if (!userId) return;
  const status = await agreementStatusFor(userId, "web").catch(() => null);
  if (status?.required) redirect(agreementAcceptPath(here));
}
