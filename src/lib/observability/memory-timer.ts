import { getHeapStatistics } from "node:v8";

import { logger } from "./logger";

/**
 * What the web server's memory does, in the log: one line at start with the heap limit
 * Node was given (scripts/start.sh passes --max-old-space-size; this proves it took
 * effect), then one line every half hour with the peaks of that half hour, sampled every
 * minute, so a crawler burst between two lines still shows. Railway's metrics give only
 * the container's total; these lines split it into the JavaScript heap, the buffers outside
 * it and the rest (rss - heapTotal - external is the native allocator's share: Prisma's
 * engine, sharp, malloc arenas). Loaded lazily from src/instrumentation.ts, like the other
 * timers, to keep node:v8 out of the edge bundle.
 */
export const MEMORY_SAMPLE_INTERVAL_MS = 60_000;
export const MEMORY_REPORT_INTERVAL_MS = 30 * 60_000;

const mb = (bytes: number): number => Math.round(bytes / 1_048_576);

/** The highest readings since the last report. */
const peak = { rss: 0, heapTotal: 0, heapUsed: 0, samples: 0 };
let sampler: ReturnType<typeof setInterval> | null = null;
let reporter: ReturnType<typeof setInterval> | null = null;

function sample(): NodeJS.MemoryUsage {
  const usage = process.memoryUsage();
  peak.rss = Math.max(peak.rss, usage.rss);
  peak.heapTotal = Math.max(peak.heapTotal, usage.heapTotal);
  peak.heapUsed = Math.max(peak.heapUsed, usage.heapUsed);
  peak.samples += 1;
  return usage;
}

function report(): void {
  // The moment of the report counts too, and gives the buffers' current size.
  const now = sample();
  logger.info("runtime.memory", {
    kind: "runtime",
    samples: peak.samples,
    rssMaxMb: mb(peak.rss),
    heapTotalMaxMb: mb(peak.heapTotal),
    heapUsedMaxMb: mb(peak.heapUsed),
    externalMb: mb(now.external),
    arrayBuffersMb: mb(now.arrayBuffers),
  });
  peak.rss = 0;
  peak.heapTotal = 0;
  peak.heapUsed = 0;
  peak.samples = 0;
}

export function startMemoryTimer(): void {
  if (sampler || process.env.NODE_ENV === "test") return;
  logger.info("runtime.heap_limit", {
    kind: "runtime",
    heapLimitMb: mb(getHeapStatistics().heap_size_limit),
  });
  sample();
  sampler = setInterval(sample, MEMORY_SAMPLE_INTERVAL_MS);
  reporter = setInterval(report, MEMORY_REPORT_INTERVAL_MS);
  // Never the reason the process stays alive.
  sampler.unref?.();
  reporter.unref?.();
}

/** Stops both timers and forgets the peaks (tests). */
export function stopMemoryTimer(): void {
  if (sampler) clearInterval(sampler);
  if (reporter) clearInterval(reporter);
  sampler = null;
  reporter = null;
  peak.rss = 0;
  peak.heapTotal = 0;
  peak.heapUsed = 0;
  peak.samples = 0;
}
