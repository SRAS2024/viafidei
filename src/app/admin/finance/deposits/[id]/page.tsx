import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Eastern } from "@/components/admin/finance/Eastern";
import { Money } from "@/components/admin/finance/Money";
import { MoneyTable, type MoneyColumn } from "@/components/admin/finance/MoneyTable";
import { Pill } from "@/components/admin/finance/Pill";
import { requireAdminPage } from "@/lib/admin/guard";
import { giftsBySource } from "@/lib/finance/donations";
import { usd } from "@/lib/finance/money";
import { bankDay } from "@/lib/finance/periods";
import {
  type DepositLine,
  LIVE_PROBLEM,
  readDeposit,
  readDepositLines,
  stripePage,
} from "@/lib/finance/stripe-live";
import { bankWords, COUNTED_IN, depositStatus, lineWords } from "@/lib/finance/words";

export const metadata: Metadata = { title: "Deposit" };
export const dynamic = "force-dynamic";

/** One deposit, and each donation, refund and fee it is made of. */
export default async function DepositPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("finance.read");
  const { id } = await params;
  if (!/^po_\w{1,80}$/.test(id)) notFound();
  const now = new Date();
  const [read, lines] = await Promise.all([readDeposit(id), readDepositLines(id)]);
  if (!read.ok && read.problem === "missing") notFound();

  const crumb = (
    <p className="admin__crumb">
      <Link href="/admin/finance/deposits">Deposits</Link>
    </p>
  );
  if (!read.ok) {
    return (
      <div className="admin__page">
        {crumb}
        <div className="admin__page-head">
          <h1 className="admin__title">Deposit</h1>
        </div>
        <p className="admin__notice">{LIVE_PROBLEM[read.problem]}</p>
      </div>
    );
  }

  const deposit = read.value;
  const status = depositStatus(deposit.status);
  const gifts = lines.ok
    ? await giftsBySource(lines.value.lines.map((line) => line.sourceId))
    : new Map<string, string>();
  const arrived = deposit.status === "paid";

  const columns: MoneyColumn<DepositLine>[] = [
    {
      key: "what",
      header: "What",
      names: true,
      render: (line) => {
        const gift = gifts.get(line.sourceId ?? "");
        const what = (
          <>
            {lineWords(line)}
            {line.createdAt ? (
              <>
                , <Eastern at={line.createdAt} now={now} />
              </>
            ) : null}
          </>
        );
        return gift ? <Link href={`/admin/finance/donations/${gift}`}>{what}</Link> : what;
      },
    },
    {
      key: "amount",
      header: "Amount",
      align: "money",
      render: (line) => <Money cents={line.amountCents} />,
    },
    {
      key: "fee",
      header: "Stripe fee",
      align: "money",
      render: (line) => <Money cents={line.feeCents} />,
    },
    {
      key: "net",
      header: "In the deposit",
      align: "money",
      render: (line) => <Money cents={line.netCents} />,
    },
  ];

  return (
    <div className="admin__page">
      {crumb}
      <div className="admin__page-head">
        <h1 className="admin__title">Deposit of {usd(deposit.amountCents)}</h1>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      {deposit.failure ? <p className="admin__notice">Stripe says: {deposit.failure}</p> : null}

      <dl className="admin__facts finance__facts">
        <div>
          <dt>{arrived ? "Day in the bank" : "Due in the bank"}</dt>
          <dd>{deposit.arrivesOn ? bankDay(deposit.arrivesOn, now) : "Not known yet"}</dd>
        </div>
        <div>
          <dt>Bank account</dt>
          <dd>{bankWords(deposit)}</dd>
        </div>
        <div>
          <dt>Started</dt>
          <dd>
            {deposit.createdAt ? (
              <>
                <Eastern at={deposit.createdAt} now={now} />,{" "}
                {deposit.automatic ? "by Stripe" : "by hand"}
              </>
            ) : (
              "Not known"
            )}
          </dd>
        </div>
        <div>
          <dt>Stripe reference</dt>
          <dd>
            <span className="admin__code">{deposit.id}</span>
          </dd>
        </div>
      </dl>
      <p className="admin__actions">
        <a href={stripePage(`payouts/${deposit.id}`)} className="btn btn--quiet">
          Open this deposit in Stripe
        </a>
      </p>

      <section className="admin__section" aria-labelledby="deposit-lines">
        <h2 id="deposit-lines">What is in it</h2>
        {!deposit.automatic ? (
          <p>
            Somebody started this deposit by hand, and Stripe does not say what is in one of those.
          </p>
        ) : lines.ok ? (
          <>
            <MoneyTable
              caption="What is in this deposit, newest first"
              columns={columns}
              rows={lines.value.lines}
              rowKey={(line) => line.id}
              empty="Stripe has not said yet what is in it."
              links={gifts.size > 0}
              narrow
            />
            {lines.value.more ? (
              <p className="admin__truncated">
                These are the newest {lines.value.lines.length}. Stripe has the rest.
              </p>
            ) : null}
            <p className="small admin__fineprint">{COUNTED_IN}</p>
          </>
        ) : (
          <p className="admin__notice">{LIVE_PROBLEM[lines.problem]}</p>
        )}
      </section>
    </div>
  );
}
