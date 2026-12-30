import type { TicketRow } from "@/lib/support/lists";
import { ticketLinkName, type SupportList } from "@/lib/support/list-names";

import {
  ago,
  assigneeText,
  customerDetail,
  lastColumnHeading,
  lastColumnText,
  previewText,
  subjectText,
} from "./model";

/**
 * One list's tickets as a table: the ticket (its number and subject, the way in), who sent it
 * and how, the latest message's first line, the status pill, who has it, the last activity, and
 * how long the person has waited (in Closed: when it closed).
 *
 * Built for VoiceOver's table reading. The caption names the list, its size, its order and the
 * page. Each column has a `scope="col"` header; the ticket cell is the row's header
 * (`scope="row"`) and holds only the link, drawn "#V12 A question about the rosary" and named
 * "Ticket V12: A question about the rosary" (`ticketLinkName`, the same name every list of
 * tickets gives), so moving down that column, or through the links rotor, reads one ticket per
 * row and moving across a row reads each cell under its column's name. The preview has a column
 * of its own rather than sitting in the row header, where it would be read again with every
 * cell. The status is its word in a coloured pill, never the colour alone; every time is in
 * words ("2 hours ago") with the moment in `dateTime`.
 *
 * Plain links: opening a ticket loads its page whole (see `SupportNav`).
 */
export function TicketTable({
  list,
  rows,
  caption,
  actorKey,
  now,
}: {
  list: SupportList;
  rows: readonly TicketRow[];
  caption: string;
  /** The signed-in admin's id, so their own tickets read "You". */
  actorKey: string;
  now: Date;
}) {
  return (
    <div className="admin__scroll desk-table__scroll">
      <table className="admin__table desk-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Ticket</th>
            <th scope="col">From</th>
            <th scope="col">Latest message</th>
            <th scope="col">Status</th>
            <th scope="col">Assigned to</th>
            <th scope="col">Last activity</th>
            <th scope="col">{lastColumnHeading(list)}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const last = lastColumnText(list, row, now);
            return (
              <tr key={row.id}>
                <th scope="row">
                  <a
                    className="desk-table__ticket"
                    href={row.href}
                    aria-label={ticketLinkName(row.label, row.subject)}
                  >
                    <span className="desk-table__number">{row.label}</span>{" "}
                    <span className="desk-table__subject">{subjectText(row.subject)}</span>
                  </a>
                </th>
                <td>
                  <span className="desk-table__customer">{row.customerName}</span>
                  <span className="admin-sr">, </span>
                  <span className="desk-table__standing">{customerDetail(row)}</span>
                </td>
                <td>
                  <span className="desk-table__preview">{previewText(row.preview)}</span>
                </td>
                <td>
                  <span className="desk-status" data-status={row.status}>
                    {row.statusLabel}
                  </span>
                </td>
                <td>{assigneeText(row.assignee, actorKey)}</td>
                <td>
                  <time dateTime={row.lastActivityAt.toISOString()}>
                    {ago(row.lastActivityAt, now)}
                  </time>
                </td>
                <td>
                  {last.at === null ? (
                    last.text
                  ) : (
                    <time dateTime={last.at.toISOString()}>{last.text}</time>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
