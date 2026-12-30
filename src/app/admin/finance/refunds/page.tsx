import type { Metadata } from "next";
import Link from "next/link";

import { Eastern } from "@/components/admin/finance/Eastern";
import { Money } from "@/components/admin/finance/Money";
import { MoneyTable, type MoneyColumn } from "@/components/admin/finance/MoneyTable";
import { Pager } from "@/components/admin/finance/Pager";
import { Pill } from "@/components/admin/finance/Pill";
import { adminNames } from "@/lib/admin/directory";
import { requireAdminPage } from "@/lib/admin/guard";
import { listRefunds, type RefundRow, waitingRefunds } from "@/lib/finance/donations";
import { counted, usd } from "@/lib/finance/money";
import { COUNTED_IN, refundReason, refundStatus } from "@/lib/finance/words";
import { pageParam } from "@/lib/support/pagination";

export const metadata: Metadata = { title: "Refunds" };
export const dynamic = "force-dynamic";

/** Every refund, made here or in Stripe, and first the ones Stripe has not answered yet. */
export default async function RefundsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  await requireAdminPage("finance.read");
  const now = new Date();
  const [waiting, { refunds, pages }] = await Promise.all([
    waitingRefunds(),
    listRefunds(pageParam((await searchParams).page)),
  ]);
  const names = await adminNames(refunds.flatMap((refund) => refund.requestedBy ?? []));

  const columns: MoneyColumn<RefundRow>[] = [
    {
      key: "date",
      header: "Date",
      names: true,
      render: (refund) => (
        <Link href={`/admin/finance/donations/${refund.donationId}`}>
          <Eastern at={refund.createdAt} now={now} />
        </Link>
      ),
    },
    {
      key: "amount",
      header: "Refunded",
      align: "money",
      render: (refund) => <Money cents={refund.amountCents} />,
    },
    {
      key: "charged",
      header: "Of a charge of",
      align: "money",
      render: (refund) => <Money cents={refund.donation.totalCents} />,
    },
    { key: "reason", header: "Reason", render: (refund) => refundReason(refund.reason) },
    {
      key: "status",
      header: "Status",
      render: (refund) => {
        const { label, tone } = refundStatus(refund);
        return <Pill tone={tone}>{label}</Pill>;
      },
    },
    {
      key: "by",
      header: "Made by",
      render: (refund) =>
        refund.source === "stripe"
          ? "Somebody in Stripe"
          : (names.get(refund.requestedBy ?? "") ?? "An admin"),
    },
    {
      key: "stripe",
      header: "Stripe reference",
      render: (refund) =>
        refund.stripeRefundId ? (
          <span className="admin__code">{refund.stripeRefundId}</span>
        ) : (
          "None"
        ),
    },
  ];

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Refunds</h1>
      </div>
      <p>
        A refund is made on the page of its donation.{" "}
        <Link href="/admin/finance/donations">Donations</Link>
      </p>

      {waiting.length > 0 ? (
        <section className="admin__banner" aria-labelledby="refunds-waiting">
          <h2 id="refunds-waiting" className="admin__banner-title">
            Waiting for Stripe’s answer
          </h2>
          <ul className="admin__banner-list" role="list">
            {waiting.map((refund) => (
              <li key={refund.id}>
                <Link href={`/admin/finance/donations/${refund.donationId}`}>
                  {usd(refund.amountCents)}, asked for <Eastern at={refund.createdAt} now={now} />
                </Link>
              </li>
            ))}
          </ul>
          <p>Open it to check again.</p>
        </section>
      ) : null}

      <section className="admin__section" aria-labelledby="refunds-all">
        <h2 id="refunds-all">All refunds</h2>
        {refunds.length > 0 ? (
          <p>
            {counted(pages.total, "refund")}, newest first. {COUNTED_IN}
          </p>
        ) : null}
        <MoneyTable
          caption={
            pages.pageCount > 1
              ? `Refunds, newest first, page ${pages.page} of ${pages.pageCount}`
              : "Refunds, newest first"
          }
          columns={columns}
          rows={refunds}
          rowKey={(refund) => refund.id}
          empty="Nothing has been refunded."
        />
        <Pager
          pages={pages}
          what="refunds"
          href={(page) => `/admin/finance/refunds${page > 1 ? `?page=${page}` : ""}`}
        />
      </section>
    </div>
  );
}
