import { routeForIncoming } from "@/routes/links";

/**
 * Every link that opens the app (universal links, App Links, viafidei://, notifications)
 * passes through here first: only the website's known page shapes reach the router.
 * Never throws: anything unexpected opens Today.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return routeForIncoming(path);
  } catch {
    return "/";
  }
}
