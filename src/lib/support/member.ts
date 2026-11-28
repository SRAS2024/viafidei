import { requireUser } from "@/lib/auth";
import { logger } from "@/lib/observability";
import type { SupportMember } from "./handle";

/**
 * Who is asking, when they are signed in. The Support page and /api/support read the
 * site's session cookie; the apps' /api/v1/support reads a bearer token.
 */

type AccountRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  language: string;
};

export function supportMemberFrom(user: AccountRow): SupportMember {
  return {
    id: user.id,
    name: `${user.firstName} ${user.lastName}`.replace(/\s+/g, " ").trim(),
    email: user.email,
    language: user.language,
  };
}

/** The signed-in member of the site, or null (also when the account cannot be read). */
export async function memberFromSession(): Promise<SupportMember | null> {
  try {
    const user = await requireUser();
    return user ? supportMemberFrom(user) : null;
  } catch (error) {
    logger.warn("support.member_lookup_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * The member an app's bearer token belongs to, or null when the token is not (or no
 * longer) valid.
 *
 * The api lane (owner's item 27: revocable, database-backed app tokens) owns token
 * lookup. Until it lands no token is valid, so an app sends support requests
 * anonymously, under the same limits as a visitor (/api/v1/support treats a null here
 * as a visitor, never as a refusal). When it lands, replace this body
 * with its lookup, e.g. `const user = await userFromAppToken(token); return user ?
 * supportMemberFrom(user) : null;`.
 */
export async function memberFromBearer(token: string): Promise<SupportMember | null> {
  void token;
  return null;
}
