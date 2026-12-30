import type { ReactNode } from "react";

import type { GiftTotals } from "@/lib/finance/totals";
import { Money } from "./Money";
import { MoneyTable, type MoneyColumn } from "./MoneyTable";

export type TotalsRow = { key: string; label: ReactNode; totals: GiftTotals };

const money = (key: keyof GiftTotals, header: string): MoneyColumn<TotalsRow> => ({
  key,
  header,
  align: "money",
  render: (row) => <Money cents={row.totals[key]} />,
});

const COLUMNS: MoneyColumn<TotalsRow>[] = [
  {
    key: "period",
    header: "Period",
    names: true,
    render: (row) => <span className="finance__whole">{row.label}</span>,
  },
  { key: "gifts", header: "Donations", align: "money", render: (row) => row.totals.gifts },
  money("givenCents", "Given"),
  money("feeCoveredCents", "Card fees covered"),
  money("stripeFeeCents", "Stripe fees"),
  money("refundedCents", "Refunded"),
  money("disputedCents", "Held or lost in disputes"),
  money("netCents", "Net"),
];

/** Donations summed up over some periods, a row each. */
export function TotalsTable({
  caption,
  rows,
  total,
  links = false,
}: {
  caption: string;
  rows: readonly TotalsRow[];
  total?: TotalsRow;
  links?: boolean;
}) {
  return (
    <MoneyTable
      caption={caption}
      columns={COLUMNS}
      rows={rows}
      rowKey={(row) => row.key}
      empty=""
      links={links}
      total={total}
    />
  );
}
