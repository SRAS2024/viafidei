import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The outbox, against an in-memory table: a request is stored before it is sent, is
 * gone the moment the desk takes it, waits (encrypted) when the desk cannot be reached,
 * and is sent again later under the same id and with the same bytes.
 */

type Row = {
  id: string;
  kind: string;
  payload: string;
  userId: string | null;
  attempts: number;
  nextAttemptAt: Date;
  lockedUntil: Date | null;
  lastOutcome: string | null;
  createdAt: Date;
};
const table = new Map<string, Row>();
const recordError = vi.fn();

vi.mock("@/lib/data/error-log", () => ({ recordError: (...a: unknown[]) => recordError(...a) }));
vi.mock("@/lib/db/client", () => ({
  prisma: {
    supportOutbox: {
      create: vi.fn(async ({ data }: { data: Partial<Row> & { id: string } }) => {
        const row: Row = {
          userId: null,
          attempts: 0,
          nextAttemptAt: new Date(),
          lockedUntil: null,
          lastOutcome: null,
          createdAt: new Date(),
          kind: "ticket",
          payload: "",
          ...data,
        };
        table.set(row.id, row);
        return row;
      }),
      deleteMany: vi.fn(async ({ where }: { where: Partial<Row> }) => {
        let count = 0;
        for (const [id, row] of table) {
          if (Object.entries(where).every(([k, v]) => row[k as keyof Row] === v)) {
            table.delete(id);
            count += 1;
          }
        }
        return { count };
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const row = table.get(where.id);
        if (row) Object.assign(row, data);
        return { count: row ? 1 : 0 };
      }),
      count: vi.fn(async () => table.size),
    },
    // claimDue: every due, unlocked row (the SQL's WHERE), oldest first.
    $queryRaw: vi.fn(async () => {
      const now = Date.now();
      return [...table.values()]
        .filter(
          (r) =>
            r.nextAttemptAt.getTime() <= now && (!r.lockedUntil || r.lockedUntil.getTime() < now),
        )
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    }),
  },
}));

import { signDelivery } from "@/lib/support/desk";
import {
  backoffMs,
  drainSupportOutbox,
  eraseSupportConversations,
  MAX_AGE_MS,
  submitSupportRequest,
} from "@/lib/support/outbox";

const KEY = Buffer.alloc(32, 3);
const config = {
  ticketUrl: "https://desk.test/t",
  eraseUrl: "https://desk.test/t/erase",
  key: KEY,
};
const request = {
  name: "Emma Dawson",
  email: "emma@example.com",
  subject: "A question",
  message: "Where is the Rosary?",
  locale: "en",
  userId: "user-1",
  visitorIp: "203.0.113.9",
  channel: "site" as const,
};

type Call = { url: string; headers: Record<string, string>; body: string };
function desk(...statuses: Array<number | "down">) {
  const calls: Call[] = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });
    const status = statuses.shift() ?? 201;
    if (status === "down") throw new TypeError("fetch failed");
    return new Response(
      JSON.stringify(status < 300 ? { ok: true, number: 42 } : { ok: false, field: "email" }),
      {
        status,
      },
    );
  });
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch };
}

beforeEach(() => {
  table.clear();
  recordError.mockReset();
});

describe("submitSupportRequest", () => {
  it("files the request, gives its number, and keeps nothing", async () => {
    const { calls, fetchImpl } = desk(201);
    expect(await submitSupportRequest(request, { config, fetchImpl })).toEqual({
      outcome: "filed",
      number: "42",
    });
    expect(table.size).toBe(0);
    const body = JSON.parse(calls[0]!.body);
    expect(Object.keys(body).sort()).toEqual(
      [
        "channel",
        "email",
        "externalAccountId",
        "locale",
        "message",
        "name",
        "nonce",
        "sentAt",
        "subject",
        "visitorIp",
      ].sort(),
    );
    expect(body.nonce).toBe(calls[0]!.headers["webhook-id"]);
    expect(body.externalAccountId).toBe("user-1");
    expect(body.visitorIp).toBe("203.0.113.9");
  });

  it("keeps the request, encrypted, when the desk is down, and says it was received", async () => {
    const { fetchImpl } = desk("down");
    expect(await submitSupportRequest(request, { config, fetchImpl })).toEqual({
      outcome: "queued",
    });
    const [row] = [...table.values()];
    expect(row!.payload).not.toContain("Emma");
    expect(row!.attempts).toBe(1);
    expect(row!.lockedUntil).toBeNull();
    expect(row!.lastOutcome).toBe("network");
  });

  it("keeps it too while the desk is not set up on this server", async () => {
    expect(await submitSupportRequest(request, { config: null })).toEqual({ outcome: "queued" });
    expect(table.size).toBe(1);
  });

  it("drops what the desk refuses while the person is still there to be told", async () => {
    expect(await submitSupportRequest(request, { config, fetchImpl: desk(429).fetchImpl })).toEqual(
      { outcome: "rate" },
    );
    expect(await submitSupportRequest(request, { config, fetchImpl: desk(400).fetchImpl })).toEqual(
      {
        outcome: "invalid",
        field: "email",
      },
    );
    expect(table.size).toBe(0);
  });
});

describe("drainSupportOutbox", () => {
  it("sends a waiting request again under the same id, with the same bytes, then forgets it", async () => {
    const first = desk("down");
    await submitSupportRequest(request, { config, fetchImpl: first.fetchImpl });
    const row = [...table.values()][0]!;
    row.nextAttemptAt = new Date(Date.now() - 1);

    const second = desk(201);
    expect(await drainSupportOutbox({ config, fetchImpl: second.fetchImpl })).toEqual({
      sent: 1,
      waiting: 0,
      dropped: 0,
    });
    expect(table.size).toBe(0);
    const [a, b] = [first.calls[0]!, second.calls[0]!];
    expect(b.headers["webhook-id"]).toBe(a.headers["webhook-id"]);
    expect(b.body).toBe(a.body);
    expect(b.headers["webhook-signature"]).toBe(
      signDelivery(KEY, b.headers["webhook-id"]!, Number(b.headers["webhook-timestamp"]), b.body),
    );
  });

  it("backs off while the desk stays down, and gives up (and says so) after thirty days", async () => {
    await submitSupportRequest(request, { config: null });
    const row = [...table.values()][0]!;
    row.nextAttemptAt = new Date(Date.now() - 1);
    expect(await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl })).toMatchObject({
      waiting: 1,
    });
    expect(row.attempts).toBe(1);
    expect(row.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 30_000);

    row.nextAttemptAt = new Date(Date.now() - 1);
    row.createdAt = new Date(Date.now() - MAX_AGE_MS - 1);
    expect(await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl })).toMatchObject({
      dropped: 1,
    });
    expect(table.size).toBe(0);
    expect(recordError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "support_request_not_delivered" }),
    );
    expect(JSON.stringify(recordError.mock.calls)).not.toContain("Emma");
  });

  it("does nothing until the desk is set up", async () => {
    await submitSupportRequest(request, { config: null });
    expect(await drainSupportOutbox({ config: null })).toMatchObject({ skipped: "not_configured" });
    expect(table.size).toBe(1);
  });

  it("waits one minute, then two, four … at most an hour", () => {
    expect([1, 2, 3, 10].map(backoffMs)).toEqual([60_000, 120_000, 240_000, 3_600_000]);
  });
});

describe("eraseSupportConversations", () => {
  it("withdraws the member's waiting requests and asks the desk to erase the rest", async () => {
    await submitSupportRequest(request, { config: null });
    await submitSupportRequest({ ...request, userId: "someone-else" }, { config: null });
    const { calls, fetchImpl } = desk(200);
    expect(await eraseSupportConversations("user-1", { config, fetchImpl })).toMatchObject({
      outcome: "erased",
    });
    expect(calls[0]!.url).toBe("https://desk.test/t/erase");
    expect(JSON.parse(calls[0]!.body)).toMatchObject({ externalAccountId: "user-1" });
    expect([...table.values()].map((r) => r.userId)).toEqual(["someone-else"]);
  });

  it("queues the erase when the desk cannot be reached", async () => {
    expect(
      await eraseSupportConversations("user-1", { config, fetchImpl: desk("down").fetchImpl }),
    ).toEqual({
      outcome: "queued",
    });
    expect([...table.values()][0]).toMatchObject({ kind: "erase", userId: "user-1" });
  });
});
