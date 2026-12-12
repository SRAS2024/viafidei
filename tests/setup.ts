// Global test setup. Provides deterministic env vars so any module that
// reads SESSION_SECRET / ADMIN_* at import time gets safe values during
// `npm test`. Individual tests still override env via vi.stubEnv when
// needed.

import { beforeEach } from "vitest";

process.env.NODE_ENV = process.env.NODE_ENV || "test";

// The suite's one time zone (vitest.config.ts), set again inside this worker: Node applies
// a new TZ at once, so dates and Intl read it whatever the machine's zone is.
process.env.TZ = process.env.VITEST_TZ || "UTC";
process.env.SESSION_SECRET =
  process.env.SESSION_SECRET || "test-session-secret-must-be-at-least-32-characters-long";
process.env.ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin-password-for-tests-only";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://test:test@localhost:5432/test";

// The Python intelligence brain spawns a subprocess; default it OFF for the
// deterministic unit suite so tests don't depend on python3 being present and
// don't pay per-call spawn cost. Brain-specific tests opt back IN explicitly
// (see tests/admin-worker/intelligence/* and tests/integration/intelligence*).
process.env.INTELLIGENCE_BRAIN_ENABLED = process.env.INTELLIGENCE_BRAIN_ENABLED ?? "0";

// External network is skipped by default so the unit suite is hermetic + fast
// and never flakes on a real fetch. In particular the diagnostics
// outbound-reachability probe (runAdminWorkerDiagnostics → ratingOutboundNetwork)
// would otherwise do multi-second real requests on a cold cache and blow a
// test's 5s budget. Tests that exercise a network path opt back IN by deleting
// this var (with a mocked global.fetch) — see structured-sparql-fallback,
// archive-fallback, dispatcher-real-pipeline.
process.env.ADMIN_WORKER_SKIP_NETWORK = process.env.ADMIN_WORKER_SKIP_NETWORK ?? "1";

// What a server keeps in its memory for the next visitor (src/lib/cache: the lists, the app
// API's public answers) is not for the next test. Imported here at each test, so it is the one
// the test itself uses.
beforeEach(async () => {
  const { memoClear } = await import("@/lib/cache/memo");
  memoClear();
});
