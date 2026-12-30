import Link from "next/link";

import type { PageWindow } from "@/lib/support/pagination";

/** Newer and older pages of a list, and which one this is. Nothing for a list of one page. */
export function Pager({
  pages,
  href,
  what,
}: {
  pages: PageWindow;
  href: (page: number) => string;
  /** What is on the pages: "donations". */
  what: string;
}) {
  if (pages.pageCount <= 1) return null;
  return (
    <nav className="admin__actions finance__pager" aria-label={`Pages of ${what}`}>
      {pages.page > 1 ? (
        <Link href={href(pages.page - 1)} className="btn btn--quiet">
          Newer {what}
        </Link>
      ) : null}
      <span>
        Page {pages.page} of {pages.pageCount}
      </span>
      {pages.page < pages.pageCount ? (
        <Link href={href(pages.page + 1)} className="btn btn--quiet">
          Older {what}
        </Link>
      ) : null}
    </nav>
  );
}
