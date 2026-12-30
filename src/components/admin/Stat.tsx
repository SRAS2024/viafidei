import Link from "next/link";

export interface StatProps {
  label: string;
  /**
   * The number, or null when it could not be established — a table that is not
   * there yet, a database that is not reachable, a credential that is not set.
   *
   * Null is not zero and is never rendered as one. A zero on this screen means
   * "nothing to do"; an administrator who is shown a zero because a query
   * failed is being told the opposite of the truth about the queue.
   */
  value: number | null;
  /** Where this number is acted on. Every number on the overview has a page. */
  href?: string;
  /** A few words on what exactly was counted. Not an explanation — a caption. */
  note?: string;
}

const FORMAT = new Intl.NumberFormat("en-US");

/**
 * One number on the overview.
 *
 * A stat with a destination is the whole tile as a link, so the target is the
 * size of the card rather than the size of the word — this console is used on a
 * phone as often as at a desk.
 */
export function Stat({ label, value, href, note }: StatProps) {
  const unknown = value === null;
  // An em dash carries nothing to a screen reader, so when the number is
  // missing the caption says so in words and the dash is left as decoration.
  const caption = note ?? (unknown ? "not available" : undefined);

  const body = (
    <>
      <span className="admin__stat-label">{label}</span>
      <span
        className={unknown ? "admin__stat-value admin__stat-value--unknown" : "admin__stat-value"}
      >
        {value === null ? "—" : FORMAT.format(value)}
      </span>
      {caption ? <span className="admin__stat-note">{caption}</span> : null}
    </>
  );

  if (href === undefined) {
    return <div className="admin__stat">{body}</div>;
  }

  return (
    <Link href={href} className="admin__stat admin__stat--link">
      {body}
    </Link>
  );
}
