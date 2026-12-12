import { AccountGoneError } from "@/lib/db/member";

import { jsonError } from "./responses";

/**
 * A website route that changes a member's own things. When their account is deleted while the
 * request is on its way (in another tab, or in an app), nothing of it is kept, and the answer
 * is the one a visitor who is not logged in gets: the login has ended with the account.
 */
export function memberRoute<Args extends [Request, ...unknown[]]>(
  handler: (...args: Args) => Promise<Response>,
  loggedOut: (req: Args[0]) => Response = () => jsonError("unauthorized"),
): (...args: Args) => Promise<Response> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof AccountGoneError) return loggedOut(args[0]);
      throw error;
    }
  };
}
