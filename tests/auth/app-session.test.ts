/**
 * Renewing an app's login (docs/api-v1.md §7.1). An old refresh token is the app asking again
 * for as long as the pair that replaced it has never been used, however long that is and however
 * often the answer is lost; once the pair has been used it is a copy, and the login ends.
 *
 * The table is a small one in memory that answers the way Postgres does: a conditional write
 * counts the rows it found at that moment. tests/integration/app-login-renewal.test.ts asks the
 * same of the real one, with requests that truly run at once.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown> & { id: string };
const table = vi.hoisted(() => ({
  rows: [] as Row[],
  writes: [] as Array<Record<string, unknown>>,
  /** Runs once, between a look at the table and the next write to it. */
  between: null as null | (() => Promise<unknown>),
  /** Every account here: when an admin put it on hold. */
  heldAt: null as Date | null,
}));

vi.mock("@/lib/db/client", () => {
  const same = (a: unknown, b: unknown) =>
    a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
  const matches = (row: Row, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([key, want]) =>
      key === "OR"
        ? (want as Array<Record<string, unknown>>).some((one) => matches(row, one))
        : key === "user"
          ? same(table.heldAt, (want as { heldAt: Date | null }).heldAt)
          : same(row[key], want),
    );
  const meanwhile = async () => {
    const work = table.between;
    table.between = null;
    await work?.();
  };
  return {
    prisma: {
      appSession: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `s${table.rows.length + 1}`,
            previousRefreshHash: null,
            supersededRefreshHash: null,
            rotatedAt: null,
            regrantedAt: null,
            ...data,
          } as Row;
          table.rows.push(row);
          return { ...row };
        },
        findUnique: async ({ where }: { where: Record<string, unknown> }) => {
          const row = table.rows.find((r) => matches(r, where));
          return row
            ? { ...row, user: { id: row.userId, role: "USER", heldAt: table.heldAt } }
            : null;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) => {
          const row = table.rows.find((r) => matches(r, where));
          return row ? { ...row } : null;
        },
        updateMany: async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Record<string, unknown>;
        }) => {
          await meanwhile();
          const found = table.rows.filter((r) => matches(r, where));
          for (const row of found) Object.assign(row, data);
          if (found.length) table.writes.push(data);
          return { count: found.length };
        },
        deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
          const before = table.rows.length;
          table.rows = table.rows.filter((r) => !matches(r, where));
          return { count: before - table.rows.length };
        },
      },
    },
  };
});

import {
  authenticateAccessToken,
  createAppSession,
  refreshAppSession,
  REFRESH_TOKEN_TTL_MS,
  type AppTokens,
} from "@/lib/auth/app-session";

const T0 = Date.UTC(2026, 11, 12, 8, 0, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(T0 + ms);

/** A phone that logged in an hour before, so that it begins with a renewal. */
async function phone(): Promise<AppTokens> {
  return (await createAppSession("emma", { name: "iPhone", platform: "ios" }, at(-HOUR))).tokens;
}
async function renew(refreshToken: string, when: number): Promise<AppTokens> {
  const outcome = await refreshAppSession(refreshToken, at(when));
  if (!outcome.ok) throw new Error(`refused: ${outcome.reason}`);
  return outcome.tokens;
}
const refusal = async (refreshToken: string, when: number) => {
  const outcome = await refreshAppSession(refreshToken, at(when));
  return outcome.ok ? "granted" : outcome.reason;
};
const isIn = async (tokens: AppTokens, when: number) =>
  (await authenticateAccessToken(tokens.accessToken, at(when)))?.user.id === "emma";

beforeEach(() => {
  table.rows = [];
  table.writes = [];
  table.between = null;
  table.heldAt = null;
});

describe("a renewal whose answer was lost", () => {
  it.each([
    ["after ten seconds", 10_000],
    ["after two minutes", 2 * MINUTE],
    ["after two days", 2 * DAY],
    ["after fifty days", 50 * DAY],
  ])("is granted again %s", async (_when, later) => {
    const old = await phone();
    await renew(old.refreshToken, 0);
    const again = await renew(old.refreshToken, later);
    expect(await isIn(again, later + 1_000)).toBe(true);
    expect(table.rows).toHaveLength(1);
  });

  it("is granted again as often as the answer is lost, and only the last pair opens anything", async () => {
    const old = await phone();
    const lost = [
      await renew(old.refreshToken, 0),
      await renew(old.refreshToken, 20_000),
      await renew(old.refreshToken, 3 * MINUTE),
      await renew(old.refreshToken, 2 * DAY),
    ];
    const arrived = await renew(old.refreshToken, 3 * DAY);
    for (const pair of lost) expect(await isIn(pair, 3 * DAY + 1_000)).toBe(false);
    expect(await isIn(arrived, 3 * DAY + 2_000)).toBe(true);
    // And the login goes on from there as any other.
    const next = await renew(arrived.refreshToken, 3 * DAY + HOUR);
    expect(await isIn(next, 3 * DAY + HOUR + 1_000)).toBe(true);
  });

  it("ends with the pair's own sixty days, not before", async () => {
    const old = await phone();
    await renew(old.refreshToken, 0);
    expect(await refusal(old.refreshToken, REFRESH_TOKEN_TTL_MS)).toBe("expired");
    expect(table.rows).toHaveLength(0);
  });
});

describe("a pair that was used", () => {
  it("makes the token before it a copy at its first call: the login ends for both holders", async () => {
    const old = await phone();
    const pair = await renew(old.refreshToken, 0);
    // The first call comes at once, far inside the few minutes a device's last use is kept to.
    expect(await isIn(pair, 200)).toBe(true);
    expect(await refusal(old.refreshToken, 1_000)).toBe("reused");
    expect(table.rows).toHaveLength(0);
    expect(await isIn(pair, 2_000)).toBe(false);
  });

  it("is known as used even when the call comes in the same millisecond as the grant", async () => {
    const old = await phone();
    const pair = await renew(old.refreshToken, 0);
    expect(await isIn(pair, 0)).toBe(true);
    expect(await refusal(old.refreshToken, 0)).toBe("reused");
  });

  it("is written down once, not at every call", async () => {
    const old = await phone();
    const pair = await renew(old.refreshToken, 0);
    table.writes = [];
    for (const later of [100, 200, 300, MINUTE, 2 * MINUTE]) await isIn(pair, later);
    expect(table.writes).toEqual([{ lastSeenAt: at(100) }]);
  });

  it("is used by a renewal too: the token before it opens nothing any more", async () => {
    const old = await phone();
    const pair = await renew(old.refreshToken, 0);
    const next = await renew(pair.refreshToken, MINUTE);
    expect(await refusal(old.refreshToken, 2 * MINUTE)).toBe("invalid");
    expect(await isIn(next, 2 * MINUTE)).toBe(true);
    // The pair's own token is now the old one, and its login ends when it comes back.
    expect(await refusal(pair.refreshToken, 3 * MINUTE)).toBe("reused");
    expect(await isIn(next, 3 * MINUTE)).toBe(false);
  });

  it("makes every unused pair before it a copy as well", async () => {
    const old = await phone();
    const first = await renew(old.refreshToken, 0);
    const second = await renew(old.refreshToken, 1_000);
    expect(await isIn(second, 2_000)).toBe(true);
    expect(await refusal(first.refreshToken, 3_000)).toBe("reused");
    expect(await isIn(second, 4_000)).toBe(false);
  });

  it("keeps a replaced pair a copy for good, also after later renewals", async () => {
    const old = await phone();
    const first = await renew(old.refreshToken, 0);
    const second = await renew(old.refreshToken, 1_000);
    const third = await renew(second.refreshToken, HOUR);
    expect(await refusal(first.refreshToken, HOUR + 1_000)).toBe("reused");
    expect(await isIn(third, HOUR + 2_000)).toBe(false);
  });
});

describe("requests that meet", () => {
  it("gives two renewals with one token at once a pair each, and the last one opens", async () => {
    const old = await phone();
    const [a, b] = await Promise.all([
      refreshAppSession(old.refreshToken, at(0)),
      refreshAppSession(old.refreshToken, at(0)),
    ]);
    expect(a.ok && b.ok).toBe(true);
    const pairs = [a, b].map((outcome) => (outcome as { tokens: AppTokens }).tokens);
    const works = [await isIn(pairs[0]!, 1_000), await isIn(pairs[1]!, 1_000)];
    expect(works.filter(Boolean)).toHaveLength(1);
  });

  it("grants the pair the app did get, when the request sent before it arrived after it", async () => {
    const old = await phone();
    const got = await renew(old.refreshToken, 0);
    const toNobody = await renew(old.refreshToken, 5);
    // The app's first call is refused, so it renews with what it has.
    expect(await isIn(got, 100)).toBe(false);
    // That answer is lost in its turn, and the next one is not.
    await renew(got.refreshToken, 200);
    const next = await renew(got.refreshToken, 2 * DAY);
    expect(await isIn(next, 2 * DAY + 100)).toBe(true);
    expect(await refusal(toNobody.refreshToken, 2 * DAY + 200)).toBe("invalid");
    expect(await refusal(got.refreshToken, 2 * DAY + 300)).toBe("reused");
  });

  it("refuses a call whose pair was replaced while it was on its way, and writes no use down", async () => {
    const old = await phone();
    const pair = await renew(old.refreshToken, 0);
    table.between = () => refreshAppSession(old.refreshToken, at(100));
    expect(await isIn(pair, 100)).toBe(false);
    // The pair that took its place is still unused, so the app is granted one again.
    expect(await refusal(pair.refreshToken, 200)).toBe("granted");
  });

  it("does not end a login over a request that overtook the pair's first call", async () => {
    const old = await phone();
    const pair = await renew(old.refreshToken, 0);
    table.between = () => isIn(pair, 100);
    expect(await refusal(old.refreshToken, 100)).toBe("busy");
    expect(await isIn(pair, 200)).toBe(true);
    // Whoever asks again with that token has a copy.
    expect(await refusal(old.refreshToken, 300)).toBe("reused");
  });

  it("does not take a late call with the old pair for a use of the new one", async () => {
    const old = await phone();
    // An hour after the login, so the device's last use is written again: while the renewal runs.
    table.rows[0]!.accessExpiresAt = at(HOUR);
    table.between = () => refreshAppSession(old.refreshToken, at(-1));
    expect(await isIn(old, 0)).toBe(true);
    await vi.waitFor(() => expect(table.between).toBeNull());
    await Promise.resolve();
    expect(await refusal(old.refreshToken, MINUTE)).toBe("granted");
  });
});

describe("an account an admin has put on hold", () => {
  it("is let in by neither token, and the refresh answers as for a login that is over", async () => {
    const tokens = await phone();
    const pair = await renew(tokens.refreshToken, 0);
    expect(await isIn(pair, 10)).toBe(true);
    table.heldAt = at(20);
    expect(await isIn(pair, 30)).toBe(false);
    expect(await refusal(pair.refreshToken, 40)).toBe("invalid");
    // No new pair was written for it.
    expect(table.rows).toHaveLength(1);
  });
});
