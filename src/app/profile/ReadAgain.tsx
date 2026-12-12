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
 * Back and Forward bring a page as it was last read. Once a refresh is back, every page is
 * read anew when it is next shown; but going to another page stops a refresh still on its
 * way, and then a goal just deleted would still be counted there. So until one is back,
 * each page the reader comes to is read again.
 *
 * It is in the layout, which nothing but a refresh sends again: with it comes a new `readAt`.
 */
export function ReadAgain({ readAt }: { readAt: number }) {
  const page = usePathname();
  const { refresh } = useRouter();
  const lastReadAt = useRef(readAt);

  useEffect(() => {
    if (readAt !== lastReadAt.current) {
      lastReadAt.current = readAt;
      changed = false;
      return;
    }
    // With no connection, a refresh leaves the page for the browser's own error page.
    if (changed && navigator.onLine) refresh();
  }, [page, readAt, refresh]);

  return null;
}
