import { defineRailway, github, preserve, project, service } from "railway/iac";

// How Railway builds and starts Via Fidei (project feisty-success). This file
// replaces railway.json and railway.worker.json: Railway stops reading those
// Config as Code files on 2026-12-01.
//
// Railway never reads this file during a deploy. `railway config apply` copies
// these settings onto the services, and every later deploy uses them. Editing
// this file changes nothing until someone applies it: read .railway/README.md
// first.
//
// A named partial: the file manages only the two services it declares. The
// Postgres database and its volume are not listed and are never touched. A file
// without a partial would manage the whole project, and an apply would then
// delete every service or database it does not list.
//
// Inside a declared service, leaving something out also means "remove it". So
// each service names its GitHub source and every variable it has on Railway.
// preserve() keeps a variable's value exactly as Railway stores it; no value
// is ever written here.
export const partial = "viafidei";

export default defineRailway(() => {
  // The web app at https://etviafidei.com. scripts/start.sh waits for the
  // database, runs `prisma migrate deploy` and validates the schema before the
  // server starts.
  const web = service("viafidei", {
    source: github("SRAS2024/viafidei", { branch: "main" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile",
    },
    deploy: {
      startCommand: "./scripts/start.sh",
      healthcheckPath: "/api/health/live",
      healthcheckTimeout: 180,
      // Restarted on failure: Railway's default restart policy. Railway does
      // not store a default, so restartPolicyType: "ON_FAILURE" written here
      // would show as a change in every plan.
      restartPolicyMaxRetries: 5,
    },
    env: {
      ADMIN_EMAIL: preserve(),
      ADMIN_PASSWORD: preserve(),
      ADMIN_USERNAME: preserve(),
      ADMIN_WORKER_OPEN_INTERNET: preserve(),
      // The Averentium Console's support desk URL (src/lib/support/desk.ts), read before
      // the old HELP_SUPPORT_URL. Set on Railway BEFORE an apply, like every name here.
      AVERENTIUM_SUPPORT_URL: preserve(),
      DATABASE_URL: preserve(),
      // The old name of the desk's URL, read only while AVERENTIUM_SUPPORT_URL is unset.
      HELP_SUPPORT_URL: preserve(),
      RESEND_API_KEY: preserve(),
      SESSION_SECRET: preserve(),
      // Gifts on /give: the separate "Via Fidei" Stripe account, already set on Railway;
      // never replace them with Averentium LLC's (Help's) keys (src/lib/give/stripe.ts).
      STRIPE_PUBLISHABLE_KEY: preserve(),
      STRIPE_SECRET_KEY: preserve(),
      // Signs the Averentium Console's calls to /api/averentium/* (src/lib/give/console-auth.ts).
      VIAFIDEI_CONSOLE_SECRET: preserve(),
      VIAFIDEI_SUPPORT_SECRET: preserve(),
    },
  });

  // The retained Admin Worker service, parked: the worker runs on the
  // operator's Mac. scripts/worker-service-parked.sh only sleeps, and Railway
  // sleeps the idle service. To restore cloud execution, read the comments in
  // that script first.
  const worker = service("joyful-upliftment", {
    source: github("SRAS2024/viafidei", { branch: "main" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile.worker",
    },
    deploy: {
      startCommand: "sh scripts/worker-service-parked.sh",
      sleepApplication: true,
      // Restarted on failure, Railway's default (see the web service above).
      restartPolicyMaxRetries: 5,
    },
    env: {
      ADMIN_EMAIL: preserve(),
      ADMIN_PASSWORD: preserve(),
      ADMIN_USERNAME: preserve(),
      ADMIN_WORKER_OPEN_INTERNET: preserve(),
      DATABASE_URL: preserve(),
      RESEND_API_KEY: preserve(),
      SESSION_SECRET: preserve(),
    },
  });

  // The parish website check (docs/operations/parish-website-check.md): a cron job, not a
  // server. Railway starts it on the schedule; it checks a bounded batch of parish websites
  // (at most 10 minutes and 1,200 requests a run, 30,000 a day), writes the results and
  // exits, so it costs nothing between runs and never shares a process with the web app.
  // A run still going when the next is due makes Railway skip that one.
  // Pause: set PARISH_WEBSITE_CHECK to "off" here and apply (or, until the next apply, in
  // the dashboard); each run then exits before touching the database. For a long pause,
  // set cronSchedule to null and apply: no container starts at all.
  const parishCheck = service("parish-website-check", {
    source: github("SRAS2024/viafidei", { branch: "main" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile.parish-check",
      // Rebuilt only when what the bundle is made of changes (it pulls in shared src).
      watchPatterns: [
        "Dockerfile.parish-check",
        "scripts/parishes/website-check-cron.ts",
        "src/**",
        "prisma/**",
        "package.json",
        "package-lock.json",
        "tsconfig.json",
      ],
    },
    deploy: {
      startCommand: "node --max-old-space-size=192 dist/parish-website-check.mjs",
      // Every 30 minutes (UTC): 48 runs a day.
      cronSchedule: "*/30 * * * *",
      // A cron job that exits is finished, not failed: never restarted.
      restartPolicyType: "NEVER",
      // Half a vCPU and 384 MB: a measured run peaks well below both.
      limitOverride: { containers: { cpu: 0.5, memoryBytes: 384 * 1024 * 1024 } },
    },
    env: {
      // The web service's own database URL (a reference; no value is written here).
      DATABASE_URL: web.env.DATABASE_URL,
      PARISH_WEBSITE_CHECK: "on",
      PARISH_WEBSITE_CHECK_LIMIT: "300",
      PARISH_WEBSITE_CHECK_CONCURRENCY: "8",
      PARISH_WEBSITE_CHECK_BUDGET_MS: "600000",
      PARISH_WEBSITE_CHECK_RUN_REQUESTS: "1200",
      PARISH_WEBSITE_CHECK_DAILY_REQUESTS: "30000",
    },
  });

  return project("feisty-success", {
    resources: [web, worker, parishCheck],
  });
});
