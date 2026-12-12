/**
 * Asks once an hour whether the administrator still has to be told of a day with many new
 * accounts (./new-accounts.ts warnIfNotYetTold), from the web server itself, like the other
 * timers: an email that failed at the time is sent as soon as email works again, also after a
 * restart. Loaded lazily, to keep Prisma and node:crypto out of the instrumentation bundle
 * (see src/instrumentation.ts).
 */
export const NEW_ACCOUNTS_CHECK_INTERVAL_MS = 60 * 60_000;

let timer: ReturnType<typeof setInterval> | null = null;

async function tick(): Promise<void> {
  const { warnIfNotYetTold } = await import("./new-accounts");
  await warnIfNotYetTold();
}

export function startNewAccountsTimer(intervalMs: number = NEW_ACCOUNTS_CHECK_INTERVAL_MS): void {
  if (timer || process.env.NODE_ENV === "test") return;
  timer = setInterval(() => void tick().catch(() => undefined), intervalMs);
  // Never the reason the process stays alive.
  timer.unref?.();
}
