import { routeForIncoming } from "@/routes/links";
import { holdVerifyToken } from "@/routes/verifyLink";

/**
 * Every link that opens the app (universal links, App Links, viafidei://, notifications)
 * passes through here first: only the website's known page shapes reach the router.
 * A "Verify email" link's token is kept in memory for its screen, never put in the route.
 * Never throws, never logs the address: anything unexpected opens Today.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return holdVerifyToken(routeForIncoming(path));
  } catch {
    return "/";
  }
}
