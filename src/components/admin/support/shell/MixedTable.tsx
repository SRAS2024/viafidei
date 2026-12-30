import { ticketLinkName } from "@/lib/support/list-names";

import type { MixedRow } from "./model";

/**
 * What a search found, and Spam (which says when each was moved there instead of its state).
 * Each row is headed by the ticket's label, a link named "Ticket V12: A question about the
 * rosary" like every other link to a ticket.
 */
export function MixedTable({
  rows,
  caption,
  spam = false,
}: {
  rows: readonly MixedRow[];
  caption: string;
  spam?: boolean;
}) {
  return (
    <div className="admin__scroll desk-table__scroll">
      <table className="admin__table desk-table desk-table--mixed">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Ticket</th>
            <th scope="col">Subject</th>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            {spam ? null : <th scope="col">State</th>}
            <th scope="col">Last message</th>
            {spam ? <th scope="col">Moved to Spam</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">
                <a
                  className="desk-table__ticket"
                  href={row.href}
                  aria-label={ticketLinkName(row.label, row.subject)}
                >
                  <span className="desk-table__number">{row.label}</span>
                </a>
              </th>
              <td>
                <span className="desk-table__preview">{row.subject}</span>
              </td>
              <td>{row.name}</td>
              <td className="desk-table__contact">{row.contact}</td>
              {spam ? null : <td>{row.state}</td>}
              <td>
                <time dateTime={row.lastMessage.at}>{row.lastMessage.words}</time>
              </td>
              {spam ? (
                <td>
                  {row.movedToSpam === null ? (
                    "Not recorded"
                  ) : (
                    <time dateTime={row.movedToSpam.at}>{row.movedToSpam.words}</time>
                  )}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
