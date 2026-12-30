import type { Donation } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";

import { Eastern } from "@/components/admin/finance/Eastern";
import { GiftLink } from "@/components/admin/finance/GiftLink";
import { Money } from "@/components/admin/finance/Money";
import { MoneyTable, type MoneyColumn } from "@/components/admin/finance/MoneyTable";
import { Pill } from "@/components/admin/finance/Pill";
import { requireAdminPage } from "@/lib/admin/guard";
import { disputedGifts, giftsByIntent } from "@/lib/finance/donations";
import { counted } from "@/lib/finance/money";
import { type Dispute, LIVE_PROBLEM, readDisputes, stripePage } from "@/lib/finance/stripe-live";
import {
  COUNTED_IN,
  disputeReason,
  disputeStatus,
  isOpenDispute,
  needsAnswer,
} from "@/lib/finance/words";

export const metadata: Metadata = { title: "Card disputes" };
export const dynamic = "force-dynamic";

type Row = Dispute & { gift: Donation | null };

/** What the site itself has seen of its disputed gifts: all of it but the reason and the dates. */
function fromTheSite(gift: Donation): Row {
  return {
    id: gift.id,
    paymentIntentId: gift.stripePaymentIntentId,
    amountCents: gift.disputedCents,
    reason: "",
    status: gift.disputeStatus ?? "",
    openedAt: null,
    answerBy: null,
    answered: false,
    gift,
  };
}

/** Card disputes: how long there is to answer, and where. */
export default async function DisputesPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string | string[] }>;
}) {
  await requireAdminPage("finance.read");
  const everything = (await searchParams).show === "all";
  const now = new Date();
  const live = await readDisputes();
  let all: Row[];
  if (live.ok) {
    const { disputes } = live.value;
    const gifts = await giftsByIntent(disputes.map((dispute) => dispute.paymentIntentId));
    all = disputes.map((dispute) => ({
      ...dispute,
      gift: gifts.get(dispute.paymentIntentId ?? "") ?? null,
    }));
  } else {
    all = (await disputedGifts()).map(fromTheSite);
  }
  const open = all.filter((row) => isOpenDispute(row.status));
  // The one to answer soonest first; the newest first among those that need nothing.
  const urgency = (row: Row) =>
    needsAnswer(row.status) ? (row.answerBy?.getTime() ?? 0) : Number.MAX_SAFE_INTEGER;
  const rows = everything ? all : [...open].sort((a, b) => urgency(a) - urgency(b));

  const columns: MoneyColumn<Row>[] = [
    {
      key: "donation",
      header: "Donation",
      names: true,
      render: ({ gift }) => (gift ? <GiftLink gift={gift} now={now} /> : "Not one of the site’s"),
    },
    {
      key: "status",
      header: "Status",
      render: ({ status }) => {
        const { label, tone, note } = disputeStatus(status);
        return (
          <>
            <Pill tone={tone}>{label}</Pill>
            {note ? (
              <>
                <br />
                <span className="small">{note}</span>
              </>
            ) : null}
          </>
        );
      },
    },
    {
      key: "by",
      header: "Answer by",
      render: (row) =>
        needsAnswer(row.status) ? (
          row.answerBy ? (
            <Eastern at={row.answerBy} now={now} />
          ) : (
            "Not known"
          )
        ) : (
          "Nothing to answer"
        ),
    },
    {
      key: "answer",
      header: "In Stripe",
      render: (row) => (
        <a
          href={stripePage(
            row.paymentIntentId ? `payments/${row.paymentIntentId}` : `disputes/${row.id}`,
          )}
        >
          {needsAnswer(row.status) ? "Answer in Stripe" : "Open in Stripe"}
        </a>
      ),
    },
    {
      key: "amount",
      header: "Disputed",
      align: "money",
      render: (row) => <Money cents={row.amountCents} />,
    },
    {
      key: "why",
      header: "Why",
      render: (row) => (row.reason ? disputeReason(row.reason) : "Not known"),
    },
    {
      key: "opened",
      header: "Opened",
      render: (row) => (row.openedAt ? <Eastern day at={row.openedAt} now={now} /> : "Not known"),
    },
  ];

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Card disputes</h1>
        <p className="admin__lede">
          A dispute is a cardholder telling their bank that a donation was not right. It is answered
          in Stripe, once, before its deadline; one that is not answered is lost.
        </p>
      </div>
      {live.ok ? null : (
        <p className="admin__notice">
          {LIVE_PROBLEM[live.problem]} Below is what the site knew at its last check, without the
          deadlines.
        </p>
      )}

      <section className="admin__section" aria-labelledby="disputes-list">
        <h2 id="disputes-list">{everything ? "All disputes" : "Open disputes"}</h2>
        <nav aria-label="Which disputes">
          <ul className="admin__tabs" role="list">
            <li>
              <Link
                href="/admin/finance/disputes"
                className="admin__tab"
                aria-current={everything ? undefined : "page"}
              >
                Open
              </Link>
            </li>
            <li>
              <Link
                href="/admin/finance/disputes?show=all"
                className="admin__tab"
                aria-current={everything ? "page" : undefined}
              >
                All
              </Link>
            </li>
          </ul>
        </nav>
        {rows.length > 0 ? (
          <p className="finance__line">
            {counted(rows.length, "dispute")}
            {live.ok && live.value.more ? ", the newest; Stripe has more" : ""}. {COUNTED_IN}
          </p>
        ) : null}
        <MoneyTable
          caption={
            everything ? "All disputes, newest first" : "Open disputes, the next to answer first"
          }
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          empty={
            all.length > 0
              ? "No dispute is open. The closed ones are under All."
              : "No donation has been disputed."
          }
        />
      </section>
    </div>
  );
}
