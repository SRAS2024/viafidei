import Link from "next/link";

import { When } from "@/components/admin/When";
import { ticketLinkName } from "@/lib/support/list-names";
import { ticketsForMember } from "@/lib/support/lists";

/** Tickets listed on an account's page; past this it says there are more. */
const SHOWN = 50;

/** The support tickets filed by an account: number, subject, status and the last activity. */
export async function SupportHistory({
  userId,
  name,
  now,
}: {
  userId: string;
  name: string;
  now: Date;
}) {
  const rows = await ticketsForMember(userId, { limit: SHOWN + 1 });
  const shown = rows.slice(0, SHOWN);
  if (shown.length === 0) return <p className="admin__empty">No support tickets.</p>;
  return (
    <>
      <div className="admin__scroll" tabIndex={0} role="group" aria-label="Support tickets table">
        <table className="admin__table">
          <caption className="admin-sr">Support tickets of {name}, newest activity first</caption>
          <thead>
            <tr>
              <th scope="col">Ticket</th>
              <th scope="col">Subject</th>
              <th scope="col">Status</th>
              <th scope="col">Last activity</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((ticket) => (
              <tr key={ticket.id}>
                <th scope="row" className="admin__row-header">
                  <Link
                    href={ticket.href}
                    aria-label={ticketLinkName(ticket.label, ticket.subject)}
                    className="admin-accounts__link"
                  >
                    {ticket.label}
                  </Link>
                </th>
                <td>{ticket.subject.trim() === "" ? "No subject" : ticket.subject}</td>
                <td>{ticket.statusLabel}</td>
                <td className="admin__when">
                  <When at={ticket.lastActivityAt} now={now} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN ? (
        <p className="small">
          Only the latest {SHOWN} are here. All of them are in Support’s{" "}
          <Link href="/admin/support/history">History</Link>.
        </p>
      ) : null}
    </>
  );
}
