import Link from "next/link";

import type { Gift } from "@/lib/finance/donations";
import { usd } from "@/lib/finance/money";
import type { ChargeFacts } from "@/lib/finance/stripe-live";
import { giftNet } from "@/lib/finance/totals";
import { donationStatus, isOpenDispute, methodWords } from "@/lib/finance/words";
import { Eastern } from "./Eastern";
import { Money } from "./Money";
import { MoneyTable, type MoneyColumn } from "./MoneyTable";
import { Pill } from "./Pill";

/** What else to know about a donation, after its status. */
function remarks(gift: Gift): string[] {
  return [
    gift.refundedCents > 0 ? `${usd(gift.refundedCents)} refunded` : "",
    gift.disputed ? (isOpenDispute(gift.disputeStatus) ? "disputed" : "dispute closed") : "",
    gift.riskFlag ? "flagged as risky" : "",
  ].filter(Boolean);
}

export function DonationsTable({
  gifts,
  donors,
  now,
  caption,
  empty,
  brief = false,
}: {
  gifts: readonly Gift[];
  /** What Stripe says of each donation's payment, by the donation's id. */
  donors: ReadonlyMap<string, ChargeFacts>;
  now: Date;
  caption: string;
  empty: string;
  /** Without the fees and the method, for the overview. */
  brief?: boolean;
}) {
  const columns: MoneyColumn<Gift>[] = [
    {
      key: "date",
      header: "Date",
      names: true,
      render: (gift) => (
        <Link href={`/admin/finance/donations/${gift.id}`}>
          <Eastern at={gift.createdAt} now={now} />
        </Link>
      ),
    },
    {
      key: "donor",
      header: "Donor",
      render: (gift) => donors.get(gift.id)?.name ?? donors.get(gift.id)?.email ?? "Not known",
    },
    {
      key: "status",
      header: "Status",
      render: (gift) => {
        const { label, tone } = donationStatus(gift.status);
        const more = remarks(gift);
        return (
          <>
            <Pill tone={tone}>{label}</Pill>
            {more.length > 0 ? (
              <>
                <br />
                <span className="small">{more.join(", ")}</span>
              </>
            ) : null}
          </>
        );
      },
    },
    {
      key: "given",
      header: "Given",
      align: "money",
      render: (gift) => <Money cents={gift.giftCents} />,
    },
    ...(brief
      ? []
      : ([
          {
            key: "covered",
            header: "Card fee covered",
            align: "money",
            render: (gift) => (gift.coverFee ? <Money cents={gift.feeCents} /> : "No"),
          },
          {
            key: "fee",
            header: "Stripe fee",
            align: "money",
            render: (gift) =>
              gift.status === "succeeded" ? <Money cents={gift.stripeFeeCents} /> : "None",
          },
        ] satisfies MoneyColumn<Gift>[])),
    {
      key: "net",
      header: "Net",
      align: "money",
      render: (gift) => (gift.status === "succeeded" ? <Money cents={giftNet(gift)} /> : "None"),
    },
    ...(brief
      ? []
      : ([
          { key: "method", header: "Method", render: (gift) => methodWords(gift) },
        ] satisfies MoneyColumn<Gift>[])),
  ];
  return (
    <MoneyTable
      caption={caption}
      columns={columns}
      rows={gifts}
      rowKey={(gift) => gift.id}
      empty={empty}
      narrow={brief}
    />
  );
}
