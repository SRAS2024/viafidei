"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/** Whether something was changed here that the pages kept for Back and Forward may not show. */
let changed = false;

/** The server has changed something that the member's pages show. */
export function noteChange() {
  changed = true;
}

/**
 * What the window is told when a refresh brought nothing and the page was left as it is:
 * scripts/webpack/router-refresh-keeps-page-loader.js.
 */
export const REFRESH_LOST = "vf:refresh-lost";

/** How soon a lost refresh is asked for again. Each further one waits twice as long. */
const ASK_AGAIN_MS = 1_000;
const ASK_AGAIN_AT_MOST_MS = 30_000;

/**
 * Back and Forward bring a page as it was last read. Once a refresh is back, every page is
 * read anew when it is next shown; but going to another page stops a refresh still on its
 * way, and then a goal just deleted would still be counted there. So until one is back,
 * each page the reader comes to is read again.
 *
 * A refresh can also be lost: the line was weak for a moment, or the server was starting
 * anew. A milestone just recorded is not in its list yet then, so the page is read again a
 * little later, and at once when the connection is back.
 *
 * It is in the layout, which nothing but a refresh sends again: with it comes a new `readAt`.
 */
export function ReadAgain({ readAt }: { readAt: number }) {
  const page = usePathname();
  const { refresh } = useRouter();
  const lastReadAt = useRef(readAt);
  const wait = useRef(ASK_AGAIN_MS);

  useEffect(() => {
    if (readAt !== lastReadAt.current) {
      lastReadAt.current = readAt;
      wait.current = ASK_AGAIN_MS;
      changed = false;
      return;
    }
    if (changed && navigator.onLine) refresh();
  }, [page, readAt, refresh]);

  useEffect(() => {
    let later: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      clearTimeout(later);
      if (changed && navigator.onLine) refresh();
    };
    const askLater = () => {
      clearTimeout(later);
      later = setTimeout(ask, wait.current);
      wait.current = Math.min(wait.current * 2, ASK_AGAIN_AT_MOST_MS);
    };
    window.addEventListener(REFRESH_LOST, askLater);
    window.addEventListener("online", ask);
    return () => {
      clearTimeout(later);
      window.removeEventListener(REFRESH_LOST, askLater);
      window.removeEventListener("online", ask);
    };
  }, [refresh]);

  return null;
}
