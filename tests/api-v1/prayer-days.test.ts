/**
 * The days a member prayed in the app API (docs/api-v1.md §7.10): sign-in, what waits for the
 * Agreement and what never does, the shared limit, validation, the order of a change, the
 * dates that are left out, and that no date reaches a log. Prisma is an in-memory store
 * with the parts this route uses; tests/integration/prayer-days.test.ts has the real one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { store, prismaStub } = vi.hoisted(() => {
  const store = {
    /** "user|YYYY-MM-DD" */
    days: new Set<string>(),
    accounts: new Set<string>(),
    locked: [] as string[],
    /** Throw this from the next read or write of the days. */
    fail: null as Error | null,
  };
  const key = (userId: string, date: Date) => `${userId}|${date.toISOString().slice(0, 10)}`;
  const failing = () => {
    if (store.fail) throw store.fail;
  };
  const stub = {
    userPrayerDay: {
      findMany: vi.fn(async ({ where, orderBy }: any) => {
        failing();
        const rows = [...store.days]
          .filter((k) => k.startsWith(`${where.userId}|`))
          .map((k) => ({ date: new Date(`${k.split("|")[1]}T00:00:00Z`) }))
          .sort((a, b) => a.date.getTime() - b.date.getTime());
        return orderBy?.date === "desc" ? rows.reverse() : rows;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        failing();
        const before = store.days.size;
        const only = where.date?.in?.map((date: Date) => key(where.userId, date));
        for (const k of [...store.days]) {
          if (k.startsWith(`${where.userId}|`) && (!only || only.includes(k))) store.days.delete(k);
        }
        return { count: before - store.days.size };
      }),
      createMany: vi.fn(async ({ data, skipDuplicates }: any) => {
        failing();
        for (const row of data) {
          const k = key(row.userId, row.date);
          if (store.days.has(k) && !skipDuplicates) throw new Error(`duplicate ${k}`);
          store.days.add(k);
        }
        return { count: data.length };
      }),
    },
    $queryRaw: vi.fn(async (_sql: TemplateStringsArray, userId: string) => {
      store.locked.push(userId);
      return store.accounts.has(userId) ? [{ id: userId }] : [];
    }),
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) => {
      const before = new Set(store.days);
      try {
        return await work(stub);
      } catch (error) {
        store.days = before;
        throw error;
      }
    }),
  };
  return { store, prismaStub: stub };
});

vi.mock("@/lib/db", () => ({ prisma: prismaStub }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaStub }));

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});

const authenticateAccessToken = vi.fn();
vi.mock("@/lib/auth/app-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/app-session")>();
  return { ...actual, authenticateAccessToken: (...a: unknown[]) => authenticateAccessToken(...a) };
});

const agreementRequired = { value: false };
const agreementStatusFor = vi.fn();
vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return { ...actual, agreementStatusFor: (...args: unknown[]) => agreementStatusFor(...args) };
});

import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

import { GET, PATCH } from "@/app/api/v1/me/prayer-days/route";
import { MAX_JSON_BODY_BYTES } from "@/lib/api-v1/http";
import { PRAYER_DAYS_PER_LIST } from "@/lib/api-v1/prayer-days";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const PATH = "/api/v1/me/prayer-days";
const DAY_MS = 24 * 60 * 60 * 1000;
/** 1:00 AM on December 12 in Kiritimati, the first place to reach it; December 11 elsewhere. */
const NOW = new Date("2026-12-11T11:00:00Z");
const ago = (days: number) =>
  new Date(Date.UTC(2026, 11, 12) - days * DAY_MS).toISOString().slice(0, 10);

function req(
  method: "GET" | "PATCH",
  init: {
    token?: string | null;
    body?: unknown;
    raw?: string;
    type?: string;
    query?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const headers: Record<string, string> = { "x-client": "viafidei-ios/9", ...init.headers };
  const token = init.token === undefined ? "vfa_emma" : init.token;
  if (token) headers.authorization = `Bearer ${token}`;
  const text = init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  if (text !== undefined) headers["content-type"] = init.type ?? "application/json";
  return new NextRequest(
    new Request(`http://localhost${PATH}${init.query ?? ""}`, { method, headers, body: text }),
  );
}
const patch = (body: unknown) => PATCH(req("PATCH", { body }));
const daysOf = async (res: Response) => ((await res.json()) as { days: string[] }).days;
const kept = (userId = "u1") =>
  [...store.days]
    .filter((k) => k.startsWith(`${userId}|`))
    .map((k) => k.split("|")[1])
    .sort();

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  store.days = new Set();
  store.accounts = new Set(["u1", "u2"]);
  store.locked = [];
  store.fail = null;
  agreementRequired.value = false;
  agreementStatusFor.mockImplementation(async () => ({
    version: "2026-12-12",
    sha256: "a".repeat(64),
    required: agreementRequired.value,
    accepted: null,
    acceptedOnPlatform: !agreementRequired.value,
  }));
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: NOW.getTime() + 60_000 });
  authenticateAccessToken.mockImplementation(async (token: string) => {
    const id = { vfa_emma: "u1", vfa_marcus: "u2" }[token];
    if (!id) return null;
    return {
      user: { id, email: `${id}@example.com`, language: "en" },
      session: { id: "s1", platform: "ios", userId: id },
    };
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("reading the days", () => {
  it("answers all of the member's own, newest first, for nobody else to keep", async () => {
    store.days = new Set(["u1|2026-12-09", "u1|2026-12-11", "u1|2026-12-10", "u2|2026-12-01"]);
    agreementRequired.value = true;
    const res = await GET(req("GET"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ days: ["2026-12-11", "2026-12-10", "2026-12-09"] });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(rateLimit).toHaveBeenCalledWith(
      "v1:apiRead:u:u1",
      RATE_POLICIES.apiRead,
      expect.anything(),
    );
    // Reading never waits for the Agreement.
    expect(agreementStatusFor).not.toHaveBeenCalled();
  });

  it("answers an empty list to a member who has none", async () => {
    expect(await daysOf(await GET(req("GET")))).toEqual([]);
  });

  it("needs a valid token; a website cookie is not one", async () => {
    store.days.add("u1|2026-12-11");
    for (const [token, reason] of [
      [null, "missing_token"],
      ["vfa_nobody", "invalid_token"],
    ] as const) {
      for (const res of [
        await GET(req("GET", { token, headers: { cookie: "vf_session=sealed" } })),
        await PATCH(req("PATCH", { token, body: { clear: true } })),
      ]) {
        expect(res.status).toBe(401);
        expect((await res.json()).error).toMatchObject({ code: "unauthorized", reason });
      }
    }
    expect(kept()).toEqual(["2026-12-11"]);
  });
});

describe("changing the days", () => {
  it("adds, and the same change again does no harm", async () => {
    const body = { add: ["2026-12-10", "2026-12-11", "2026-12-11"] };
    for (let i = 0; i < 2; i += 1) {
      const res = await patch(body);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(await daysOf(res)).toEqual(["2026-12-11", "2026-12-10"]);
    }
    expect(kept()).toEqual(["2026-12-10", "2026-12-11"]);
    expect(kept("u2")).toEqual([]);
  });

  it("clears first, removes second, adds last", async () => {
    store.days = new Set(["u1|2026-12-01", "u1|2026-12-02", "u2|2026-12-01"]);
    expect(
      await daysOf(await patch({ add: ["2026-12-02", "2026-12-03"], remove: ["2026-12-02"] })),
    ).toEqual(["2026-12-03", "2026-12-02", "2026-12-01"]);
    expect(
      await daysOf(
        await patch({ add: ["2026-12-11"], remove: ["2026-12-11", "2026-12-01"], clear: true }),
      ),
    ).toEqual(["2026-12-11"]);
    expect(kept("u2")).toEqual(["2026-12-01"]);
  });

  it("removes any real date, however old, and one that was never there", async () => {
    store.days = new Set(["u1|2020-02-29", "u1|2026-12-11"]);
    expect(
      await daysOf(await patch({ remove: ["2020-02-29", "2099-12-31", "1970-01-01"] })),
    ).toEqual(["2026-12-11"]);
  });

  it("changes nothing when asked for nothing, and says what is kept", async () => {
    store.days = new Set(["u1|2026-12-11"]);
    for (const body of [{}, { clear: false }, { add: [], remove: [] }]) {
      const res = await patch(body);
      expect(res.status).toBe(200);
      expect(await daysOf(res)).toEqual(["2026-12-11"]);
    }
  });

  it("leaves out a date that has come nowhere yet, or is more than 400 days old, without an error", async () => {
    expect(ago(0)).toBe("2026-12-12");
    const res = await patch({ add: [ago(-1), ago(0), ago(1), ago(400), ago(401), "2099-12-31"] });
    expect(res.status).toBe(200);
    expect(await daysOf(res)).toEqual([ago(0), ago(1), ago(400)]);
    // Noon on the 11th in Kiritimati: the 12th has come nowhere.
    vi.setSystemTime(new Date("2026-12-10T22:00:00Z"));
    expect(await daysOf(await patch({ clear: true, add: [ago(0), ago(1)] }))).toEqual([ago(1)]);
  });

  it("reads the dates from the body only, never from the address", async () => {
    const res = await PATCH(req("PATCH", { query: "?add=2026-12-11&clear=true", body: {} }));
    expect(await daysOf(res)).toEqual([]);
  });

  it("answers 401 when the account went while the change was on its way", async () => {
    store.accounts.delete("u1");
    const res = await patch({ add: ["2026-12-11"] });
    expect(res.status).toBe(401);
    expect((await res.json()).error.reason).toBe("invalid_token");
    expect(store.locked).toEqual(["u1"]);
    expect(kept()).toEqual([]);
  });
});

describe("the Agreement", () => {
  beforeEach(() => {
    agreementRequired.value = true;
    store.days = new Set(["u1|2026-12-09", "u1|2026-12-10"]);
  });

  it("is asked for only when a date is added, and then nothing of the change is done", async () => {
    for (const body of [
      { add: ["2026-12-11"] },
      { clear: true, remove: ["2026-12-09"], add: ["2026-12-11"] },
    ]) {
      const res = await patch(body);
      expect(res.status).toBe(403);
      expect((await res.json()).error).toMatchObject({
        code: "forbidden",
        reason: "agreement_required",
      });
    }
    expect(kept()).toEqual(["2026-12-09", "2026-12-10"]);
  });

  it("never holds back erasing", async () => {
    expect(await daysOf(await patch({ remove: ["2026-12-09"], add: [] }))).toEqual(["2026-12-10"]);
    expect(await daysOf(await patch({ clear: true }))).toEqual([]);
    expect(agreementStatusFor).not.toHaveBeenCalled();
  });
});

describe("limits", () => {
  it("shares the bucket and the limit of saved items", async () => {
    await patch({ clear: true });
    expect(rateLimit.mock.calls.map(([key]) => key)).toEqual(["saved:v1:u1"]);
    expect(rateLimit.mock.calls[0]![1]).toBe(RATE_POLICIES.savedItem);
  });

  it("answers 429 with the wait, and changes nothing", async () => {
    store.days.add("u1|2026-12-11");
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: NOW.getTime() + 41_000 });
    const res = await patch({ clear: true });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("41");
    expect((await res.json()).error.code).toBe("rate_limited");
    expect(kept()).toEqual(["2026-12-11"]);
  });

  it("takes two full lists in one body, and no more", async () => {
    // Both lists full, with the longest spelling a client would send.
    const full = Array.from({ length: PRAYER_DAYS_PER_LIST }, (_, i) => ago(i));
    const body = JSON.stringify({ clear: true, remove: full, add: full });
    expect(PRAYER_DAYS_PER_LIST).toBe(400);
    expect(Buffer.byteLength(body)).toBeLessThan(MAX_JSON_BODY_BYTES);
    const res = await PATCH(req("PATCH", { raw: body }));
    expect(res.status).toBe(200);
    expect(await daysOf(res)).toEqual(full);

    for (const list of ["add", "remove"]) {
      const over = await patch({ [list]: [...full, ago(1)] });
      expect(over.status).toBe(400);
      expect((await over.json()).error.issues).toEqual([
        { path: list, message: "At most 400 dates." },
      ]);
    }

    const large = await PATCH(req("PATCH", { raw: `${" ".repeat(MAX_JSON_BODY_BYTES)}{}` }));
    expect(large.status).toBe(413);
    expect((await large.json()).error).toMatchObject({
      code: "too_large",
      limitBytes: MAX_JSON_BODY_BYTES,
    });
    expect(kept()).toHaveLength(400);
  });
});

describe("what is not a change", () => {
  const bad: Array<[string, unknown]> = [
    ["a date that does not exist", { add: ["2026-12-10", "2026-02-30"] }],
    ["another way of writing a date", { remove: ["12/11/2026"] }],
    ["a date with a time", { add: ["2026-12-11T07:00:00Z"] }],
    ["a number", { add: [20261211] }],
    ["null in a list", { add: [null] }],
    ["one date instead of a list", { add: "2026-12-11" }],
    ["null for a list", { remove: null }],
    ["a word for clear", { clear: "true" }],
    ["a list instead of an object", ["2026-12-11"]],
    ["nothing at all", null],
  ];
  it.each(bad)("refuses %s with 400, and changes nothing", async (_name, body) => {
    store.days = new Set(["u1|2026-12-10"]);
    const res = await patch(body);
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe("invalid_request");
    // The answer says where the problem is, and repeats nothing that was sent.
    expect(text).not.toMatch(/2026|12\/11/);
    expect(kept()).toEqual(["2026-12-10"]);
  });

  it("refuses a body that is not JSON", async () => {
    expect((await PATCH(req("PATCH", { raw: "{add:" }))).status).toBe(400);
    expect((await PATCH(req("PATCH", { raw: "{}", type: "text/plain" }))).status).toBe(400);
  });
});

describe("a database failure", () => {
  it("answers 500 and logs its kind alone, never a date or the database's own words", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const said = 'duplicate key: Key ("userId", date)=(u1, 2026-12-11) already exists';
      store.days = new Set(["u1|2026-12-10"]);
      for (const [error, kind] of [
        [new Error(said), "Error"],
        [
          new Prisma.PrismaClientKnownRequestError(said, { code: "P2010", clientVersion: "5" }),
          "P2010",
        ],
      ] as const) {
        store.fail = error;
        for (const res of [await GET(req("GET")), await patch({ add: ["2026-12-11"] })]) {
          expect(res.status).toBe(500);
          const text = await res.text();
          expect(JSON.parse(text).error).toEqual({
            code: "server_error",
            message: "Something went wrong.",
          });
        }
        expect(JSON.stringify(spy.mock.calls)).toContain(`(${kind})`);
      }
      expect(JSON.stringify(spy.mock.calls)).not.toMatch(/2026|duplicate|u1/);
      store.fail = null;
      // All or nothing: the refused change left no trace.
      expect(kept()).toEqual(["2026-12-10"]);
    } finally {
      spy.mockRestore();
    }
  });
});
