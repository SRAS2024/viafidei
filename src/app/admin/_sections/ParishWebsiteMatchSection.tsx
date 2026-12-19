/**
 * "Parish websites" block for the admin diagnostics page: how far the worker has come in
 * confirming parish websites by the parish's own address (parish-website-match.ts).
 *
 * Purely presentational: it takes the already-read summary (indexed reads of the lane's
 * own records). Plain headings, a definition list and captioned tables, so VoiceOver reads
 * each number with its label.
 */
import type { ParishWebsiteMatchSummary } from "@/lib/admin-worker/parish-website-match-summary";

const OUTCOME_LABELS: Record<string, string> = {
  "no-address-match": "Site does not show the address on file",
  "single-signal": "Address matches, but nothing else on the site agrees",
  "generic-page": "The parish's page now leads to a shared site's home page",
  parked: "Parked or for-sale domain",
  placeholder: "Placeholder or default page",
  hijacked: "The domain now carries spam (taken over)",
  merged: "The site says the parish merged or closed",
  "moved-away": "The website now leads to another site that does not name the parish",
  "tls-error": "The site's security certificate could not be verified",
  "bot-challenge": "The site answered with a bot check (tried again later)",
  "address-differs": "Site gives another house number on the street on file",
  "name-missing": "Shared site shows the address but not the parish's name",
  "directory-page": "Address only on a list of many places",
  "communion-doubt": "Site suggests a community not in communion (left to the communion check)",
  "needs-browser": "Site is built in the browser (not read)",
  "no-street-on-file": "No house number on file",
  "denied-host": "Directory, map, travel or social-media site",
  "robots-disallowed": "The site's robots.txt asks us not to read it",
  unreachable: "Site did not answer",
  "http-error": "Site answered with an error",
  "not-html": "Not a web page",
  "giving-redirect": "Leads into a giving page (not followed)",
  "blocked-address": "Points to a private network address (refused)",
  "bad-url": "Website on file is not a valid web address",
};

function n(value: number | null | undefined): string {
  return typeof value === "number" ? value.toLocaleString("en-US") : "—";
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function when(value: unknown): string {
  if (typeof value !== "string" && !(value instanceof Date)) return "never";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "never"
    : d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export function ParishWebsiteMatchSection({ summary }: { summary: ParishWebsiteMatchSummary }) {
  const confirmed = summary.byVerdict.confirmed ?? 0;
  const stale = summary.byVerdict.stale ?? 0;
  const unconfirmed = summary.byVerdict.unconfirmable ?? 0;
  const checked = confirmed + stale + unconfirmed;
  const shown = confirmed + stale + summary.officialConfirmed;
  const run = summary.lastRun;
  const outcomes = Object.entries(summary.byOutcome).sort((a, b) => b[1] - a[1]);

  return (
    <section
      aria-labelledby="parish-websites-heading"
      className="rounded-sm border border-slate-300 p-4"
    >
      <h2 id="parish-websites-heading" className="font-display text-2xl text-ink">
        Parish websites
      </h2>
      <p className="mt-1 font-serif text-sm text-ink-soft">
        A scheduled job on Railway reads each parish&apos;s website and confirms it when a page
        shows the parish&apos;s own address and something that tells this parish from its neighbours
        agrees too (its phone number, its name in the page&apos;s headings, or a map pin within 200
        metres). Only confirmed websites are shown in the apps and on the site; the others show the
        parish card. A shown website is hidden only when two checks at least a day apart find its
        site taken over, parked or moved away; a site that does not answer is never hidden, and is
        looked at again after two days.{" "}
        {run?.paused === true
          ? `The check is paused (seen ${when(run.pausedSeenAt)}).`
          : run
            ? "The check is running on its schedule."
            : "The check has not run yet."}
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-ink-soft">Websites shown</dt>
          <dd className="font-mono">{n(shown)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Confirmed by address</dt>
          <dd className="font-mono">{n(confirmed)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Confirmed by official directories</dt>
          <dd className="font-mono">{n(summary.officialConfirmed)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Parishes with a website on file</dt>
          <dd className="font-mono">{n(summary.withWebsite)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Checked so far</dt>
          <dd className="font-mono">{n(checked)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Checked in the last day</dt>
          <dd className="font-mono">{n(summary.checkedLast24h)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Newly confirmed this week</dt>
          <dd className="font-mono">{n(summary.confirmedLast7d)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">No longer confirming (for your review)</dt>
          <dd className="font-mono">{n(stale)}</dd>
        </div>
        <div>
          <dt className="text-ink-soft">Last run</dt>
          <dd className="font-mono">
            {when(run?.at)}
            {run?.at
              ? ` · ${n(num(run.checked))} checked, ${n(num(run.confirmed))} confirmed, ${n(num(run.stale))} stale, ${n(num(run.suspected))} found bad once, ${n(num(run.suppressed))} hidden, ${n(num(run.requests))} requests`
              : ""}
          </dd>
        </div>
        <div>
          <dt className="text-ink-soft">Last run&apos;s errors</dt>
          <dd className="font-mono">
            {n(num(run?.errors))}
            {typeof run?.lastError === "string" && run.lastError ? ` · ${run.lastError}` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-ink-soft">Last run&apos;s cost</dt>
          <dd className="font-mono">
            {run?.at
              ? `${Math.round(num(run.durationMs) / 1000)} s, ${n(num(run.cpuMs))} ms CPU, ${n(num(run.peakRssMb))} MB peak`
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-ink-soft">Requests today</dt>
          <dd className="font-mono">{n(num(run?.requestsToday))}</dd>
        </div>
      </dl>

      {outcomes.length > 0 && (
        <table className="mt-4 w-full text-xs">
          <caption className="text-left font-display text-base text-ink">
            Why websites are not confirmed yet
          </caption>
          <thead>
            <tr className="text-left uppercase text-ink-soft">
              <th scope="col" className="py-1">
                Reason
              </th>
              <th scope="col" className="text-right">
                Parishes
              </th>
            </tr>
          </thead>
          <tbody>
            {outcomes.map(([outcome, count]) => (
              <tr key={outcome} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {OUTCOME_LABELS[outcome] ?? outcome}
                </th>
                <td className="text-right font-mono">{n(count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {summary.suspect.length > 0 && (
        <table className="mt-4 w-full text-xs">
          <caption className="text-left font-display text-base text-ink">
            Websites one check found taken over, parked or moved away (still shown; hidden only if a
            second check a day or more later finds the same)
          </caption>
          <thead>
            <tr className="text-left uppercase text-ink-soft">
              <th scope="col" className="py-1">
                Parish
              </th>
              <th scope="col">Website</th>
              <th scope="col">Found</th>
              <th scope="col">First found</th>
              <th scope="col">Last checked</th>
            </tr>
          </thead>
          <tbody>
            {summary.suspect.map((row) => (
              <tr key={row.slug} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {row.title}
                </th>
                <td className="break-all">{row.website}</td>
                <td>{row.detail || (OUTCOME_LABELS[row.verdict] ?? row.verdict)}</td>
                <td className="font-mono">{when(row.since)}</td>
                <td className="font-mono">{when(row.checkedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {summary.hidden.length > 0 && (
        <table className="mt-4 w-full text-xs">
          <caption className="text-left font-display text-base text-ink">
            Websites hidden because the site was taken over, parked or moved away (the website is
            kept and shown again when the site is healthy)
          </caption>
          <thead>
            <tr className="text-left uppercase text-ink-soft">
              <th scope="col" className="py-1">
                Parish
              </th>
              <th scope="col">Website</th>
              <th scope="col">Found</th>
              <th scope="col">Last checked</th>
            </tr>
          </thead>
          <tbody>
            {summary.hidden.map((row) => (
              <tr key={row.slug} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {row.title}
                </th>
                <td className="break-all">{row.website}</td>
                <td>{row.detail || (OUTCOME_LABELS[row.verdict] ?? row.verdict)}</td>
                <td className="font-mono">{when(row.checkedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {summary.stale.length > 0 && (
        <table className="mt-4 w-full text-xs">
          <caption className="text-left font-display text-base text-ink">
            Confirmed websites that no longer show the address (still shown until you decide)
          </caption>
          <thead>
            <tr className="text-left uppercase text-ink-soft">
              <th scope="col" className="py-1">
                Parish
              </th>
              <th scope="col">Website</th>
              <th scope="col">Last checked</th>
              <th scope="col">Why</th>
            </tr>
          </thead>
          <tbody>
            {summary.stale.map((row) => (
              <tr key={row.slug} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {row.title}
                </th>
                <td className="break-all">{row.website}</td>
                <td className="font-mono">{when(row.checkedAt)}</td>
                <td>{OUTCOME_LABELS[row.outcome] ?? row.outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {summary.recent.length > 0 && (
        <table className="mt-4 w-full text-xs">
          <caption className="text-left font-display text-base text-ink">
            Recently confirmed
          </caption>
          <thead>
            <tr className="text-left uppercase text-ink-soft">
              <th scope="col" className="py-1">
                Parish
              </th>
              <th scope="col">Page that shows the address</th>
              <th scope="col">Checked</th>
            </tr>
          </thead>
          <tbody>
            {summary.recent.map((row) => (
              <tr key={row.slug} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {row.title}
                </th>
                <td className="break-all">{row.page}</td>
                <td className="font-mono">{when(row.checkedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
