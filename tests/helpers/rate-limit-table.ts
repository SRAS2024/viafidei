import type { PrismaMock } from "./prisma-mock";

/**
 * The rate-limit table as the database keeps it, behind the Prisma mock: one count and one
 * end of its window per key. rateLimit() adds one in a single statement whatever the count (a
 * refused try is counted too, as the real upsert does), releaseRateLimit() takes one away,
 * never below zero, and rateLimitFull() only reads. `endsIn` says how long each key's window
 * runs from the moment its row is made (ten minutes when not said).
 */
export function rateLimitTable(
  prisma: PrismaMock,
  initial: Record<string, number> = {},
  endsIn: Record<string, number> = {},
) {
  const row = (key: string, count: number) => ({
    count,
    resetAt: new Date(Date.now() + (endsIn[key] ?? 10 * 60_000)),
  });
  const rows = new Map(Object.entries(initial).map(([key, count]) => [key, row(key, count)]));
  /** The keys rateLimit() added one to, in order. */
  const taken: string[] = [];
  prisma.$queryRaw.mockImplementation(async (sql: { values: unknown[] }) => {
    const key = String(sql.values[1]);
    const now = rows.get(key) ?? row(key, 0);
    now.count += 1;
    rows.set(key, now);
    taken.push(key);
    return [{ ...now }];
  });
  prisma.rateLimitBucket.updateMany.mockImplementation(
    async ({ where }: { where: { bucketKey: string } }) => {
      const now = rows.get(where.bucketKey);
      if (!now || now.count <= 0) return { count: 0 };
      now.count -= 1;
      return { count: 1 };
    },
  );
  prisma.rateLimitBucket.findUnique.mockImplementation(
    async ({ where }: { where: { bucketKey: string } }) => {
      const now = rows.get(where.bucketKey);
      return now ? { ...now } : null;
    },
  );
  return { taken, count: (key: string) => rows.get(key)?.count ?? 0 };
}

/** The database cannot be reached: every rate-limit call falls back to the process's memory. */
export function rateLimitTableDown(prisma: PrismaMock) {
  const down = () => Promise.reject(new Error("Can't reach database server"));
  prisma.$queryRaw.mockImplementation(down);
  prisma.rateLimitBucket.updateMany.mockImplementation(down);
  prisma.rateLimitBucket.findUnique.mockImplementation(down);
}
