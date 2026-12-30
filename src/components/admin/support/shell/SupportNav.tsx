"use client";

import { usePathname } from "next/navigation";

import {
  BACK_TO_ADMIN,
  SUPPORT_NAV_LABEL,
  navItems,
  ticketCount,
  type SupportCounts,
} from "./model";

/**
 * The Support sidebar, in place of the admin sidebar while the Support area is open: the back
 * arrow "<" (named "Back to admin", to the Dashboard), then Queue, Mine, Escalated, Closed,
 * History and Spam.
 *
 * A Client Component only to know which list is open: the current path is the browser's fact,
 * and the open list is marked `aria-current="page"` (the server's HTML has it too). A count is
 * read once, as words after the name ("Queue, 4 tickets"): that phrase is the only text it puts
 * in the page, and the number in its badge is drawn by CSS from `data-count` (support.css) on a
 * span hidden from the screen reader, so it is never said twice.
 *
 * Plain links, not `next/link`: every move between lists loads the page whole, so the counts
 * here and the Availability switch beside them are read fresh each time instead of lingering
 * from the first page of the visit.
 */
export function SupportNav({ counts }: { counts: SupportCounts | null }) {
  const items = navItems(usePathname(), counts);

  return (
    <nav className="desk__nav" aria-label={SUPPORT_NAV_LABEL}>
      <a className="desk__back" href={BACK_TO_ADMIN.href} aria-label={BACK_TO_ADMIN.label}>
        <span aria-hidden="true">&lt;</span>
      </a>
      {/* role="list": Safari drops the list role from a <ul> styled without bullets. */}
      <ul className="desk__lists" role="list">
        {items.map((item) => (
          <li key={item.key}>
            <a
              className="desk__link"
              href={item.href}
              aria-current={item.current ? "page" : undefined}
            >
              <span className="desk__link-label">{item.label}</span>
              {item.count === null ? null : (
                <>
                  <span className="admin-sr">, {ticketCount(item.count)}</span>
                  <span
                    className="desk__count"
                    data-count={item.count.toLocaleString("en-US")}
                    aria-hidden="true"
                  />
                </>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
