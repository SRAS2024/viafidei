import type { PrismaMock } from "./prisma-mock";

/**
 * The rate-limit table as the database keeps it, behind the Prisma mock: one count per key.
 * rateLimit() adds one in a single statement whatever the count (a refused try is counted
 * too, as the real upsert does), and releaseRateLimit() takes one away, never below zero.
 * `endsIn` says how long each key's window still runs (ten minutes when not said).
 */
export function rateLimitTable(
  prisma: PrismaMock,
  initial: Record<string, number> = {},
  endsIn: Record<string, number> = {},
) {
  const counts = new Map<string, number>(Object.entries(initial));
  /** The keys rateLimit() added one to, in order. */
  const taken: string[] = [];
  prisma.$queryRaw.mockImplementation(async (sql: { values: unknown[] }) => {
    const key = String(sql.values[1]);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    taken.push(key);
    return [{ count, resetAt: new Date(Date.now() + (endsIn[key] ?? 10 * 60_000)) }];
  });
  prisma.rateLimitBucket.updateMany.mockImplementation(
    async ({ where }: { where: { bucketKey: string } }) => {
      const count = counts.get(where.bucketKey) ?? 0;
      if (count <= 0) return { count: 0 };
      counts.set(where.bucketKey, count - 1);
      return { count: 1 };
    },
  );
  return { taken, count: (key: string) => counts.get(key) ?? 0 };
}

/** The database cannot be reached: every rate-limit call falls back to the process's memory. */
export function rateLimitTableDown(prisma: PrismaMock) {
  const down = () => Promise.reject(new Error("Can't reach database server"));
  prisma.$queryRaw.mockImplementation(down);
  prisma.rateLimitBucket.updateMany.mockImplementation(down);
}
