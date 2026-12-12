import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";

import { hourOrFirstPage } from "@/hours/availability";
import { holdLink } from "@/onboarding/heldLink";
import { tabsShowing } from "@/onboarding/gate";
import { routeForIncoming } from "@/routes/links";
import { inOwningTab, openFromOutside, type Nav } from "@/routes/nav";
import { holdVerifyToken } from "@/routes/verifyLink";
import { recordNotifications, startInbox } from "./feed";
import { notificationRoute } from "./open";

/**
 * A reminder's tap opens its prayer, from a cold start or from the background (moved out of
 * app/_layout.tsx in 1.2 so the root layout and this can change apart). Since 1.2 it opens IN
 * My Content as a session (src/inbox/open.ts: Back at the top left, Complete at the top right)
 * and the tap is listed, read, in the notifications inbox; the inbox's other sources start here
 * too (src/inbox/feed.ts). While the tabs are not showing (signed out, or still entering), the
 * link waits (holdLink) and the tabs open it.
 *
 * It opens a moment after the app is in front, whatever happens in that moment: another tab is
 * chosen, the Agreement opens over the tabs, the login turns out to have ended. Only once it has
 * opened (or waits for the tabs) is the tap forgotten.
 */
export function useNotificationTaps(router: Nav): void {
  const tapped = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Read when the page opens: the tab that is open then is another than at the tap.
  const nav = useRef(router);
  useEffect(() => {
    nav.current = router;
  }, [router]);
  useEffect(() => {
    startInbox();
    return () => {
      if (opening.current) clearTimeout(opening.current);
    };
  }, []);
  useEffect(() => {
    if (!tapped) return;
    const n = tapped.notification;
    const id = `${n.request.identifier}|${n.date}`;
    if (handled.current === id) return;
    handled.current = id;
    recordNotifications([n], { read: true });
    const content = n.request.content;
    const url = content.data?.url;
    // A reminder's prayer opens as a session in My Content; anything else at its own page, in
    // the tab that owns it.
    const session = notificationRoute(
      content.data,
      n.request.identifier,
      content.title ?? undefined,
    );
    if (!session && typeof url !== "string") return;
    const path = session ?? inOwningTab(holdVerifyToken(routeForIncoming(url as string)));
    const open = () => {
      opening.current = null;
      // The tab's first page stays under it, so Back returns to Saved; the Agreement or an
      // account page that stands over the tabs closes first.
      if (tabsShowing()) openFromOutside(nav.current, hourOrFirstPage(path));
      else holdLink(path);
      // Handled once: a later launch must not open it again.
      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Older systems keep it; the id check above still stops a repeat in this run.
      }
    };
    // Of two taps in a row the last one opens.
    if (opening.current) clearTimeout(opening.current);
    if (tabsShowing()) opening.current = setTimeout(open, 400);
    else open();
  }, [tapped]);
}
