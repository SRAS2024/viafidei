import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

// E2E and visual regression suite. Browsers are NOT installed by default;
// run `npx playwright install --with-deps` before invoking `npm run test:e2e`.
// CI runs this in a separate job that explicitly installs browsers.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 5"] },
    },
    // Safari's engine, where a press on a link focuses no link. CI installs only
    // Chromium, so it is asked for by name: E2E_WEBKIT=1 ... --project=webkit
    ...(process.env.E2E_WEBKIT ? [{ name: "webkit", use: { ...devices["Desktop Safari"] } }] : []),
  ],
  webServer: {
    // `next start` cannot serve an `output: "standalone"` build — it warns and
    // then serves empty HTML, which is why every smoke test used to fail
    // looking for a <header>. scripts/start-standalone.sh runs the same
    // standalone server the container runs, so e2e exercises production's
    // server rather than a different one. PORT is read by that server.
    command: "npm run start:standalone",
    url: BASE_URL,
    // E2E_BASE_URL may be a local https proxy with a self-signed certificate (WebKit keeps
    // the production server's Secure session cookie only over https).
    ignoreHTTPSErrors: true,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NODE_ENV: "production",
      // The standalone server takes its port from the environment — there is
      // no `-p` flag to pass it — so BASE_URL and the server must agree here.
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      SESSION_SECRET:
        process.env.SESSION_SECRET ?? "e2e-only-session-secret-must-be-32-chars-minimum",
      // A production server refuses to read its configuration without the admin sign-in
      // (src/lib/env.ts), and everything that reads it then fails: in CI, which has no
      // .env, every sign-up's verification email threw, the page said "could not be sent"
      // (?sent=0), and each sign-up test waited out its 30 s (the job ran past 40 min).
      // Stand-ins for this server only: not real credentials, and never set on Railway.
      ADMIN_USERNAME: process.env.ADMIN_USERNAME ?? "e2e-admin-stand-in",
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? "e2e-only-admin-password-not-real",
      // Stand-in keys so /give mounts its (stubbed) Stripe.js: e2e/give.spec.ts replaces
      // https://js.stripe.com/v3/ and answers /api/give/* itself, so neither key ever
      // reaches Stripe. Not real keys, and never set on Railway.
      STRIPE_PUBLISHABLE_KEY: "pk_test_e2eStubOnlyNotARealKey",
      STRIPE_SECRET_KEY: "sk_test_e2eStubOnlyNotARealKey",
      DATABASE_URL:
        process.env.E2E_DATABASE_URL ??
        process.env.TEST_DATABASE_URL ??
        process.env.DATABASE_URL ??
        "postgresql://postgres:postgres@localhost:5432/viafidei_e2e_test",
    },
  },
});
