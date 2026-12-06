import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";

import { holdLink } from "@/onboarding/heldLink";
import { tabsShowing } from "@/onboarding/gate";
import { routeForIncoming } from "@/routes/links";
import { inOwningTab, type Nav } from "@/routes/nav";
import { holdVerifyToken } from "@/routes/verifyLink";

/**
 * A reminder's tap opens its screen, from a cold start or from the background (moved out of
 * app/_layout.tsx in 1.2 so the root layout and this can change apart). While the tabs are not
 * showing (signed out, or still entering), the link waits (holdLink) and the tabs open it.
 */
export function useNotificationTaps(router: Nav): void {
  const tapped = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!tapped) return;
    const id = `${tapped.notification.request.identifier}|${tapped.notification.date}`;
    if (handled.current === id) return;
    handled.current = id;
    const url = tapped.notification.request.content.data?.url;
    if (typeof url !== "string") return;
    // It opens in the tab that owns its content.
    const path = inOwningTab(holdVerifyToken(routeForIncoming(url)));
    const forget = () => {
      // Handled once: a later launch must not open it again.
      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Older systems keep it; the id check above still stops a repeat in this run.
      }
    };
    if (!tabsShowing()) {
      holdLink(path);
      forget();
      return;
    }
    const timer = setTimeout(() => {
      router.push(path);
      forget();
    }, 400);
    return () => clearTimeout(timer);
  }, [tapped, router]);
}
