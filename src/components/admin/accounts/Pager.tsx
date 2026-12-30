import Link from "next/link";

/** "Page 2 of 5." and the way to the pages beside it; nothing for a list that is one page. */
export function Pager({
  page,
  pageCount,
  href,
}: {
  page: number;
  pageCount: number;
  href: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pages" className="admin__actions">
      <p className="small">
        Page {page} of {pageCount}.
      </p>
      {page > 1 ? (
        <Link className="btn btn--quiet" href={href(page - 1)}>
          Previous page
        </Link>
      ) : null}
      {page < pageCount ? (
        <Link className="btn btn--quiet" href={href(page + 1)}>
          Next page
        </Link>
      ) : null}
    </nav>
  );
}
