/**
 * The web server's memory lines (src/lib/observability/memory-timer.ts): the heap limit
 * once at start, then every half hour the peaks of that half hour, sampled every minute,
 * on timers that never keep the process alive.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { getHeapStatistics } from "node:v8";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MEMORY_REPORT_INTERVAL_MS,
  MEMORY_SAMPLE_INTERVAL_MS,
  startMemoryTimer,
  stopMemoryTimer,
} from "@/lib/observability/memory-timer";

const MB = 1_048_576;

function usage(rss: number, heapTotal: number, heapUsed: number, external = 20, buffers = 5) {
  return {
    rss: rss * MB,
    heapTotal: heapTotal * MB,
    heapUsed: heapUsed * MB,
    external: external * MB,
    arrayBuffers: buffers * MB,
  };
}

let log: ReturnType<typeof vi.spyOn>;
const lines = (msg: string) =>
  log.mock.calls
    .map((call: unknown[]) => JSON.parse(String(call[0])) as Record<string, unknown>)
    .filter((entry: Record<string, unknown>) => entry.msg === msg);

beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  stopMemoryTimer();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the web server's memory lines", () => {
  it("say the heap limit once, at start, in the logger's JSON shape", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.useFakeTimers();
    startMemoryTimer();
    startMemoryTimer();
    const [line, ...more] = lines("runtime.heap_limit");
    expect(more).toEqual([]);
    expect(line).toMatchObject({
      level: "info",
      kind: "runtime",
      heapLimitMb: Math.round(getHeapStatistics().heap_size_limit / MB),
    });
    expect(new Date(String(line!.time)).toString()).not.toBe("Invalid Date");
  });

  it("give each half hour's peaks, a minute's burst included, and the buffers as they are", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.useFakeTimers();
    let now = usage(400, 300, 200);
    vi.spyOn(process, "memoryUsage").mockImplementation(() => now as NodeJS.MemoryUsage);
    startMemoryTimer();

    // A burst for one minute, between two samples of the minute before and after.
    await vi.advanceTimersByTimeAsync(10 * MEMORY_SAMPLE_INTERVAL_MS);
    now = usage(900, 700, 650, 40, 12);
    await vi.advanceTimersByTimeAsync(MEMORY_SAMPLE_INTERVAL_MS);
    now = usage(500, 400, 250, 30, 8);
    await vi.advanceTimersByTimeAsync(MEMORY_REPORT_INTERVAL_MS - 11 * MEMORY_SAMPLE_INTERVAL_MS);

    const [first, ...more] = lines("runtime.memory");
    expect(more).toEqual([]);
    expect(first).toMatchObject({
      level: "info",
      kind: "runtime",
      rssMaxMb: 900,
      heapTotalMaxMb: 700,
      heapUsedMaxMb: 650,
      externalMb: 30,
      arrayBuffersMb: 8,
    });
    expect(first!.samples).toBeGreaterThanOrEqual(30);

    // The next half hour starts again: the burst belongs to the one before.
    await vi.advanceTimersByTimeAsync(MEMORY_REPORT_INTERVAL_MS);
    const second = lines("runtime.memory")[1];
    expect(second).toMatchObject({ rssMaxMb: 500, heapTotalMaxMb: 400, heapUsedMaxMb: 250 });
  });

  it("never keep the process alive", () => {
    vi.stubEnv("NODE_ENV", "production");
    const spy = vi.spyOn(globalThis, "setInterval");
    startMemoryTimer();
    const timers = spy.mock.results.map((r) => r.value as NodeJS.Timeout);
    expect(spy.mock.calls.map((call) => call[1])).toEqual([
      MEMORY_SAMPLE_INTERVAL_MS,
      MEMORY_REPORT_INTERVAL_MS,
    ]);
    expect(timers.map((t) => t.hasRef())).toEqual([false, false]);
  });

  it("stay quiet in tests", () => {
    startMemoryTimer();
    expect(log).not.toHaveBeenCalled();
  });

  it("start with the server's other timers", () => {
    const startup = readFileSync(path.resolve(__dirname, "../../src/instrumentation.ts"), "utf8");
    expect(startup).toContain('await import("./lib/observability/memory-timer")');
    expect(startup).toMatch(/^\s*startMemoryTimer\(\);$/m);
    // Only in the Node.js runtime: node:v8 must never reach the edge bundle.
    const nodeBlock = startup.indexOf('if (process.env.NEXT_RUNTIME === "nodejs") {');
    expect(nodeBlock).toBeGreaterThanOrEqual(0);
    expect(startup.indexOf("memory-timer")).toBeGreaterThan(nodeBlock);
  });

  it("are asked for only by the long-running server, whose heap start.sh caps", () => {
    const start = readFileSync(path.resolve(__dirname, "../../scripts/start.sh"), "utf8");
    expect(start).toMatch(/^exec node --max-old-space-size=1536 server\.js$/m);
    // Not through NODE_OPTIONS, which would also cap the probe, migrations and validation.
    const commands = start.replace(/^\s*#.*$/gm, "");
    expect(commands).not.toMatch(/NODE_OPTIONS|max-old-space-size=\d+ (?!server\.js)/);
  });
});
