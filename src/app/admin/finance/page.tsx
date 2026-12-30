import type { Metadata } from "next";
import Link from "next/link";

import { DonationsTable } from "@/components/admin/finance/DonationsTable";
import { StatGrid } from "@/components/admin/finance/StatGrid";
import { TotalsTable } from "@/components/admin/finance/TotalsTable";
import { requireAdminPage } from "@/lib/admin/guard";
import { donorsOf, newestGifts } from "@/lib/finance/donations";
import { counted } from "@/lib/finance/money";
import { ALL_TIME, bankDay } from "@/lib/finance/periods";
import {
  LIVE_PROBLEM,
  nextDeposit,
  readBalance,
  readDeposits,
  type Deposit,
  type Live,
} from "@/lib/finance/stripe-live";
import { thisMonth, thisYear, totalsIn, waitingWork } from "@/lib/finance/totals";
import { COUNTED_IN, DEPOSITED_TO, depositStatus, NET_IS } from "@/lib/finance/words";

export const metadata: Metadata = { title: "Finances" };
export const dynamic = "force-dynamic";

function nextTile(deposits: Live<{ deposits: Deposit[] }>, balance: number | null, now: Date) {
  if (!deposits.ok) return { value: null, note: undefined };
  const next = nextDeposit(deposits.value.deposits);
  if (next) {
    return {
      value: next.amountCents,
      note: `${depositStatus(next.status).label}${next.arrivesOn ? `, due ${bankDay(next.arrivesOn, now)}` : ""}`,
    };
  }
  return {
    value: "None yet",
    note: balance ? "Stripe has not scheduled one" : "Nothing is waiting to be deposited",
  };
}

/** What came in, what is on its way to the bank, and what needs somebody. */
export default async function FinancePage() {
  await requireAdminPage("finance.read");
  const now = new Date();
  const [month, year, all, work, newest, balance, deposits] = await Promise.all([
    totalsIn(thisMonth(now)),
    totalsIn(thisYear(now)),
    totalsIn(ALL_TIME),
    waitingWork(),
    newestGifts(5).then(async (gifts) => ({ gifts, donors: (await donorsOf(gifts)).facts })),
    readBalance(),
    readDeposits(),
  ]);
  const problem = !balance.ok ? balance.problem : !deposits.ok ? deposits.problem : null;
  const inStripe = balance.ok ? balance.value.availableCents + balance.value.pendingCents : null;
  const next = nextTile(deposits, inStripe, now);

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Finances</h1>
        <p className="admin__lede">{DEPOSITED_TO}</p>
      </div>

      {work.disputes + work.refunds > 0 ? (
        <section className="admin__banner" aria-labelledby="finance-needs">
          <h2 id="finance-needs" className="admin__banner-title">
            Needs you
          </h2>
          <ul className="admin__banner-list finance__todo" role="list">
            {work.disputes > 0 ? (
              <li>
                <Link href="/admin/finance/disputes">
                  {counted(work.disputes, "card dispute")} to answer
                </Link>
              </li>
            ) : null}
            {work.refunds > 0 ? (
              <li>
                <Link href="/admin/finance/refunds">
                  {counted(work.refunds, "refund")} waiting for Stripe’s answer
                </Link>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      <section className="admin__section" aria-labelledby="finance-totals">
        <h2 id="finance-totals">Received</h2>
        {all.gifts === 0 ? (
          <p>No donation has been received yet.</p>
        ) : (
          <>
            <TotalsTable
              caption="Donations received, by period"
              rows={[
                { key: "month", label: "This month", totals: month },
                { key: "year", label: "This year", totals: year },
                { key: "all", label: "All time", totals: all },
              ]}
            />
            <p className="small admin__fineprint">
              {COUNTED_IN} {NET_IS}
              {all.feesUnknown > 0
                ? ` Stripe’s fee for ${counted(all.feesUnknown, "donation")} is not known yet, so it is not taken off.`
                : ""}
            </p>
          </>
        )}
      </section>

      <section className="admin__section" aria-labelledby="finance-balance">
        <h2 id="finance-balance">In Stripe</h2>
        {problem ? <p className="admin__notice">{LIVE_PROBLEM[problem]}</p> : null}
        <StatGrid
          items={[
            {
              label: "Available",
              value: balance.ok ? balance.value.availableCents : null,
              note: balance.ok ? "ready to be deposited" : undefined,
            },
            {
              label: "On its way",
              value: balance.ok ? balance.value.pendingCents : null,
              note: balance.ok ? "from cards, not yet available" : undefined,
            },
            { label: "Next deposit", href: "/admin/finance/deposits", ...next },
          ]}
        />
      </section>

      {newest.gifts.length > 0 ? (
        <section className="admin__section" aria-labelledby="finance-newest">
          <h2 id="finance-newest">Newest donations</h2>
          <DonationsTable
            brief
            gifts={newest.gifts}
            donors={newest.donors}
            now={now}
            caption="The five newest donations"
            empty=""
          />
          <p className="admin__actions">
            <Link href="/admin/finance/donations" className="btn btn--quiet">
              All donations
            </Link>
          </p>
        </section>
      ) : null}
    </div>
  );
}
