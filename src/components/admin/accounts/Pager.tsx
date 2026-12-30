/**
 * "Page 2 of 5." and the way to the pages beside it; nothing for a list that is one page.
 * Plain links, so the next page is loaded as a page: VoiceOver says its title and then the
 * list's heading (ResultsHeading), and is never left at the foot of a list that changed above.
 */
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
  const to = (other: number) => {
    const path = href(other);
    return `${path}${path.includes("?") ? "&" : "?"}fresh=1`;
  };
  return (
    <nav aria-label="Pages" className="admin__actions admin-accounts__pager">
      <p className="small">
        Page {page} of {pageCount}.
      </p>
      {page > 1 ? (
        <a className="btn btn--quiet" href={to(page - 1)}>
          Previous page
        </a>
      ) : null}
      {page < pageCount ? (
        <a className="btn btn--quiet" href={to(page + 1)}>
          Next page
        </a>
      ) : null}
    </nav>
  );
}
