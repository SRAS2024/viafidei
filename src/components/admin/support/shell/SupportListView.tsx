import { redirect } from "next/navigation";

import type { AdminPrincipal } from "@/lib/auth";
import { logger } from "@/lib/observability";
import { supportActor } from "@/lib/support/actor";
import { listTickets, type TicketListPage } from "@/lib/support/lists";
import { SUPPORT_LIST_INFO, type SupportList } from "@/lib/support/list-names";
import { pageParam } from "@/lib/support/pagination";
import { latestAssignmentTo, type AssignmentNotice } from "@/lib/support/routing";

import { LIST_PROBLEM, listOutcome, pageHref } from "./model";
import { SupportListBody } from "./SupportListBody";

/** What a list page's address may carry: its page, and a plain form's outcome. */
export interface ListSearchParams {
  page?: string | string[];
  done?: string | string[];
  error?: string | string[];
}

/** Written down by the error's name alone: a database error's text can quote what somebody wrote. */
export function logUnread(what: string, error: unknown): void {
  logger.error("support.page.unread", {
    what,
    error: error instanceof Error ? error.name : "unknown",
  });
}

/**
 * One of the five lists, read for the signed-in admin and drawn. The page calls this after its
 * own `requireAdminPage(...)`, which is the check.
 *
 * A page number past the end (a stale link to page 9 of a list now 3 pages long) is sent on to
 * the last page, so the address, the title and the table always name the same page.
 */
export async function SupportListView({
  list,
  admin,
  params,
}: {
  list: SupportList;
  admin: AdminPrincipal;
  params: ListSearchParams;
}) {
  const actor = supportActor(admin);
  const requested = pageParam(params.page);
  const now = new Date();

  let data: TicketListPage | null = null;
  let notice: AssignmentNotice | null = null;
  try {
    [data, notice] = await Promise.all([
      listTickets(list, actor, requested),
      list === "mine"
        ? latestAssignmentTo(actor.id).catch((error: unknown) => {
            // The notice is a courtesy; the list is the work.
            logUnread("assignment notice", error);
            return null;
          })
        : Promise.resolve(null),
    ]);
  } catch (error) {
    logUnread(list, error);
  }

  // Outside the try: a redirect is thrown, and must not be caught as a failed read.
  if (data !== null && data.window !== null && data.window.page !== requested) {
    redirect(pageHref(SUPPORT_LIST_INFO[list].path, data.window.page));
  }

  return (
    <SupportListBody
      list={list}
      data={data}
      notice={notice}
      problem={data === null ? LIST_PROBLEM : null}
      outcome={listOutcome(params)}
      actorKey={actor.id}
      now={now}
    />
  );
}
