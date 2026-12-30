import type { Metadata } from "next";
import Link from "next/link";

import { Money } from "@/components/admin/finance/Money";
import { MoneyTable, type MoneyColumn } from "@/components/admin/finance/MoneyTable";
import { Pill } from "@/components/admin/finance/Pill";
import { requireAdminPage } from "@/lib/admin/guard";
import { bankDay } from "@/lib/finance/periods";
import { type Deposit, LIVE_PROBLEM, readDeposits } from "@/lib/finance/stripe-live";
import { bankWords, DEPOSITED_TO, depositStatus } from "@/lib/finance/words";

export const metadata: Metadata = { title: "Deposits" };
export const dynamic = "force-dynamic";

/** What Stripe has sent to the bank and will send, read from Stripe as the page is drawn. */
export default async function DepositsPage({
  searchParams,
}: {
  searchParams: Promise<{ after?: string | string[] }>;
}) {
  await requireAdminPage("finance.read");
  const { after } = await searchParams;
  const from = typeof after === "string" && /^po_\w{1,80}$/.test(after) ? after : null;
  const now = new Date();
  const read = await readDeposits({ after: from });

  const columns: MoneyColumn<Deposit>[] = [
    {
      key: "day",
      header: "Day in the bank",
      names: true,
      render: (deposit) => (
        <Link href={`/admin/finance/deposits/${deposit.id}`}>
          {deposit.arrivesOn ? bankDay(deposit.arrivesOn, now) : "Not known yet"}
        </Link>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "money",
      render: (deposit) => <Money cents={deposit.amountCents} />,
    },
    {
      key: "status",
      header: "Status",
      render: (deposit) => {
        const { label, tone } = depositStatus(deposit.status);
        return <Pill tone={tone}>{label}</Pill>;
      },
    },
    { key: "bank", header: "Bank account", render: bankWords },
  ];

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Deposits</h1>
        <p className="admin__lede">{DEPOSITED_TO}</p>
      </div>
      <section className="admin__section" aria-labelledby="deposits-list">
        <h2 id="deposits-list">{from ? "Older deposits" : "Newest deposits"}</h2>
        {read.ok ? (
          <>
            <MoneyTable
              caption="Deposits to the bank, newest first"
              columns={columns}
              rows={read.value.deposits}
              rowKey={(deposit) => deposit.id}
              empty={from ? "There are no older deposits." : "There are no deposits yet."}
              narrow
            />
            {from || read.value.more ? (
              <nav className="admin__actions" aria-label="More deposits">
                {from ? (
                  <Link href="/admin/finance/deposits" className="btn btn--quiet">
                    Newest deposits
                  </Link>
                ) : null}
                {read.value.more ? (
                  <Link
                    href={`/admin/finance/deposits?after=${read.value.deposits.at(-1)!.id}`}
                    className="btn btn--quiet"
                  >
                    Older deposits
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </>
        ) : (
          <p className="admin__notice">{LIVE_PROBLEM[read.problem]}</p>
        )}
      </section>
    </div>
  );
}
