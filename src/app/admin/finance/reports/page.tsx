import type { Metadata } from "next";
import Link from "next/link";

import { TotalsTable } from "@/components/admin/finance/TotalsTable";
import { requireAdminPage } from "@/lib/admin/guard";
import { can } from "@/lib/admin/permissions";
import { counted } from "@/lib/finance/money";
import { monthLabel } from "@/lib/finance/periods";
import { addTotals, monthsOf, yearsOf } from "@/lib/finance/totals";
import { COUNTED_IN, NET_IS } from "@/lib/finance/words";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

/** Donations by year and by month, on the page and as files. */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const admin = await requireAdminPage("finance.read");
  const now = new Date();
  const years = await yearsOf(now);
  const asked = (await searchParams).year;
  const chosen = years.find((row) => row.key === asked) ?? years[0]!;
  const months = await monthsOf(chosen.year, now);
  const all = addTotals(years.map((row) => row.totals));
  const canSave = can(admin.role, "finance.report");

  if (all.gifts === 0) {
    return (
      <div className="admin__page">
        <div className="admin__page-head">
          <h1 className="admin__title">Reports</h1>
        </div>
        <p>No donation has been received yet, so there is nothing to report.</p>
      </div>
    );
  }

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Reports</h1>
        <p className="admin__lede">
          {COUNTED_IN} {NET_IS}
          {all.feesUnknown > 0
            ? ` Stripe’s fee for ${counted(all.feesUnknown, "donation")} is not known yet, so it is not taken off.`
            : ""}
        </p>
      </div>

      <section className="admin__section" aria-labelledby="report-years">
        <h2 id="report-years">By year</h2>
        <TotalsTable
          caption="Donations by year, newest first"
          rows={years.map(({ key, totals }) => ({ key, label: key, totals }))}
          total={years.length > 1 ? { key: "total", label: "All years", totals: all } : undefined}
        />
        {canSave ? (
          <p className="admin__actions">
            <a href="/api/admin/finance/reports/csv" className="btn btn--quiet">
              Download the years as a CSV file
            </a>
          </p>
        ) : null}
      </section>

      <section className="admin__section" aria-labelledby="report-months">
        <h2 id="report-months">{chosen.key} by month</h2>
        {years.length > 1 ? (
          <nav aria-label="Year">
            <ul className="admin__tabs" role="list">
              {years.map(({ key }) => (
                <li key={key}>
                  <Link
                    href={`/admin/finance/reports?year=${key}`}
                    className="admin__tab"
                    aria-current={key === chosen.key ? "page" : undefined}
                  >
                    {key}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <TotalsTable
          caption={`Donations in ${chosen.key}, by month`}
          rows={months.map(({ key, year, month, totals }) => ({
            key,
            label: monthLabel(year, month!),
            totals,
          }))}
          total={{ key: "total", label: `All of ${chosen.key}`, totals: chosen.totals }}
        />
        {canSave ? (
          <div className="admin__actions">
            <a
              href={`/api/admin/finance/reports/csv?year=${chosen.key}`}
              className="btn btn--quiet"
            >
              Download {chosen.key} by month as a CSV file
            </a>
            {chosen.totals.gifts > 0 ? (
              <a
                href={`/api/admin/finance/donations/csv?from=${chosen.key}-01-01&to=${chosen.key}-12-31`}
                className="btn btn--quiet"
              >
                Download the donations of {chosen.key} as a CSV file
              </a>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
