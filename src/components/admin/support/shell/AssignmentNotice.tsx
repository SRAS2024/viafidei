import { When } from "@/components/admin/When";
import { ticketLinkName } from "@/lib/support/list-names";
import type { AssignmentNotice as Notice } from "@/lib/support/routing";

import { assignmentLead, subjectText } from "./model";

/**
 * The notice at the top of Mine: who most recently gave you a ticket, when, and which one:
 * "Most recently assigned to you by Marcus Bryan, Oct 26, 3:14 PM: #V12 A question about the
 * rosary", or "automatically" when routing did, because your Availability was on. The name is
 * the one written on the ticket when it was assigned, so an admin since removed is still named.
 *
 * A plain paragraph in reading order, above the table: it is there when the page opens, so it
 * is read as the page is read and needs no live region.
 */
export function AssignmentNotice({ notice, now }: { notice: Notice; now: Date }) {
  return (
    <p className="desk-notice">
      {assignmentLead(notice)}, <When at={notice.assignedAt} now={now} />:{" "}
      <a href={notice.href} aria-label={ticketLinkName(notice.label, notice.subject)}>
        {notice.label} {subjectText(notice.subject)}
      </a>
      .
    </p>
  );
}
