import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The outbox, against an in-memory table: a request goes straight into the desk, waits
 * (encrypted) when it cannot be filed at that moment, and is filed later under the same id.
 * The desk itself, against a real database, is in tests/integration/support-desk.test.ts.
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
const fileRequest = vi.fn();
const announce = vi.fn();
let deskOpen = true;
let memberGone = false;

vi.mock("@/lib/support/intake", () => ({
  fileRequest: (...a: unknown[]) => fileRequest(...a),
  announce: (...a: unknown[]) => announce(...a),
}));
vi.mock("@/lib/support/desk", () => ({ isDeskOpen: async () => deskOpen }));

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
    // The member's row held while a request is kept; and claimDue: every due, unlocked row.
    $queryRaw: vi.fn(async (sql: { strings?: string[] } | string[]) => {
      const text = (Array.isArray(sql) ? sql : (sql.strings ?? [])).join("?");
      if (text.includes('FROM "User"')) return memberGone ? [] : [{ id: "user-1" }];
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

import {
  backoffMs,
  drainSupportOutbox,
  MAX_AGE_MS,
  readTicketBody,
  submitSupportRequest,
  supportRequestId,
  ticketBody,
} from "@/lib/support/outbox";
import { prisma } from "@/lib/db/client";

const request = {
  name: "Emma Dawson",
  email: "emma@example.com",
  subject: "A question",
  message: "Where is the Rosary?",
  locale: "en",
  userId: "user-1",
  channel: "site" as const,
};
const filed = { outcome: "filed", number: "V42", ticket: { id: "t42" } };

/** Files nothing: the database fails, or whatever the test gives. */
const down = () => fileRequest.mockRejectedValue(new Error("no connection"));

async function waiting(createdAgo = 0) {
  down();
  await submitSupportRequest(request);
  const row = [...table.values()].at(-1)!;
  row.nextAttemptAt = new Date(Date.now() - 1);
  row.createdAt = new Date(Date.now() - createdAgo);
  return row;
}

beforeEach(() => {
  table.clear();
  recordError.mockReset();
  sendCriticalFailureAlert.mockReset();
  sendCriticalFailureAlert.mockResolvedValue({ ok: true, delivery: "sent" });
  fileRequest.mockReset().mockResolvedValue(filed);
  announce.mockReset().mockResolvedValue(undefined);
  deskOpen = true;
  memberGone = false;
  rateLimit.mockReset();
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
});

describe("submitSupportRequest", () => {
  it("files the request, gives its number, tells who should hear of it, and keeps nothing", async () => {
    expect(await submitSupportRequest(request)).toEqual({ outcome: "filed", number: "V42" });
    expect(table.size).toBe(0);
    const { userId, ...fields } = request;
    expect(fileRequest).toHaveBeenCalledWith(
      expect.objectContaining({ ...fields, memberId: userId }),
    );
    expect(announce).toHaveBeenCalledWith(filed.ticket);
  });

  it("tells nobody again about a request filed before, or a blocked sender's", async () => {
    fileRequest.mockResolvedValue({ outcome: "filed", number: null, ticket: null });
    expect(await submitSupportRequest(request)).toEqual({ outcome: "filed", number: null });
    expect(announce).not.toHaveBeenCalled();
  });

  it("keeps the request, encrypted, when it cannot be filed, and says it was received", async () => {
    down();
    expect(await submitSupportRequest(request)).toEqual({ outcome: "queued" });
    const [row] = [...table.values()];
    expect(row!.payload).not.toContain("Emma");
    expect(row!.lastOutcome).toBe("failed");
    expect(row!.lockedUntil).toBeNull();
  });

  it("keeps it too while the desk is not open yet", async () => {
    fileRequest.mockResolvedValue({ outcome: "not_open" });
    expect(await submitSupportRequest(request)).toEqual({ outcome: "queued" });
    expect([...table.values()][0]!.lastOutcome).toBe("not_open");
  });

  it("keeps nothing of a member whose account was deleted at that moment", async () => {
    fileRequest.mockResolvedValue({ outcome: "member_gone" });
    expect(await submitSupportRequest(request)).toEqual({ outcome: "server" });
    down();
    memberGone = true;
    expect(await submitSupportRequest(request)).toEqual({ outcome: "server" });
    expect(table.size).toBe(0);
  });

  it("asks the person to try again when it cannot even be stored", async () => {
    down();
    vi.mocked(prisma.supportOutbox.create).mockRejectedValueOnce(new Error("no connection"));
    expect(await submitSupportRequest(request)).toEqual({ outcome: "server" });
  });
});

describe("a request an app hands in again because the first answer was lost", () => {
  const clientId = "c0f1e2d3c4b5a69788796a5b4c3d2e1f0";
  const again = {
    ...request,
    channel: "ios" as const,
    id: supportRequestId({ ...request, channel: "ios", clientId }),
  };

  it("is filed under the id it had, so it is found again", async () => {
    await submitSupportRequest(again);
    await submitSupportRequest(again);
    expect(fileRequest.mock.calls.map(([sent]) => sent.id)).toEqual([again.id, again.id]);
  });

  it("is kept once while the first one still waits here, and said to be received", async () => {
    down();
    await submitSupportRequest(again);
    const before = structuredClone([...table.values()]);
    expect(await submitSupportRequest(again)).toEqual({ outcome: "queued" });
    expect([...table.values()]).toEqual(before);
  });

  it("is another request once a word in it is different", () => {
    const id = (message: string) =>
      supportRequestId({ ...request, channel: "ios", clientId, message });
    expect(id("One")).toBe(id("One"));
    expect(id("One")).not.toBe(id("Two"));
    expect(id("One")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-/);
  });
});

describe("drainSupportOutbox", () => {
  it("files a waiting request under the same id, dated when it was sent, then forgets it", async () => {
    const row = await waiting(3_600_000);
    fileRequest.mockReset().mockResolvedValue(filed);
    expect(await drainSupportOutbox()).toEqual({ sent: 1, waiting: 0, dropped: 0 });
    expect(table.size).toBe(0);
    const { userId, ...fields } = request;
    expect(fileRequest).toHaveBeenCalledWith({
      ...fields,
      memberId: userId,
      id: row.id,
      sentAt: row.createdAt,
    });
    expect(announce).toHaveBeenCalledWith(filed.ticket);
  });

  it("reads a request the release before kept for Averentium's desk", () => {
    const { userId, ...fields } = request;
    const old = JSON.parse(ticketBody(request));
    old.client = { ip: "203.0.113.9", userAgent: null };
    expect(readTicketBody(JSON.stringify(old))).toEqual({ ...fields, memberId: userId });
    expect(readTicketBody("{}")).toBeNull();
    expect(readTicketBody("not json")).toBeNull();
  });

  it("tries again later, and gives up (and says so) after thirty days", async () => {
    const row = await waiting();
    expect(await drainSupportOutbox()).toMatchObject({ waiting: 1 });
    expect(row.attempts).toBe(1);
    expect(row.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 30_000);

    row.nextAttemptAt = new Date(Date.now() - 1);
    row.createdAt = new Date(Date.now() - MAX_AGE_MS - 1);
    expect(await drainSupportOutbox()).toMatchObject({ dropped: 1 });
    expect(table.size).toBe(0);
    // The administrator is emailed too (the error log alone is read once a month), and
    // nothing the person wrote is anywhere.
    const alert = sendCriticalFailureAlert.mock.calls[0]![0];
    expect(alert.kind).toBe("A support request was lost");
    expect(alert.message).toContain("could not be filed for 30 days");
    expect(alert.message).toContain("told it was received");
    expect(alert.context).toMatchObject({ "Member account id": "user-1", Reason: "too_old" });
    expect(recordError.mock.calls[0]![0].kind).toBe("support_request_not_delivered");
    const said = JSON.stringify([recordError.mock.calls, sendCriticalFailureAlert.mock.calls]);
    for (const secret of ["Emma", "emma@example.com", "Rosary"]) expect(said).not.toContain(secret);
  });

  it("gives up at once on one it can no longer read", async () => {
    (await waiting()).payload = "written with another key";
    expect(await drainSupportOutbox()).toMatchObject({ dropped: 1 });
    expect(sendCriticalFailureAlert.mock.calls[0]![0].context.Reason).toBe("unreadable");
  });

  it("emails at most the day's allowance about lost requests; the rest are in the error log", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    await waiting(MAX_AGE_MS + 1);
    expect(await drainSupportOutbox()).toMatchObject({ dropped: 1 });
    expect(recordError).toHaveBeenCalledTimes(1);
    expect(sendCriticalFailureAlert).not.toHaveBeenCalled();
  });

  it("never lets a failed email stop the drain", async () => {
    sendCriticalFailureAlert.mockRejectedValue(new Error("Resend is down"));
    await waiting(MAX_AGE_MS + 1);
    await waiting(MAX_AGE_MS + 1);
    expect(await drainSupportOutbox()).toMatchObject({ dropped: 2 });
    expect(sendCriticalFailureAlert).toHaveBeenCalledTimes(2);
  });

  it("leaves everything waiting until the desk opens", async () => {
    await waiting(MAX_AGE_MS + 1);
    deskOpen = false;
    expect(await drainSupportOutbox()).toMatchObject({ skipped: "not_open" });
    expect(table.size).toBe(1);
  });

  it("waits one minute, then two, four … at most an hour", () => {
    expect([1, 2, 3, 10].map(backoffMs)).toEqual([60_000, 120_000, 240_000, 3_600_000]);
  });
});
