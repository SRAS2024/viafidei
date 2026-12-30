import type { Metadata } from "next";
import Link from "next/link";

import { DonationsTable } from "@/components/admin/finance/DonationsTable";
import { Pager } from "@/components/admin/finance/Pager";
import { requireAdminPage } from "@/lib/admin/guard";
import { can } from "@/lib/admin/permissions";
import {
  donorsOf,
  filterQuery,
  giftsWhere,
  listGifts,
  readFilter,
  search,
  STATUS_FILTERS,
} from "@/lib/finance/donations";
import { counted } from "@/lib/finance/money";
import { LIVE_PROBLEM } from "@/lib/finance/stripe-live";
import { COUNTED_IN } from "@/lib/finance/words";
import { pageParam } from "@/lib/support/pagination";

export const metadata: Metadata = { title: "Donations" };
export const dynamic = "force-dynamic";

/** Every donation, finished or not, newest first, found by status, dates and donor. */
export default async function DonationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdminPage("finance.read");
  const query = await searchParams;
  const filter = readFilter(query);
  const now = new Date();
  const found = await search(filter);
  const { gifts, pages } = await listGifts(giftsWhere(filter, found), pageParam(query.page));
  // A Stripe that did not answer the search is not waited for a second time.
  const donors = found.problem
    ? { facts: new Map(), problem: found.problem }
    : await donorsOf(gifts, found.charges);

  const chosen = filterQuery(filter);
  const filtered = chosen.size > 0;
  const href = (page: number) => {
    const next = new URLSearchParams(chosen);
    if (page > 1) next.set("page", String(page));
    return `/admin/finance/donations${next.size > 0 ? `?${next}` : ""}`;
  };

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Donations</h1>
      </div>

      <form method="get" className="admin__form admin__form--inline" role="search">
        <div className="admin__form-row">
          <div>
            <label htmlFor="donations-status">Status</label>
            <select
              id="donations-status"
              name="status"
              className="field"
              defaultValue={filter.status}
            >
              <option value="">Any</option>
              {STATUS_FILTERS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="donations-from">From</label>
            <input
              id="donations-from"
              name="from"
              type="date"
              className="field"
              defaultValue={filter.from}
            />
          </div>
          <div>
            <label htmlFor="donations-to">To</label>
            <input
              id="donations-to"
              name="to"
              type="date"
              className="field"
              defaultValue={filter.to}
            />
          </div>
          <div>
            <label htmlFor="donations-q">Donor or receipt number</label>
            <input
              id="donations-q"
              name="q"
              type="search"
              className="field"
              defaultValue={filter.q}
              autoCapitalize="none"
              aria-describedby="donations-help"
            />
          </div>
        </div>
        <p className="admin__hint" id="donations-help">
          A name, an email address or a receipt number, where Stripe has one. The id of a donation
          or a payment works too.
        </p>
        <div className="admin__actions">
          <button type="submit" className="btn">
            Show
          </button>
          {filtered ? (
            <Link href="/admin/finance/donations" className="btn btn--quiet">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <section className="admin__section" aria-labelledby="donations-list">
        <h2 id="donations-list">{filtered ? "What was found" : "All donations"}</h2>
        {found.problem ? (
          <p className="admin__notice">
            {LIVE_PROBLEM[found.problem]} Until then, only email addresses and ids can be searched
            for.
          </p>
        ) : donors.problem ? (
          <p className="admin__notice">
            {LIVE_PROBLEM[donors.problem]} Until then, donors are not shown.
          </p>
        ) : null}
        {found.readOnly !== null ? (
          <p className="admin__notice">
            Only the newest {counted(found.readOnly, "payment")} at Stripe could be looked through.
            Choose dates to look further back.
          </p>
        ) : null}
        {gifts.length > 0 ? (
          <p className="finance__line">
            {counted(pages.total, "donation")}, newest first. {COUNTED_IN}
          </p>
        ) : null}
        <DonationsTable
          gifts={gifts}
          donors={donors.facts}
          now={now}
          caption={
            pages.pageCount > 1
              ? `Donations, newest first, page ${pages.page} of ${pages.pageCount}`
              : "Donations, newest first"
          }
          empty={filtered ? "No donation matches." : "There are no donations yet."}
        />
        <Pager pages={pages} href={href} what="donations" />
        {gifts.length > 0 && can(admin.role, "finance.report") ? (
          <p className="admin__actions">
            <a
              href={`/api/admin/finance/donations/csv${filtered ? `?${chosen}` : ""}`}
              className="btn btn--quiet"
            >
              Download {filtered ? "these" : "all"} as a CSV file
            </a>
          </p>
        ) : null}
      </section>
    </div>
  );
}
