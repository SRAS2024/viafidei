import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { logUnread } from "@/components/admin/support/shell/SupportListView";
import { subjectText } from "@/components/admin/support/shell/model";
import { TicketComposer } from "@/components/admin/support/ticket/Composer";
import { DeskOutcome } from "@/components/admin/support/ticket/DeskOutcome";
import { TicketPills } from "@/components/admin/support/ticket/Pills";
import { ShortcutList } from "@/components/admin/support/ticket/Shortcuts";
import { OTHER_TICKETS, PersonSidebar } from "@/components/admin/support/ticket/Sidebar";
import { SpamControl } from "@/components/admin/support/ticket/SpamControl";
import { TicketThread } from "@/components/admin/support/ticket/Thread";
import { TicketHotkeys } from "@/components/admin/support/ticket/TicketHotkeys";
import type { DraftProp } from "@/components/admin/support/ticket/types";
import { requireAdminPage } from "@/lib/admin/guard";
import { can } from "@/lib/admin/permissions";
import { prisma } from "@/lib/db/client";
import { activeSupportAdmins, supportActor } from "@/lib/support/actor";
import { loadDraft, type DraftView } from "@/lib/support/drafts";
import { ticketCode, ticketRefParam } from "@/lib/support/labels";
import { ticketsForMember } from "@/lib/support/lists";
import {
  SUPPORT_DONE,
  SUPPORT_ERRORS,
  isSupportDone,
  isSupportError,
} from "@/lib/support/outcomes";
import { latestAssignmentTo } from "@/lib/support/routing";
import { blockedWho, isBlocked } from "@/lib/support/spam";
import {
  blockedElsewhereNotice,
  inSpamNotice,
  movedToSpam,
  takenOutOfSpam,
} from "@/lib/support/spam-words";
import { loadTicket } from "@/lib/support/thread";

import "./ticket.css";

/**
 * One support ticket, by its label (`/admin/support/V12`, or `S2` in Spam), its number, or its
 * id:
 *
 * - the title, "Ticket #V12: <subject>", the page's one h1;
 * - the grey Assign pill and the status pill, each opening its picker (`a`, `s`), the visible
 *   "Keyboard shortcuts" list, and Move to Spam; a ticket in Spam is read only, with Not spam
 *   in their place;
 * - the whole conversation, oldest first: the person's messages, replies, internal notes and
 *   small status and assignment lines;
 * - Reply (`r`) and Add note (`n`) at the bottom right, opening the composer;
 * - on the right, who wrote, their other tickets, the admins who helped and the assignment.
 *
 * Nothing here renders an IP address, a user agent, or any person's text as HTML. Every change
 * is a request to `/api/admin/support/…`, which checks the session, the permission, the origin
 * and the rate, and writes the audit trail; this page only draws. A plain form's answer comes
 * back as `?done=` or `?error=` from a closed set and is shown, never echoed.
 */

export const dynamic = "force-dynamic";

type Params = Promise<{ number: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const ref = ticketRefParam((await params).number);
  if (ref === null || ref.by === "id") return { title: "Ticket · Support" };
  const code = ticketCode(
    ref.by === "spam"
      ? { number: null, spamNumber: ref.number }
      : { number: ref.number, spamNumber: null },
  );
  return { title: `Ticket ${code} · Support` };
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** An emptied draft with no files on it is no draft. */
function draftProp(draft: DraftView | null): DraftProp | null {
  if (draft === null || (draft.body.trim() === "" && draft.attachments.length === 0)) return null;
  return {
    body: draft.body,
    attachments: draft.attachments.map(({ id, filename, contentType, size, url }) => ({
      id,
      filename,
      contentType,
      size,
      url,
    })),
  };
}

export default async function SupportTicketPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const admin = await requireAdminPage("support.read");
  const actor = supportActor(admin);
  const ticket = await loadTicket(actor, (await params).number);
  if (ticket === null) notFound();
  const { customer } = ticket;
  const inSpam = ticket.spam !== null;
  const canWrite = can(admin.role, "support.write");
  const canChange = canWrite && !inSpam;

  const aside = (what: string) => (error: unknown) => {
    logUnread(what, error);
    return null;
  };
  const [replyDraft, noteDraft, admins, others, latest, blocked] = await Promise.all([
    canChange ? loadDraft(actor, ticket.id, "reply") : null,
    canChange ? loadDraft(actor, ticket.id, "note") : null,
    canChange ? activeSupportAdmins(prisma) : [],
    customer.memberId === null
      ? null
      : ticketsForMember(customer.memberId, {
          excluding: ticket.id,
          limit: OTHER_TICKETS + 1,
        }).catch(aside("other tickets")),
    latestAssignmentTo(actor.id).catch(aside("assignment notice")),
    inSpam ? true : isBlocked({ email: customer.contact, member: customer.memberId }),
  ]);
  const who = blockedWho({ requesterEmail: customer.contact, memberId: customer.memberId });

  const search = await searchParams;
  const errorCode = first(search["error"]);
  const doneCode = first(search["done"]);
  const outcome = isSupportError(errorCode)
    ? { message: SUPPORT_ERRORS[errorCode], tone: "alert" as const }
    : isSupportDone(doneCode)
      ? {
          message:
            doneCode === "spam" && inSpam
              ? movedToSpam(ticket.label, who)
              : doneCode === "unspam" && !inSpam
                ? takenOutOfSpam(ticket.label, who, blocked)
                : SUPPORT_DONE[doneCode],
          tone: "status" as const,
        }
      : null;

  const name = customer.name.trim() || customer.contact;
  const now = new Date();

  return (
    <div className="ticket">
      {canChange ? <TicketHotkeys /> : null}
      {/* A div, not a <header>: the h1 marks the start, and no browser may read it as a second banner. */}
      <div className="ticket__head">
        <h1 className="admin__title ticket__title">
          Ticket {ticket.label}: {subjectText(ticket.subject)}
        </h1>
        <div className="ticket__controls">
          {inSpam ? null : (
            <TicketPills
              ticketId={ticket.id}
              status={ticket.status}
              assignee={ticket.assignee}
              admins={admins}
              canChange={canChange}
            />
          )}
          {canChange ? <ShortcutList /> : null}
          {canWrite ? (
            <SpamControl
              ticketId={ticket.id}
              label={ticket.label}
              inSpam={inSpam}
              who={who}
              asking={first(search["confirm"]) === "spam"}
            />
          ) : null}
        </div>
        <DeskOutcome initial={outcome} />
        {inSpam ? (
          <p className="admin__notice">{inSpamNotice(who)}</p>
        ) : blocked && who !== null && doneCode !== "unspam" ? (
          <p className="admin__notice">{blockedElsewhereNotice(who)}</p>
        ) : null}
      </div>

      <div className="ticket__layout">
        <div className="ticket__main">
          <TicketThread
            ticketId={ticket.id}
            contact={customer.contact}
            items={ticket.items}
            olderLeftOut={ticket.olderLeftOut}
            canReply={canChange}
            now={now}
          />
          {canChange ? (
            <TicketComposer
              ticketId={ticket.id}
              personName={name}
              drafts={{ reply: draftProp(replyDraft), note: draftProp(noteDraft) }}
            />
          ) : null}
        </div>
        <PersonSidebar
          name={name}
          ticket={ticket}
          others={others}
          latestElsewhere={latest?.ticketId === ticket.id ? null : latest}
          canOpenAccount={can(admin.role, "accounts.read")}
          now={now}
        />
      </div>
    </div>
  );
}
