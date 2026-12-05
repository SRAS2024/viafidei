import { placeIncoming } from "@/onboarding/heldLink";
import { routeForIncoming } from "@/routes/links";
import { inOwningTab } from "@/routes/nav";
import { holdVerifyToken } from "@/routes/verifyLink";

/**
 * Every link that opens the app (universal links, App Links, viafidei://, notifications)
 * passes through here first: only the website's known page shapes reach the router, and
 * each opens in the tab that owns its content (a prayer or a saint in Prayers, a parish in
 * Parish, an Hour in Today), with that tab's first page under it for Back.
 * A "Verify email" link's token is kept in memory for its screen, never put in the route.
 * On a fresh install a content link waits until the first-open flow is over (DESIGN-1.1 §3.1);
 * a verify-email link opens over it.
 * Never throws, never logs the address: anything unexpected opens Today.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string | Promise<string> {
  let route: string;
  try {
    route = inOwningTab(holdVerifyToken(routeForIncoming(path)));
  } catch {
    return "/";
  }
  try {
    return placeIncoming(route);
  } catch {
    return route;
  }
}
