import { When } from "@/components/admin/When";
import { addressMatchNote, ticketLinkName } from "@/lib/support/list-names";
import type { TicketRow } from "@/lib/support/lists";
import type { AssignmentNotice } from "@/lib/support/routing";
import type { TicketView } from "@/lib/support/thread";

import { ago, subjectText } from "../shell/model";
import { assignmentNotice, initialsOf, latestAssignmentSentence } from "./ticket-text";

/**
 * The ticket page's right sidebar: who wrote it (their name and address, whether they were
 * signed in, the language and place they wrote from), their other tickets when they are a
 * member, the admins who replied or added a note, the assignment, and a link to the account.
 *
 * An emailed ticket whose address is a member's says so, and shows nothing else of the account:
 * a From header proves nothing.
 *
 * One landmark (a region: the console is all inside the site's <main>, where a complementary
 * one does not belong); every part under its own level-2 heading. A Server Component.
 */

/** How many of their other tickets are listed. */
export const OTHER_TICKETS = 5;

export interface PersonSidebarProps {
  name: string;
  ticket: Pick<
    TicketView,
    | "customer"
    | "locale"
    | "source"
    | "sourceLabel"
    | "createdAt"
    | "assignee"
    | "assignment"
    | "assignedToYou"
    | "supportingAdmins"
  >;
  /**
   * The member's other tickets, the latest first, one more than are listed when there are more;
   * null when they could not be read or nobody signed in wrote.
   */
  others: readonly TicketRow[] | null;
  /** The latest ticket assigned to this admin, when it is not this one. */
  latestElsewhere: AssignmentNotice | null;
  /** The role reads accounts, so the link to theirs opens. */
  canOpenAccount: boolean;
  now: Date;
}

/** The language of the site or app they wrote from, which their emails from the desk are in too. */
function languageOf(locale: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}

function accountWords({ source, customer }: PersonSidebarProps["ticket"]): string {
  if (customer.memberId !== null) return "Yes, signed in when they wrote";
  return source === "email" ? "Not known: it came by email" : "Not signed in when they wrote";
}

export function PersonSidebar({
  name,
  ticket,
  others,
  latestElsewhere,
  canOpenAccount,
  now,
}: PersonSidebarProps) {
  const { customer } = ticket;
  const notice = assignmentNotice(ticket);
  const facts: Array<[string, string]> = [
    ["Email", customer.contact],
    ["Via Fidei account", accountWords(ticket)],
    ["Language", languageOf(ticket.locale)],
    ["Sent from", ticket.sourceLabel],
  ];
  return (
    <section className="ticket-aside" aria-label="Who wrote">
      <div className="ticket-person">
        <div className="ticket-person__who">
          <span className="ticket-avatar" aria-hidden="true">
            {initialsOf(name)}
          </span>
          <h2 className="ticket-person__name">{name}</h2>
        </div>
        <dl className="ticket-facts">
          {facts.map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div>
            <dt>Received</dt>
            <dd>
              <When at={ticket.createdAt} now={now} />
            </dd>
          </div>
        </dl>
        {customer.addressMatch === null ? null : (
          <p className="ticket-person__caution">{addressMatchNote(customer.addressMatch.name)}</p>
        )}
        {customer.memberId !== null && canOpenAccount ? (
          <p>
            <a className="ticket-aside__account" href={`/admin/accounts/${customer.memberId}`}>
              Open account
            </a>
          </p>
        ) : null}
      </div>

      {others === null ? null : (
        <section className="ticket-aside__part" aria-labelledby="ticket-others">
          <h2 id="ticket-others">Their other tickets</h2>
          {others.length === 0 ? (
            <p className="small">None</p>
          ) : (
            <ul className="ticket-aside__list" role="list">
              {others.slice(0, OTHER_TICKETS).map((row) => (
                <li key={row.id}>
                  <a href={row.href} aria-label={ticketLinkName(row.label, row.subject)}>
                    {row.label} {subjectText(row.subject)}
                  </a>{" "}
                  <span className="small">
                    ({row.statusLabel}, {ago(row.lastActivityAt, now)})
                  </span>
                </li>
              ))}
            </ul>
          )}
          {others.length > OTHER_TICKETS ? (
            <p className="small">Only the latest {OTHER_TICKETS} are listed here.</p>
          ) : null}
        </section>
      )}

      <section className="ticket-aside__part" aria-labelledby="ticket-supporting-admins">
        <h2 id="ticket-supporting-admins">Supporting Admins</h2>
        {ticket.supportingAdmins.length === 0 ? (
          <p className="small">None yet</p>
        ) : (
          <ul className="ticket-aside__list" role="list">
            {ticket.supportingAdmins.map((admin) => (
              <li key={admin.key ?? `name:${admin.name}`}>{admin.name}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="ticket-aside__part" aria-labelledby="ticket-assignment">
        <h2 id="ticket-assignment">Assignment</h2>
        <p>
          {notice.text}
          {notice.at === null ? null : (
            <>
              , <When at={notice.at} now={now} />
            </>
          )}
          .
        </p>
        {latestElsewhere === null ? null : (
          <p className="small">
            <a href={latestElsewhere.href}>{latestAssignmentSentence(latestElsewhere)}</a>,{" "}
            <When at={latestElsewhere.assignedAt} now={now} />.
          </p>
        )}
      </section>
    </section>
  );
}
