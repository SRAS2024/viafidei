import type { FinanceAuditEvent } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";

import { Eastern } from "@/components/admin/finance/Eastern";
import { GiftLink } from "@/components/admin/finance/GiftLink";
import { Money } from "@/components/admin/finance/Money";
import { MoneyTable, type MoneyColumn } from "@/components/admin/finance/MoneyTable";
import { Pager } from "@/components/admin/finance/Pager";
import { requireAdminPage } from "@/lib/admin/guard";
import {
  actionLabel,
  FINANCE_ACTIONS,
  isFinanceAction,
  listFinanceAudit,
} from "@/lib/finance/audit";
import { giftsById } from "@/lib/finance/donations";
import { counted } from "@/lib/finance/money";
import { refundReason, TIMES_ARE } from "@/lib/finance/words";
import { pageParam } from "@/lib/support/pagination";

export const metadata: Metadata = { title: "Finance audit log" };
export const dynamic = "force-dynamic";

/** What a row says beyond who, what and how much: the reason of a refund, or what a file held. */
function more(event: FinanceAuditEvent): string {
  const detail = event.detail;
  const file =
    detail && typeof detail === "object" && !Array.isArray(detail) ? detail.file : undefined;
  if (typeof file === "string") return file;
  return event.reason ? refundReason(event.reason) : "";
}

/** The finance audit log. Its rows can be read here and changed nowhere. */
export default async function FinanceAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage("finance.read");
  const query = await searchParams;
  const action = isFinanceAction(query.action) ? query.action : null;
  const now = new Date();
  const { events, pages } = await listFinanceAudit(action, pageParam(query.page));
  const gifts = await giftsById(events.map((event) => event.donationId));

  const columns: MoneyColumn<FinanceAuditEvent>[] = [
    {
      key: "at",
      header: "When",
      names: true,
      render: (event) => <Eastern at={event.createdAt} now={now} />,
    },
    { key: "who", header: "Who", render: (event) => event.adminName },
    { key: "what", header: "What was done", render: (event) => actionLabel(event.action) },
    {
      key: "amount",
      header: "Amount",
      align: "money",
      render: (event) =>
        event.amountCents === null ? "None" : <Money cents={event.amountCents} />,
    },
    { key: "more", header: "Reason or file", render: (event) => more(event) || "None" },
    {
      key: "donation",
      header: "Donation",
      render: (event) => {
        const gift = gifts.get(event.donationId ?? "");
        if (gift) return <GiftLink gift={gift} now={now} />;
        return event.donationId ? "No longer kept" : "None";
      },
    },
  ];

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Finance audit log</h1>
        <p className="admin__lede">
          Everything admins did with money, and what the site settled by itself. A row is never
          changed, and is kept for seven years. {TIMES_ARE}
        </p>
      </div>

      <form method="get" className="admin__form" role="search">
        <label htmlFor="finance-action">What was done</label>
        <select id="finance-action" name="action" className="field" defaultValue={action ?? ""}>
          <option value="">Anything</option>
          {Object.entries(FINANCE_ACTIONS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <div className="admin__actions">
          <button type="submit" className="btn">
            Show
          </button>
          {action ? (
            <Link href="/admin/finance/audit" className="btn btn--quiet">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <section className="admin__section" aria-labelledby="finance-events">
        <h2 id="finance-events">{action ? actionLabel(action) : "Everything"}</h2>
        {events.length > 0 ? (
          <p className="finance__line">{counted(pages.total, "entry", "entries")}, newest first.</p>
        ) : null}
        <MoneyTable
          caption={
            pages.pageCount > 1
              ? `Finance audit log, newest first, page ${pages.page} of ${pages.pageCount}`
              : "Finance audit log, newest first"
          }
          columns={columns}
          rows={events}
          rowKey={(event) => event.id}
          empty={action ? "Nothing matches." : "Nothing has been done with money yet."}
          links={gifts.size > 0}
        />
        <Pager
          pages={pages}
          what="entries"
          href={(page) => {
            const next = new URLSearchParams();
            if (action) next.set("action", action);
            if (page > 1) next.set("page", String(page));
            return `/admin/finance/audit${next.size > 0 ? `?${next}` : ""}`;
          }}
        />
      </section>
    </div>
  );
}
