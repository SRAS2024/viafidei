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
const sendCriticalFailureAlert = vi.fn();
const rateLimit = vi.fn();

vi.mock("@/lib/data/error-log", () => ({ recordError: (...a: unknown[]) => recordError(...a) }));
vi.mock("@/lib/email/admin-send", () => ({
  sendCriticalFailureAlert: (...a: unknown[]) => sendCriticalFailureAlert(...a),
}));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});

/** Rows matching a Prisma `where` with the filters the outbox uses. */
function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    const value = row[k as keyof Row];
    if (v && typeof v === "object" && !(v instanceof Date)) {
      const filter = v as { not?: unknown; startsWith?: string };
      if ("not" in filter) return value !== filter.not;
      if ("startsWith" in filter) {
        return typeof value === "string" && value.startsWith(filter.startsWith!);
      }
    }
    return value === v;
  });
}
vi.mock("@/lib/db/client", () => {
  const prisma = {
    supportOutbox: {
      create: vi.fn(async ({ data }: { data: Partial<Row> & { id: string } }) => {
        if (table.has(data.id)) {
          const { Prisma: real } = await import("@prisma/client");
          throw new real.PrismaClientKnownRequestError("Unique constraint failed", {
            code: "P2002",
            clientVersion: "test",
          });
        }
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
      count: vi.fn(
        async (args?: { where?: Record<string, unknown> }) =>
          [...table.values()].filter((row) => matches(row, args?.where ?? {})).length,
      ),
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
    // An interactive transaction over the same table (the account deletion's own).
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
  };
  return { prisma };
});

import { signDelivery } from "@/lib/support/desk";
import {
  backoffMs,
  drainSupportOutbox,
  ERASE_FOLLOW_UP_MS,
  ERASE_OVERDUE_MS,
  eraseSupportConversations,
  MAX_AGE_MS,
  queueSupportErase,
  sendQueuedSupportErase,
  submitSupportRequest,
  supportRequestId,
} from "@/lib/support/outbox";
import { prisma } from "@/lib/db/client";
import type { Prisma } from "@prisma/client";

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
  sendCriticalFailureAlert.mockReset();
  sendCriticalFailureAlert.mockResolvedValue({ ok: true, delivery: "sent" });
  rateLimit.mockReset();
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
});

describe("submitSupportRequest", () => {
  it("files the request, gives its number, and keeps nothing", async () => {
    const { calls, fetchImpl } = desk(201);
    expect(await submitSupportRequest(request, { config, fetchImpl })).toEqual({
      outcome: "filed",
      number: "42",
    });
    expect(table.size).toBe(0);
    // Help's strict body: exactly these keys (the full JSON is pinned in contract.test.ts).
    expect(JSON.parse(calls[0]!.body)).toEqual({
      v: 1,
      channel: "site",
      name: "Emma Dawson",
      email: "emma@example.com",
      subject: "A question",
      message: "Where is the Rosary?",
      locale: "en",
      member: { id: "user-1" },
      client: { ip: "203.0.113.9", userAgent: null },
    });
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

describe("a request an app hands in again because the first answer was lost", () => {
  const again = {
    ...request,
    channel: "ios" as const,
    id: supportRequestId({
      ...request,
      channel: "ios",
      clientId: "c0f1e2d3c4b5a69788796a5b4c3d2e1f0",
    }),
  };

  it("goes to the desk under the id it had, so the desk can answer with the number it gave", async () => {
    const { calls, fetchImpl } = desk(201, 200);
    for (let n = 0; n < 2; n += 1) {
      expect(await submitSupportRequest(again, { config, fetchImpl })).toEqual({
        outcome: "filed",
        number: "42",
      });
    }
    expect(calls.map((c) => c.headers["webhook-id"])).toEqual([again.id, again.id]);
    expect(table.size).toBe(0);
  });

  it("is kept once while the first one still waits here, and said to be received", async () => {
    await submitSupportRequest(again, { config, fetchImpl: desk("down").fetchImpl });
    const before = structuredClone([...table.values()]);
    const second = desk(201);
    expect(await submitSupportRequest(again, { config, fetchImpl: second.fetchImpl })).toEqual({
      outcome: "queued",
    });
    expect(second.calls).toEqual([]);
    expect([...table.values()]).toEqual(before);

    table.get(again.id)!.nextAttemptAt = new Date(Date.now() - 1);
    const later = desk(201);
    expect(await drainSupportOutbox({ config, fetchImpl: later.fetchImpl })).toMatchObject({
      sent: 1,
    });
    expect(later.calls.map((c) => c.headers["webhook-id"])).toEqual([again.id]);
  });

  it("says nothing was kept when the store fails for another reason", async () => {
    vi.mocked(prisma.supportOutbox.create).mockRejectedValueOnce(new Error("no connection"));
    expect(await submitSupportRequest(again, { config, fetchImpl: desk(201).fetchImpl })).toEqual({
      outcome: "server",
    });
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
    // The administrator is emailed too (the error log alone is read once a month), and
    // nothing the person wrote is in the email.
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
    const alert = sendCriticalFailureAlert.mock.calls[0]![0] as {
      kind: string;
      message: string;
      context: Record<string, string>;
    };
    expect(alert.kind).toBe("A support request was lost");
    expect(alert.message).toContain("could not reach the support desk for 30 days");
    expect(alert.message).toContain("told it was received");
    expect(alert.context["Member account id"]).toBe("user-1");
    expect(alert.context.Reason).toBe("too_old");
    for (const secret of ["Emma", "emma@example.com", "Rosary", "203.0.113.9"]) {
      expect(JSON.stringify(sendCriticalFailureAlert.mock.calls)).not.toContain(secret);
    }
    expect(rateLimit).toHaveBeenCalledWith(
      "support-alerts:lost",
      expect.objectContaining({ max: 10 }),
    );
  });

  it("emails at most the day's allowance about lost requests; the rest are in the error log", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    await submitSupportRequest(request, { config: null });
    const row = [...table.values()][0]!;
    row.nextAttemptAt = new Date(Date.now() - 1);
    expect(await drainSupportOutbox({ config, fetchImpl: desk(400).fetchImpl })).toMatchObject({
      dropped: 1,
    });
    expect(recordError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "support_request_not_delivered" }),
    );
    expect(sendCriticalFailureAlert).not.toHaveBeenCalled();
  });

  it("never lets a failed email stop the drain", async () => {
    sendCriticalFailureAlert.mockRejectedValue(new Error("Resend is down"));
    await submitSupportRequest(request, { config: null });
    await submitSupportRequest({ ...request, userId: "user-2" }, { config: null });
    for (const row of table.values()) {
      row.nextAttemptAt = new Date(Date.now() - 1);
      row.createdAt = new Date(Date.now() - MAX_AGE_MS - 1);
    }
    expect(await drainSupportOutbox({ config, fetchImpl: desk(503, 503).fetchImpl })).toMatchObject(
      { dropped: 2 },
    );
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(2);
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
    expect(JSON.parse(calls[0]!.body)).toEqual({ v: 1, member: { id: "user-1" } });
    // Someone else's request stays, and so does the member's second erase (see below).
    expect([...table.values()].map((r) => [r.kind, r.userId])).toEqual([
      ["ticket", "someone-else"],
      ["erase", "user-1"],
    ]);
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

// Before 2026-12-05 the erase was written after the account deletion had committed, so a
// restart in between (a deploy) or a failed insert lost it while the member was told their
// conversations were gone; the drain also gave an erase up after 30 days or when the desk
// refused it, recording only an error-log row. An erase holds only an account id.
describe("the erase that goes with an account deletion", () => {
  const tx = () => prisma as unknown as Prisma.TransactionClient;

  it("is queued twice inside the deletion's transaction: now, and again ten minutes on", async () => {
    await submitSupportRequest(request, { config: null });
    const now = new Date();
    const id = await queueSupportErase(tx(), "user-1", now);
    const rows = [...table.values()];
    // The member's waiting request is withdrawn with the deletion.
    expect(rows.every((r) => r.kind === "erase" && r.userId === "user-1")).toBe(true);
    expect(rows).toHaveLength(2);
    const [first, second] = rows;
    expect(first!.id).toBe(id);
    // The first is held for the send right after the commit, so the drain leaves it alone.
    expect(first!.lockedUntil!.getTime()).toBeGreaterThan(now.getTime());
    // The second catches a request that was already on its way to the desk.
    expect(second!.nextAttemptAt.getTime()).toBe(now.getTime() + ERASE_FOLLOW_UP_MS);
    expect(second!.lockedUntil ?? null).toBeNull();
    expect(second!.payload).not.toContain("user-1");
  });

  it("is sent after the commit under the queued id, and forgotten once the desk takes it", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    const { calls, fetchImpl } = desk(200);
    expect(await sendQueuedSupportErase(id, "user-1", { config, fetchImpl })).toMatchObject({
      outcome: "erased",
    });
    expect(calls[0]!.headers["webhook-id"]).toBe(id);
    expect(table.has(id)).toBe(false);
    expect(table.size).toBe(1);
  });

  it("is never given up for its age, and the administrator is told once, a day late", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    table.delete([...table.keys()].find((k) => k !== id)!);
    const row = table.get(id)!;
    row.lockedUntil = null;
    row.nextAttemptAt = new Date(Date.now() - 1);
    row.createdAt = new Date(Date.now() - MAX_AGE_MS - 1);
    expect(await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl })).toMatchObject({
      waiting: 1,
      dropped: 0,
    });
    expect(table.has(id)).toBe(true);
    expect(recordError).toHaveBeenCalledTimes(1);
    expect(recordError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "support_erase_overdue", severity: "critical" }),
    );
    // Emailed by the drain itself: the notification scheduler that once emailed critical
    // errors was removed in May 2026, so before 2026-12-05 nobody was told.
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
    const alert = sendCriticalFailureAlert.mock.calls[0]![0] as {
      kind: string;
      message: string;
      context: Record<string, string>;
    };
    expect(alert.kind).toBe("A deleted account's support conversations are not yet erased");
    expect(alert.message).toContain("a day after the deletion");
    expect(alert.message).toContain("never gives it up");
    expect(alert.context["Deleted account id"]).toBe("user-1");
    expect(alert.context["The desk's last answer"]).toBe("status_503");
    // An erase is always mailed: it takes nothing from the lost-request allowance.
    expect(rateLimit).not.toHaveBeenCalled();
    row.nextAttemptAt = new Date(Date.now() - 1);
    await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl });
    expect(table.has(id)).toBe(true);
    expect(recordError).toHaveBeenCalledTimes(1);
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
  });

  it("tells the administrator once per member, though the deletion queued two", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    for (const row of table.values()) {
      row.lockedUntil = null;
      row.nextAttemptAt = new Date(Date.now() - 1);
      row.createdAt = new Date(Date.now() - ERASE_OVERDUE_MS - 1);
    }
    expect(await drainSupportOutbox({ config, fetchImpl: desk(503, 503).fetchImpl })).toMatchObject(
      { waiting: 2 },
    );
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
    expect(recordError).toHaveBeenCalledTimes(1);
    // Both rows are marked, so neither tells again.
    expect([...table.values()].every((r) => r.lastOutcome?.startsWith("reported:"))).toBe(true);
    for (const row of table.values()) row.nextAttemptAt = new Date(Date.now() - 1);
    await drainSupportOutbox({ config, fetchImpl: desk(503, 503).fetchImpl });
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
    expect(table.has(id)).toBe(true);
  });

  it("tells each member's stuck erase apart", async () => {
    await queueSupportErase(tx(), "user-1");
    await queueSupportErase(tx(), "user-2");
    for (const row of table.values()) {
      row.lockedUntil = null;
      row.nextAttemptAt = new Date(Date.now() - 1);
      row.createdAt = new Date(Date.now() - ERASE_OVERDUE_MS - 1);
    }
    await drainSupportOutbox({ config, fetchImpl: desk(503, 503, 503, 503).fetchImpl });
    const told = sendCriticalFailureAlert.mock.calls.map(
      (call) => (call[0] as { context: Record<string, string> }).context["Deleted account id"],
    );
    expect(told.sort()).toEqual(["user-1", "user-2"]);
  });

  it("tries the email again with the next attempt when it could not be sent", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    table.delete([...table.keys()].find((k) => k !== id)!);
    const row = table.get(id)!;
    row.lockedUntil = null;
    row.nextAttemptAt = new Date(Date.now() - 1);
    row.createdAt = new Date(Date.now() - ERASE_OVERDUE_MS - 1);
    sendCriticalFailureAlert.mockResolvedValueOnce({ ok: false, reason: "delivery_failed" });
    await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl });
    expect(row.lastOutcome).toBe("status_503");
    row.nextAttemptAt = new Date(Date.now() - 1);
    await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl });
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(2);
    expect(row.lastOutcome).toBe("reported:status_503");
    row.nextAttemptAt = new Date(Date.now() - 1);
    await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl });
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(2);
  });

  it("is not emailed before it is a day late", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    table.delete([...table.keys()].find((k) => k !== id)!);
    const row = table.get(id)!;
    row.lockedUntil = null;
    row.nextAttemptAt = new Date(Date.now() - 1);
    await drainSupportOutbox({ config, fetchImpl: desk(503).fetchImpl });
    expect(sendCriticalFailureAlert).not.toHaveBeenCalled();
    expect(recordError).not.toHaveBeenCalled();
  });

  it("is kept, and reported once, when the desk refuses it", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    table.delete([...table.keys()].find((k) => k !== id)!);
    const row = table.get(id)!;
    row.lockedUntil = null;
    row.nextAttemptAt = new Date(Date.now() - 1);
    expect(await drainSupportOutbox({ config, fetchImpl: desk(400).fetchImpl })).toMatchObject({
      waiting: 1,
      dropped: 0,
    });
    expect(table.has(id)).toBe(true);
    expect(recordError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "support_erase_overdue", severity: "critical" }),
    );
    expect(row.createdAt.getTime()).toBeGreaterThan(Date.now() - ERASE_OVERDUE_MS);
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
    const alert = sendCriticalFailureAlert.mock.calls[0]![0] as { kind: string; message: string };
    expect(alert.kind).toBe("The support desk refuses to erase a deleted account's conversations");
    expect(alert.message).toContain("Check the support desk's settings");
    row.nextAttemptAt = new Date(Date.now() - 1);
    await drainSupportOutbox({ config, fetchImpl: desk(400).fetchImpl });
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(1);
  });

  it("is rebuilt from the account id when its stored copy cannot be read", async () => {
    const id = await queueSupportErase(tx(), "user-1");
    const row = table.get(id)!;
    row.lockedUntil = null;
    row.nextAttemptAt = new Date(Date.now() - 1);
    row.payload = "not-a-readable-payload";
    const { calls, fetchImpl } = desk(200);
    expect(await drainSupportOutbox({ config, fetchImpl })).toMatchObject({ sent: 1, dropped: 0 });
    expect(JSON.parse(calls[0]!.body)).toEqual({ v: 1, member: { id: "user-1" } });
    expect(table.has(id)).toBe(false);
  });
});
