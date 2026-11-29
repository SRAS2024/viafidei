import { requireUser } from "@/lib/auth";
import { authenticateAccessToken } from "@/lib/auth/app-session";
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
 * longer) valid, or cannot be checked. The token is the app's access token
 * (vfa_..., docs/api-v1.md §7), looked up by the api lane's authenticateAccessToken;
 * /api/v1/support treats a null here as a visitor, never as a refusal.
 */
export async function memberFromBearer(token: string): Promise<SupportMember | null> {
  try {
    const signedIn = await authenticateAccessToken(token);
    return signedIn ? supportMemberFrom(signedIn.user) : null;
  } catch (error) {
    logger.warn("support.bearer_lookup_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
