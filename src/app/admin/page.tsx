import type { Metadata } from "next";
import Link from "next/link";

import { Stat } from "@/components/admin/Stat";
import { readNavCounts } from "@/lib/admin/counts";
import {
  readAccountCounts,
  readMonthGifts,
  readWorkerSummary,
  WORKER_STATE_WORDS,
} from "@/lib/admin/dashboard";
import { requireAdminPage } from "@/lib/admin/guard";
import { can } from "@/lib/admin/permissions";
import { readAdminEmail } from "@/lib/email/admin-send";
import { readResendApiKey } from "@/lib/email/resend";
import { readStripeConfig } from "@/lib/give/stripe";
import { EmailNotConfiguredBanner } from "./_dashboard/EmailNotConfiguredBanner";

export const metadata: Metadata = { title: { absolute: "Dashboard · Admin · Via Fidei" } };

// The page reads settings such as RESEND_API_KEY. Without `force-dynamic`, Next.js could
// render it once at build time and serve that snapshot after the operator sets the key.
export const dynamic = "force-dynamic";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** The numbers an admin wants first, each a link to where it is acted on. */
export default async function AdminHome() {
  const admin = await requireAdminPage("overview.read");
  const show = {
    accounts: can(admin.role, "accounts.read"),
    held: can(admin.role, "moderation.read"),
    support: can(admin.role, "support.read"),
    finance: can(admin.role, "finance.read"),
    system: can(admin.role, "system.read"),
  };
  const [accounts, counts, gifts, worker] = await Promise.all([
    show.accounts ? readAccountCounts() : null,
    readNavCounts(admin.id, admin.role),
    show.finance ? readMonthGifts() : null,
    show.system ? readWorkerSummary() : null,
  ]);

  const caption = (value: number | null, words: string) => (value === null ? undefined : words);
  const queue = counts.supportQueue ?? null;

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Dashboard</h1>
      </div>

      {show.system ? <EmailNotConfiguredBanner /> : null}

      {accounts ? (
        <section className="admin__section" aria-labelledby="dashboard-accounts">
          <h2 id="dashboard-accounts">Accounts</h2>
          <div className="admin__stats">
            <Stat
              label="Accounts"
              value={accounts.total}
              href="/admin/accounts"
              note={caption(accounts.total, "in all")}
            />
            <Stat
              label="New this week"
              value={accounts.newThisWeek}
              href="/admin/accounts"
              note={caption(accounts.newThisWeek, "made in the last 7 days")}
            />
            {show.held ? (
              <Stat
                label="Held accounts"
                value={accounts.held}
                href="/admin/accounts/held"
                note={caption(accounts.held, "on hold now")}
              />
            ) : null}
          </div>
          <div className="admin__stats">
            <Stat
              label="Website sign-ins"
              value={accounts.websiteSignIns}
              href="/admin/accounts/sign-ins?door=website&kind=sign-in"
              note={caption(accounts.websiteSignIns, "in the last 7 days")}
            />
            <Stat
              label="App sign-ins"
              value={accounts.appSignIns}
              href="/admin/accounts/sign-ins?door=app&kind=sign-in"
              note={caption(accounts.appSignIns, "in the last 7 days")}
            />
          </div>
        </section>
      ) : null}

      {show.support || show.finance ? (
        <section className="admin__section" aria-labelledby="dashboard-waiting">
          <h2 id="dashboard-waiting">{show.finance ? "Support and donations" : "Support"}</h2>
          <div className="admin__stats">
            {show.support ? (
              <Stat
                label="Support queue"
                value={queue}
                href="/admin/support"
                note={caption(queue, "tickets waiting")}
              />
            ) : null}
            {show.finance ? (
              <Link href="/admin/finance/donations" className="admin__stat admin__stat--link">
                <span className="admin__stat-label">Donations this month</span>
                <span className="admin__stat-value admin__stat-value--money">
                  {gifts ? usd.format(gifts.giftCents / 100) : "—"}
                </span>
                <span className="admin__stat-note">
                  {gifts
                    ? `${gifts.count} ${gifts.count === 1 ? "gift" : "gifts"}${
                        gifts.refundedCents > 0
                          ? `, ${usd.format(gifts.refundedCents / 100)} refunded`
                          : ""
                      }`
                    : "not available"}
                </span>
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}

      {show.system ? (
        <section className="admin__section" aria-labelledby="dashboard-worker">
          <h2 id="dashboard-worker">Admin Worker</h2>
          <div className="admin__panel" data-status={worker?.state?.toLowerCase() ?? "unknown"}>
            {worker ? (
              <dl className="admin__facts">
                <div>
                  <dt>Status</dt>
                  <dd>{worker.state ? WORKER_STATE_WORDS[worker.state] : "Not available"}</dd>
                </div>
                <div>
                  <dt>Build queue</dt>
                  <dd>
                    {worker.pending} pending, {worker.running} running, {worker.failed} failed
                  </dd>
                </div>
                <div>
                  <dt>Waiting for QA</dt>
                  <dd>{worker.qaPending}</dd>
                </div>
              </dl>
            ) : (
              <p>The Admin Worker’s status is not available.</p>
            )}
            <p className="small">
              It is switched on and off in the Via Fidei app on the Mac.{" "}
              <Link href="/admin/diagnostics">Operations</Link> and the{" "}
              <Link href="/admin/logs/worker">Worker log</Link> show what it is doing.
            </p>
          </div>
        </section>
      ) : null}

      {show.system ? (
        <section className="admin__section" aria-labelledby="dashboard-services">
          <h2 id="dashboard-services">Services</h2>
          <ul className="admin__flags" role="list">
            {(
              [
                ["Database", Boolean(process.env.DATABASE_URL)],
                ["Email", readResendApiKey() !== null],
                ["Admin email address", readAdminEmail() !== null],
                ["Donations (Stripe)", readStripeConfig() !== null],
              ] as const
            ).map(([label, on]) => (
              <li key={label} className="admin__flag" data-on={String(on)}>
                {label}: {on ? "set" : "not set"}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
