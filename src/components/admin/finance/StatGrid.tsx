import Link from "next/link";
import type { ReactNode } from "react";

import { usd } from "@/lib/finance/money";

export interface MoneyStatItem {
  label: string;
  /** Cents, or words in place of a figure, or null when it could not be read: never drawn as zero. */
  value: number | string | null;
  href?: string;
  note?: ReactNode;
}

/** The money tiles: the Dashboard's card, with a smaller numeral so $1,234,567.89 fits. */
export function StatGrid({ items }: { items: readonly MoneyStatItem[] }) {
  return (
    <div className="admin__stats">
      {items.map((item) => {
        const figure = typeof item.value === "number";
        const body = (
          <>
            <span className="admin__stat-label">{item.label}</span>
            <span
              className={`admin__stat-value ${figure ? "admin__stat-value--money" : "admin__stat-value--unknown"}`}
            >
              {typeof item.value === "number" ? usd(item.value) : (item.value ?? "Not available")}
            </span>
            {item.note ? <span className="admin__stat-note">{item.note}</span> : null}
          </>
        );
        return item.href ? (
          <Link key={item.label} href={item.href} className="admin__stat admin__stat--link">
            {body}
          </Link>
        ) : (
          <div key={item.label} className="admin__stat">
            {body}
          </div>
        );
      })}
    </div>
  );
}
