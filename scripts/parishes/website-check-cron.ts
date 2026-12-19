/**
 * The parish website check, one bounded batch: Railway's cron service
 * `parish-website-check` starts this on its schedule, it checks the parishes that are due
 * (src/lib/admin-worker/parish-website-match.ts), writes the results and exits, so the
 * service costs nothing between runs and never shares a process with web requests.
 *
 * Built into one file by Dockerfile.parish-check (esbuild; @prisma/client stays outside the
 * bundle), run as `node dist/parish-website-check.mjs`. Locally:
 *
 *   npx tsx scripts/parishes/website-check-cron.ts --dry-run --limit=200
 *
 * --dry-run reads and judges but writes nothing (a measuring run); it prints the run's CPU
 * time, peak memory, requests and outcomes as one JSON line. With --dry-run,
 * --start-after=<id> starts there instead of at the stored cursor, and --report=<file>
 * writes one JSON line per parish checked.
 *
 * Variables: DATABASE_URL; PARISH_WEBSITE_CHECK=off pauses it (the job then exits before
 * touching the database; the console shows the last run's time); PARISH_WEBSITE_CHECK_LIMIT,
 * _CONCURRENCY, _BUDGET_MS, _RUN_REQUESTS and _DAILY_REQUESTS bound a run.
 */
import { appendFileSync } from "node:fs";
import { setPriority } from "node:os";

import { PrismaClient } from "@prisma/client";

import { runParishWebsiteMatch } from "@/lib/admin-worker/parish-website-match";
import { websiteMatchEnabled } from "@/lib/admin-worker/parish-website-match-summary";

function arg(name: string): string | null {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
}

function numberArg(name: string): number | undefined {
  const v = Number(arg(name));
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

async function main(): Promise<number> {
  // Lowest scheduling priority: the check never competes with anything else on its host.
  try {
    setPriority(19);
  } catch {
    /* not permitted: fine */
  }
  const dryRun = process.argv.includes("--dry-run");
  // Paused: exit before any database work (a paused cron still starts its container on
  // schedule; for a long pause, remove the cron schedule instead).
  if (!websiteMatchEnabled()) {
    console.log(JSON.stringify({ job: "parish-website-check", paused: true }));
    return 0;
  }
  const budgetMs =
    numberArg("budget-ms") ?? Number(process.env.PARISH_WEBSITE_CHECK_BUDGET_MS || 600_000);
  // A hard stop well after the run's own budget: a hung socket can never keep the
  // container (and its bill) alive.
  const guard = setTimeout(() => {
    console.error("[parish-website-check] hard stop: the run outlived its budget");
    process.exit(2);
  }, budgetMs + 120_000);
  guard.unref();

  const prisma = new PrismaClient({ log: ["error"] });
  const started = Date.now();
  const cpuStart = process.cpuUsage();
  try {
    const out = await runParishWebsiteMatch(prisma, {
      dryRun,
      limit: numberArg("limit"),
      concurrency: numberArg("concurrency"),
      budgetMs,
      maxRequests: numberArg("max-requests"),
      startAfter: arg("start-after") ?? undefined,
      // --report=<file> (dry runs): one JSON line per parish checked, for review.
      onCheck:
        dryRun && arg("report")
          ? (row, check) =>
              appendFileSync(
                arg("report")!,
                JSON.stringify({
                  slug: row.slug,
                  website: row.website,
                  address: row.address,
                  city: row.city,
                  outcome: check.outcome,
                  page: check.page,
                  signals: check.signals,
                  negatives: check.negatives,
                  detail: check.detail,
                  excerpt: check.excerpt,
                }) + "\n",
              )
          : undefined,
    });
    const cpu = process.cpuUsage(cpuStart);
    const seconds = (Date.now() - started) / 1000;
    console.log(
      JSON.stringify({
        job: "parish-website-check",
        dryRun,
        seconds: Math.round(seconds),
        cpuSeconds: Number(((cpu.user + cpu.system) / 1e6).toFixed(1)),
        peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024),
        requests: out.requests,
        requestsPerHour: seconds > 0 ? Math.round((out.requests / seconds) * 3600) : 0,
        checked: out.checked,
        confirmed: out.confirmed,
        unchanged: out.unchanged,
        stale: out.stale,
        unconfirmed: out.unconfirmed,
        healthChecked: out.healthChecked,
        // Found bad once and still shown (read again a day later); hidden on a second reading.
        suspected: out.suspected,
        suppressed: out.suppressed,
        restored: out.restored,
        errors: out.errors,
        stoppedBy: out.stoppedBy,
        outcomes: out.outcomes,
        detail: out.detail,
      }),
    );
    // A failed run (a database error before or during the batch) exits 1 so Railway shows it.
    return out.errors > 0 && out.checked === 0 && !out.stoppedBy ? 1 : 0;
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error("[parish-website-check] failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
