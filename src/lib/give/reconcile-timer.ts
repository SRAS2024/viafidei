import { logger } from "../observability/logger";

/**
 * Reconciles gifts with Stripe every ten minutes from the web server itself
 * (@/lib/give/reconcile), so statuses, refunds and disputes stay right with no webhook
 * and no cron service. Loaded lazily, keeping node:crypto and Prisma out of the
 * instrumentation bundle (see src/instrumentation.ts). Does nothing until
 * STRIPE_SECRET_KEY is set.
 */

export const GIVE_RECONCILE_INTERVAL_MS = 10 * 60_000;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running || !process.env.STRIPE_SECRET_KEY) return;
  running = true;
  try {
    const { reconcileGiftsSafely } = await import("./reconcile");
    const report = await reconcileGiftsSafely();
    if (report && (report.refreshed || report.cancelled || report.refunds || report.disputes)) {
      logger.info("give.reconcile.done", { ...report });
    }
  } finally {
    running = false;
  }
}

export function startGiveReconcileTimer(intervalMs: number = GIVE_RECONCILE_INTERVAL_MS): void {
  if (timer || process.env.NODE_ENV === "test") return;
  timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
}
