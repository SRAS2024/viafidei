import { logger } from "../observability/logger";

/**
 * Sends waiting support requests every minute from the web server itself, so a request
 * stored while Averentium's desk was unreachable goes as soon as it is back, with no
 * cron service to set up. The cleanup cron (/api/internal/cleanup) drains the same
 * outbox too; rows are claimed with a lease, so the two never send one twice.
 *
 * The outbox module is loaded only when the timer fires, keeping node:crypto and the
 * Prisma client out of the instrumentation bundle (see src/instrumentation.ts).
 */

export const SUPPORT_OUTBOX_INTERVAL_MS = 60_000;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { drainSupportOutbox } = await import("./outbox");
    const report = await drainSupportOutbox();
    if (report.sent || report.dropped) logger.info("support.outbox.drained", { ...report });
  } catch (error) {
    logger.warn("support.outbox.drain_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    running = false;
  }
}

export function startSupportOutboxTimer(intervalMs: number = SUPPORT_OUTBOX_INTERVAL_MS): void {
  if (timer || process.env.NODE_ENV === "test") return;
  timer = setInterval(() => void tick(), intervalMs);
  // Never the reason the process stays alive.
  timer.unref?.();
}
