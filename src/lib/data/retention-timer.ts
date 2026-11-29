import { logger } from "../observability/logger";

/**
 * Runs the retention sweep (./retention) from the web server itself: a few minutes
 * after start, then every 24 hours, so the periods the Privacy Policy promises hold
 * with no cron service to set up. Loaded lazily, like the support outbox timer, to keep
 * Prisma out of the instrumentation bundle (see src/instrumentation.ts).
 */
export const RETENTION_SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const RETENTION_SWEEP_FIRST_DELAY_MS = 5 * 60 * 1000;

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { runRetentionSweep } = await import("./retention");
    const report = await runRetentionSweep();
    logger.info("retention.sweep.done", { ...report });
  } catch (error) {
    logger.warn("retention.sweep.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    running = false;
  }
}

export function startRetentionSweepTimer(
  intervalMs: number = RETENTION_SWEEP_INTERVAL_MS,
  firstDelayMs: number = RETENTION_SWEEP_FIRST_DELAY_MS,
): void {
  if (timer || process.env.NODE_ENV === "test") return;
  timer = setTimeout(function run() {
    void tick();
    timer = setTimeout(run, intervalMs);
    timer.unref?.();
  }, firstDelayMs);
  timer.unref?.();
}
