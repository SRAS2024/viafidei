import type { Metadata } from "next";

import { SPAM_PAGE, SUPPORT_LIST_INFO } from "@/lib/support/list-names";

export const metadata: Metadata = { title: "Ticket not found · Support" };

/** An address no ticket answers to. The Support sidebar and the search stay around it. */
export default function TicketNotFound() {
  return (
    <div className="desk-list__head">
      <h1 className="admin__title">Ticket not found</h1>
      <p className="desk-list__about">
        No ticket has that number. A ticket moved to Spam loses its number, and the next new one
        gets it. Search for the person or the subject, or look in{" "}
        <a href={SUPPORT_LIST_INFO.history.path}>History</a> or <a href={SPAM_PAGE.path}>Spam</a>.
      </p>
    </div>
  );
}
