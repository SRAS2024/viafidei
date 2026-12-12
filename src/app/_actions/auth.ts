"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { revokeCurrentAdminSession } from "@/lib/auth/admin-session";
import { revokeWebSession } from "@/lib/auth/web-session";
import { writeAudit } from "@/lib/audit";
import { clearPreferenceCookies } from "@/lib/i18n/preference-cookies";

/**
 * Sign-out as a Server Action.
 *
 * Why an action instead of a route handler: a plain POST form to
 * /api/auth/logout returns a 303, which the browser follows with a fresh
 * GET — but the Next.js client Router Cache holds the previously rendered
 * RSC payload for the layout (which contains the Header), so the visible
 * "signed in" Header lingers until the user hard-refreshes. A Server
 * Action paired with `redirect()` from `next/navigation` invalidates the
 * router cache as part of the action contract, so the redirected page
 * renders against an empty session immediately and the Header flips to
 * "signed out" without a manual refresh. `revalidatePath("/", "layout")`
 * also clears any cached layout segments so deep links rendered after the
 * sign-out reflect the new state.
 *
 * Also clears the per-browser preference cookies (theme / rite / locale)
 * so the next visitor in the same browser starts on the app's defaults
 * instead of inheriting the previous account's choices.
 *
 * The /api/auth/logout route handler is kept for tests and for any
 * non-form caller that still posts there.
 */
export async function logoutAction() {
  const session = await getSession();
  // No-op for an ordinary user (no admin session id on the cookie); for an
  // administrator it kills the server-side row before the cookie goes.
  await revokeCurrentAdminSession("logout");
  // Ends the reader's sign-in on the server, so a copy of the cookie stops working too.
  await revokeWebSession(session).catch(() => undefined);
  session.destroy();
  await clearPreferenceCookies();
  revalidatePath("/", "layout");
  redirect("/");
}

/**
 * Admin sign-out as a Server Action. Same router-cache rationale as the
 * user-side `logoutAction`. Also writes an audit row so the operator can
 * see who signed out and when.
 */
export async function adminLogoutAction() {
  const session = await getSession();
  const username = session.userEmail;
  // Before destroy(): the helper reads adminSessionId off the current session.
  await revokeCurrentAdminSession("logout");
  session.destroy();
  if (username) {
    await writeAudit({
      action: "admin.logout",
      entityType: "Session",
      entityId: "admin",
      actorUsername: username,
    });
  }
  await clearPreferenceCookies();
  revalidatePath("/", "layout");
  redirect("/admin/login");
}
