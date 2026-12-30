import { usd } from "@/lib/finance/money";

/**
 * One amount. Null is never drawn as zero: it says that the figure is not known, which on
 * these pages means Stripe has not said it yet.
 */
export function Money({
  cents,
  unknown = "Not known yet",
}: {
  cents: number | null;
  unknown?: string;
}) {
  if (cents === null) return <span className="admin__money--unknown">{unknown}</span>;
  return (
    <span className={cents < 0 ? "admin__money admin__money--negative" : "admin__money"}>
      {usd(cents)}
    </span>
  );
}
