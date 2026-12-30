import { PageMessage } from "@/components/admin/PageMessage";
import type { TicketListPage } from "@/lib/support/lists";
import { SUPPORT_LIST_INFO, type SupportList } from "@/lib/support/list-names";
import type { AssignmentNotice as Notice } from "@/lib/support/routing";

import { AssignmentNotice } from "./AssignmentNotice";
import { EMPTY_LIST, LIST_ABOUT, listCaption, type ListOutcome } from "./model";
import { Pagination } from "./Pagination";
import { TicketTable } from "./TicketTable";

export interface SupportListBodyProps {
  list: SupportList;
  /** The list as read; null when it could not be (then `problem` says why). */
  data: TicketListPage | null;
  /** Mine's assignment notice; ignored by the other lists. */
  notice: Notice | null;
  /** One honest line when the list could not be read. */
  problem: string | null;
  /** A plain form's `?done=` / `?error=` line. */
  outcome: ListOutcome | null;
  actorKey: string;
  now: Date;
}

/** A Support list's heading and one line on what it holds, with what a plain form sent back here did. */
export function ListHead({
  title,
  about,
  outcome,
  problem,
}: {
  title: string;
  about: string;
  outcome: ListOutcome | null;
  problem: string | null;
}) {
  return (
    <>
      {/* A div, not a <header>: one the browser might read as a second banner landmark. */}
      <div className="desk-list__head">
        <h1 className="admin__title">{title}</h1>
        <p className="small desk-list__about">{about}</p>
      </div>
      {outcome === null ? null : (
        <PageMessage tone={outcome.role === "alert" ? "problem" : "done"}>
          {outcome.message}
        </PageMessage>
      )}
      {problem === null ? null : <p className="admin__notice">{problem}</p>}
    </>
  );
}

/**
 * One of the five lists, drawn: its heading; in Mine, the assignment notice; then the table, or
 * one plain sentence when the list is empty; then, for Escalated, Closed and History, the page
 * buttons.
 *
 * Nothing here reads anything: `SupportListView` does, and this is what the tests draw.
 */
export function SupportListBody({
  list,
  data,
  notice,
  problem,
  outcome,
  actorKey,
  now,
}: SupportListBodyProps) {
  const info = SUPPORT_LIST_INFO[list];
  return (
    <div className="admin__page desk-list">
      <ListHead title={info.label} about={LIST_ABOUT[list]} outcome={outcome} problem={problem} />

      {list === "mine" && notice !== null ? <AssignmentNotice notice={notice} now={now} /> : null}

      {data === null ? null : data.rows.length === 0 ? (
        <p className="admin__empty">{EMPTY_LIST[list]}</p>
      ) : (
        <>
          <TicketTable
            list={list}
            rows={data.rows}
            caption={listCaption(list, data.total, data.window, data.truncated, data.rows.length)}
            actorKey={actorKey}
            now={now}
          />
          {data.window === null ? null : <Pagination path={info.path} window={data.window} />}
        </>
      )}
    </div>
  );
}
