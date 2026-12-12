/**
 * Journals and saved readings in the app API (docs/api-v1.md §7.8 and §7.9): sign-in, the
 * Agreement gate, validation and limits, the date (given, or the day it was made), the
 * order and the paging, another member's entries, and saving and removing that can be
 * repeated. Prisma is an in-memory store with the parts these routes use.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { store, prismaStub } = vi.hoisted(() => {
  type Journal = {
    id: string;
    userId: string;
    goalId: string | null;
    title: string;
    body: string;
    isFavorite: boolean;
    entryDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
  };
  type Reading = {
    id: string;
    userId: string;
    date: Date;
    church: string;
    mass: string;
    variant: string;
    title: string;
    createdAt: Date;
  };
  const store = {
    journal: [] as Journal[],
    readings: [] as Reading[],
    goals: [] as { id: string; userId: string }[],
    /** Members whose account has been deleted. */
    deletedAccounts: [] as string[],
    /** Every write is a second after the one before it. */
    start: Date.UTC(2026, 11, 6, 12, 0, 0),
    clock: 0,
    next: 1,
  };
  const now = () => new Date(store.start + store.clock++ * 1000);
  /** Postgres does not even look for a text with a NUL in it. */
  const asked = (id: string) => {
    if (id.includes("\0")) throw new Error("invalid byte sequence: 0x00");
    return id;
  };
  /** A new row of a member whose account is gone points to nothing. */
  const pointsTo = async (userId: string) => {
    if (!store.deletedAccounts.includes(userId)) return;
    const { Prisma } = await import("@prisma/client");
    throw new Prisma.PrismaClientKnownRequestError("refused", {
      code: "P2003",
      clientVersion: "test",
    });
  };
  const sameKey = (r: Reading, w: Record<string, unknown>) =>
    r.userId === w.userId &&
    r.date.getTime() === (w.date as Date).getTime() &&
    r.church === w.church &&
    r.mass === w.mass &&
    r.variant === w.variant;
  const stub = {
    $transaction: vi.fn(async (run: (tx: unknown) => unknown) => run(stub)),
    /**
     * A row taken by its id (the member's own, or a goal if it is theirs), or the keys of a
     * member's entries, each with the bytes of its text.
     */
    $queryRaw: vi.fn(async (sql: TemplateStringsArray, id: string, ...more: any[]) => {
      const statement = sql.join("");
      if (statement.includes("octet_length")) {
        const [favorites, goal] = more as { sql: string; values: string[] }[];
        return store.journal
          .filter(
            (r) =>
              r.userId === id &&
              (!favorites!.sql || r.isFavorite) &&
              (!goal!.sql || r.goalId === asked(goal!.values[0]!)),
          )
          .map(({ title, body, ...r }) => ({ ...r, bytes: Buffer.byteLength(title + body) }))
          .reverse(); // In an order that is not the answer's, as a database's may be.
      }
      if (statement.includes('"Goal"')) {
        return store.goals.filter((g) => g.id === asked(id) && g.userId === more[0]);
      }
      return store.deletedAccounts.includes(id) ? [] : [{ id }];
    }),
    journalEntry: {
      findMany: vi.fn(async ({ where }: { where: any }) =>
        store.journal
          .filter((r) => r.userId === where.userId && where.id.in.includes(r.id))
          .map((r) => ({ ...r }))
          .reverse(),
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const row = store.journal.find((r) => r.id === asked(where.id));
        return row ? { ...row } : null;
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const row = store.journal.find((r) => r.id === where.id && r.userId === where.userId);
        return row ? { ...row } : null;
      }),
      create: vi.fn(async ({ data }: { data: any }) => {
        await pointsTo(data.userId);
        const at = now();
        const row: Journal = {
          id: `cj${store.next++}`,
          goalId: null,
          isFavorite: false,
          ...data,
          createdAt: at,
          updatedAt: at,
        };
        store.journal.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: any }) => {
        const row = store.journal.find((r) => r.id === where.id)!;
        const sent = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
        return { ...Object.assign(row, { updatedAt: now() }, sent) };
      }),
      deleteMany: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const before = store.journal.length;
        store.journal = store.journal.filter(
          (r) => !(r.id === where.id && r.userId === where.userId),
        );
        return { count: before - store.journal.length };
      }),
    },
    goal: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) =>
          store.goals.find((g) => g.id === asked(where.id)) ?? null,
      ),
    },
    userSavedReading: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = where.userId_date_church_mass_variant;
        const found = store.readings.find((r) => sameKey(r, key));
        if (found) return Object.assign(found, update);
        await pointsTo(create.userId);
        const row: Reading = { id: `cr${store.next++}`, ...create, createdAt: now() };
        store.readings.push(row);
        return row;
      }),
      deleteMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const before = store.readings.length;
        store.readings = store.readings.filter((r) => !sameKey(r, where));
        return { count: before - store.readings.length };
      }),
      findMany: vi.fn(async ({ where, take, skip }: any) =>
        store.readings
          .filter((r) => r.userId === where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(skip, skip + take),
      ),
      count: vi.fn(
        async ({ where }: any) => store.readings.filter((r) => r.userId === where.userId).length,
      ),
    },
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
vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return {
    ...actual,
    agreementStatusFor: async () => ({
      version: "2026-12-04",
      sha256: "a".repeat(64),
      required: agreementRequired.value,
      accepted: null,
      acceptedOnPlatform: !agreementRequired.value,
    }),
  };
});

import { NextRequest } from "next/server";

import {
  DELETE as journalDelete,
  GET as journalGetOne,
  PATCH as journalPatch,
} from "@/app/api/v1/me/journal/[id]/route";
import { GET as journalList, POST as journalPost } from "@/app/api/v1/me/journal/route";
import { GET as readingsList } from "@/app/api/v1/me/readings/route";
import { DELETE as readingDelete, PUT as readingPut } from "@/app/api/v1/me/readings/[date]/route";
import {
  JOURNAL_BODY_MAX,
  JOURNAL_JSON_LIMIT_BYTES,
  JOURNAL_TITLE_MAX,
} from "@/app/profile/journal/limits";

const USERS = {
  vfa_emma: { id: "u1", email: "emma@example.com" },
  vfa_marcus: { id: "u2", email: "marcus@example.com" },
} as const;
const SESSION = { id: "s1", platform: "ios", userId: "u1" };

function req(
  method: string,
  path: string,
  init: { token?: keyof typeof USERS | null; body?: unknown; raw?: string } = {},
) {
  const headers: Record<string, string> = { "x-client": "viafidei-ios/3" };
  const token = init.token === undefined ? "vfa_emma" : init.token;
  if (token) headers.authorization = `Bearer ${token}`;
  const text = init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  if (text !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(new Request(`http://localhost${path}`, { method, headers, body: text }));
}
const id = (value: string) => ({ params: Promise.resolve({ id: value }) });
const day = (value: string) => ({ params: Promise.resolve({ date: value }) });
const json = async (res: Response) => res.json();

beforeEach(() => {
  vi.clearAllMocks();
  store.journal = [];
  store.readings = [];
  store.goals = [];
  store.deletedAccounts = [];
  store.clock = 0;
  store.next = 1;
  // The code under test has the same clock as the tables.
  vi.spyOn(Date, "now").mockImplementation(() => store.start + store.clock * 1000);
  agreementRequired.value = false;
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
  authenticateAccessToken.mockImplementation(async (token: string) => {
    const user = USERS[token as keyof typeof USERS];
    if (!user) return null;
    return { user: { ...user, language: "en" }, session: { ...SESSION, userId: user.id } };
  });
});

async function makeEntry(
  fields: { title?: string; body?: string; date?: string; goalId?: string | null; id?: string },
  token: keyof typeof USERS = "vfa_emma",
) {
  const res = await journalPost(
    req("POST", "/api/v1/me/journal", { token, body: { title: "T", body: "B", ...fields } }),
  );
  expect(res.status).toBe(201);
  return (await json(res)).entry as { id: string; date: string; createdAt: string };
}

describe("journal: sign-in and the Agreement", () => {
  it("answers 401 with no token and with a token that is not valid", async () => {
    for (const token of [null, "vfa_nobody" as never]) {
      const list = await journalList(req("GET", "/api/v1/me/journal", { token }));
      expect(list.status).toBe(401);
      const one = await journalGetOne(req("GET", "/api/v1/me/journal/x", { token }), id("x"));
      expect(one.status).toBe(401);
      const post = await journalPost(
        req("POST", "/api/v1/me/journal", { token, body: { title: "T", body: "" } }),
      );
      expect(post.status).toBe(401);
      const patch = await journalPatch(
        req("PATCH", "/api/v1/me/journal/x", { token, body: { title: "T" } }),
        id("x"),
      );
      expect(patch.status).toBe(401);
      const del = await journalDelete(req("DELETE", "/api/v1/me/journal/x", { token }), id("x"));
      expect(del.status).toBe(401);
    }
    expect(store.journal).toHaveLength(0);
  });

  it("asks for the Agreement before a write, but still lets the member read and delete", async () => {
    const entry = await makeEntry({ title: "Mine" });
    agreementRequired.value = true;

    const post = await journalPost(
      req("POST", "/api/v1/me/journal", { body: { title: "New", body: "" } }),
    );
    expect(post.status).toBe(403);
    expect((await json(post)).error).toMatchObject({
      code: "forbidden",
      reason: "agreement_required",
    });
    const patch = await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entry.id}`, { body: { title: "Changed" } }),
      id(entry.id),
    );
    expect(patch.status).toBe(403);
    expect((await json(patch)).error.reason).toBe("agreement_required");
    expect(store.journal[0]!.title).toBe("Mine");

    expect((await journalList(req("GET", "/api/v1/me/journal"))).status).toBe(200);
    expect(
      (await journalGetOne(req("GET", `/api/v1/me/journal/${entry.id}`), id(entry.id))).status,
    ).toBe(200);
    expect(
      (await journalDelete(req("DELETE", `/api/v1/me/journal/${entry.id}`), id(entry.id))).status,
    ).toBe(204);
    expect(store.journal).toHaveLength(0);
  });

  it("answers as to a login that has ended when the account was deleted on the way", async () => {
    store.goals.push({ id: "g1", userId: "u1" });
    store.deletedAccounts = ["u1"];
    for (const goalId of [undefined, "g1"]) {
      const post = await journalPost(
        req("POST", "/api/v1/me/journal", { body: { title: "New", body: "", goalId } }),
      );
      expect(post.status).toBe(401);
      expect((await json(post)).error).toMatchObject({
        code: "unauthorized",
        reason: "invalid_token",
      });
    }
    const put = await readingPut(
      req("PUT", "/api/v1/me/readings/2026-12-06", { body: { title: "T" } }),
      day("2026-12-06"),
    );
    expect(put.status).toBe(401);
    expect((await json(put)).error.reason).toBe("invalid_token");
    expect([store.journal, store.readings]).toEqual([[], []]);
  });

  it("answers 429 with Retry-After from the website's own journal bucket", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 30_000 });
    const res = await journalPost(
      req("POST", "/api/v1/me/journal", { body: { title: "T", body: "" } }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(rateLimit.mock.calls.map((c) => c[0])).toContain("journal:u1");
    expect(store.journal).toHaveLength(0);

    const del = await journalDelete(req("DELETE", "/api/v1/me/journal/x"), id("x"));
    expect(del.status).toBe(429);
  });
});

describe("POST /api/v1/me/journal", () => {
  it("creates an entry with the date it was given, and answers 201 with the entry", async () => {
    const res = await journalPost(
      req("POST", "/api/v1/me/journal", {
        body: { title: "  Advent  ", body: "Line one\r\nLine two", date: "2026-12-01" },
      }),
    );
    expect(res.status).toBe(201);
    const { entry } = await json(res);
    expect(entry).toEqual({
      id: expect.any(String),
      title: "Advent",
      body: "Line one\nLine two",
      date: "2026-12-01",
      createdAt: expect.stringMatching(/^2026-12-06T/),
      updatedAt: expect.stringMatching(/^2026-12-06T/),
      isFavorite: false,
      goalId: null,
    });
    expect(store.journal[0]!.entryDate).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(store.journal[0]!.userId).toBe("u1");
  });

  it("falls back to the day the entry was made when no date is sent", async () => {
    const entry = await makeEntry({});
    expect(store.journal[0]!.entryDate).toBeNull();
    expect(entry.date).toBe(entry.createdAt.slice(0, 10));
  });

  it("lists the issues for each invalid field", async () => {
    const cases: Array<[unknown, string]> = [
      [{ title: "", body: "" }, "title"],
      [{ title: "   ", body: "" }, "title"],
      [{ title: "\u200b", body: "x" }, "title"],
      [{ body: "x" }, "title"],
      [{ title: "x".repeat(JOURNAL_TITLE_MAX + 1), body: "" }, "title"],
      [{ title: "T", body: "x".repeat(JOURNAL_BODY_MAX + 1) }, "body"],
      [{ title: "T", body: 5 }, "body"],
      [{ title: "T", body: "", date: "2026-02-30" }, "date"],
      [{ title: "T", body: "", date: "1969-12-31" }, "date"],
      [{ title: "T", body: "", date: "2100-01-01" }, "date"],
      [{ title: "T", body: "", date: "12/01/2026" }, "date"],
      [{ title: "T", body: "", date: 20261201 }, "date"],
    ];
    for (const [body, path] of cases) {
      const res = await journalPost(req("POST", "/api/v1/me/journal", { body }));
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      const { error } = await json(res);
      expect(error.code).toBe("invalid_request");
      expect(error.issues.map((i: { path: string }) => i.path)).toContain(path);
    }
    expect(store.journal).toHaveLength(0);
  });

  it("takes a title of exactly 200 characters, a body of exactly 100,000, and the edges of the date range", async () => {
    expect([JOURNAL_TITLE_MAX, JOURNAL_BODY_MAX]).toEqual([200, 100_000]);
    await makeEntry({ title: "t".repeat(JOURNAL_TITLE_MAX), body: "b".repeat(JOURNAL_BODY_MAX) });
    expect((await makeEntry({ date: "1970-01-01" })).date).toBe("1970-01-01");
    expect((await makeEntry({ date: "2099-12-31" })).date).toBe("2099-12-31");
    expect((await makeEntry({ date: "2028-02-29" })).date).toBe("2028-02-29");
  });

  it("cleans the text as the website does: no NUL, no half of an emoji", async () => {
    const entry = await makeEntry({ title: "A\0B", body: "x\0y\ud83d" });
    expect(store.journal.find((r) => r.id === entry.id)).toMatchObject({
      title: "AB",
      body: "xy�",
    });
  });

  it("takes an entry with no body, and the longest one however its letters are written down", async () => {
    await makeEntry({ body: "" });
    const title = "기".repeat(JOURNAL_TITLE_MAX);
    const korean = "기도".repeat(JOURNAL_BODY_MAX / 2);
    // As most clients write it (three bytes a letter), and escaped (six).
    const plain = JSON.stringify({ title, body: korean });
    const escaped = plain.replace(
      /[\u0080-\uffff]/g,
      (letter) => `\\u${letter.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
    expect([Buffer.byteLength(plain), Buffer.byteLength(escaped)]).toEqual([300_622, 601_222]);
    for (const raw of [plain, escaped, JSON.stringify({ title, body: "\u0001".repeat(100_000) })]) {
      const made = await journalPost(req("POST", "/api/v1/me/journal", { raw }));
      expect(made.status).toBe(201);
      const { entry } = await json(made);
      const changed = await journalPatch(
        req("PATCH", `/api/v1/me/journal/${entry.id}`, { raw: escaped }),
        id(entry.id),
      );
      expect(changed.status).toBe(200);
      expect((await json(changed)).entry).toMatchObject({ title, body: korean });
    }
  });

  it("answers 413 too_large over 640 KB, by the declared length or by reading", async () => {
    expect(JOURNAL_JSON_LIMIT_BYTES).toBe(640 * 1024);
    const big = JSON.stringify({ title: "T", body: "x".repeat(JOURNAL_JSON_LIMIT_BYTES) });
    const read = await journalPost(req("POST", "/api/v1/me/journal", { raw: big }));
    expect(read.status).toBe(413);
    expect((await json(read)).error).toMatchObject({
      code: "too_large",
      limitBytes: JOURNAL_JSON_LIMIT_BYTES,
    });

    const declared = await journalPost(
      new NextRequest(
        new Request("http://localhost/api/v1/me/journal", {
          method: "POST",
          headers: {
            authorization: "Bearer vfa_emma",
            "content-type": "application/json",
            "content-length": String(JOURNAL_JSON_LIMIT_BYTES + 1),
          },
          body: "{}",
        }),
      ),
    );
    expect(declared.status).toBe(413);
    expect(store.journal).toHaveLength(0);
  });

  it("saves one entry of a request sent again, and answers with it as it is by then", async () => {
    const entryId = "c0123456789abcdef0123456789abcdef";
    const body = { id: entryId, title: "T", body: "B", date: "2026-12-01" };
    const send = (token?: keyof typeof USERS) =>
      journalPost(req("POST", "/api/v1/me/journal", { token, body }));
    const first = await send();
    expect(first.status).toBe(201);
    const { entry } = await json(first);
    expect(entry.id).toBe(entryId);
    const second = await send();
    expect(second.status).toBe(200);
    expect(await json(second)).toEqual({ entry });

    await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entryId}`, { body: { title: "Reworded" } }),
      id(entryId),
    );
    expect((await json(await send())).entry.title).toBe("Reworded");
    expect(store.journal).toHaveLength(1);

    const theirs = await send("vfa_marcus");
    expect(theirs.status).toBe(409);
    expect((await json(theirs)).error).toMatchObject({ code: "conflict", reason: "id_taken" });
    for (const bad of ["short", entryId.toUpperCase(), 5]) {
      const res = await journalPost(
        req("POST", "/api/v1/me/journal", { body: { id: bad, title: "T" } }),
      );
      expect(res.status).toBe(400);
      expect((await json(res)).error.issues[0].path).toBe("id");
    }
    expect(store.journal).toHaveLength(1);
  });

  it("answers 400 for a body that is not JSON or not sent as JSON", async () => {
    const bad = await journalPost(req("POST", "/api/v1/me/journal", { raw: "{nope" }));
    expect(bad.status).toBe(400);
    const plain = await journalPost(
      new NextRequest(
        new Request("http://localhost/api/v1/me/journal", {
          method: "POST",
          headers: { authorization: "Bearer vfa_emma", "content-type": "text/plain" },
          body: JSON.stringify({ title: "T" }),
        }),
      ),
    );
    expect(plain.status).toBe(400);
  });
});

describe("GET /api/v1/me/journal", () => {
  it("lists by date newest first, then newest created first, whatever the order stored", async () => {
    const a = await makeEntry({ title: "a", date: "2026-05-01" });
    const b = await makeEntry({ title: "b", date: "2026-12-01" });
    const c = await makeEntry({ title: "c", date: "2026-12-01" }); // same day, made later
    const d = await makeEntry({ title: "d" }); // no date: the day it was made, 2026-12-06
    const res = await journalList(req("GET", "/api/v1/me/journal"));
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.items.map((e: { title: string }) => e.title)).toEqual(["d", "c", "b", "a"]);
    expect(body.items.map((e: { id: string }) => e.id)).toEqual([d.id, c.id, b.id, a.id]);
    expect(body.page).toEqual({ number: 1, size: 50, total: 4, count: 1 });
  });

  it("puts an entry made on the website among the dated ones by the day it was made", async () => {
    await makeEntry({ title: "dated early", date: "2026-01-01" });
    // A website entry: no entryDate, made on 2026-12-06 (UTC) by the store's clock.
    store.journal.push({
      id: "web1",
      userId: "u1",
      goalId: null,
      title: "from the website",
      body: "",
      isFavorite: true,
      entryDate: null,
      createdAt: new Date("2026-06-15T23:59:00Z"),
      updatedAt: new Date("2026-12-01T00:00:00Z"),
    });
    await makeEntry({ title: "dated late", date: "2026-09-09" });
    const { items } = await json(await journalList(req("GET", "/api/v1/me/journal")));
    expect(items.map((e: { title: string }) => e.title)).toEqual([
      "dated late",
      "from the website",
      "dated early",
    ]);
    expect(items[1]).toMatchObject({ date: "2026-06-15", isFavorite: true });
  });

  it("pages, clamps the page size, and reads a bad page as the first", async () => {
    for (let i = 1; i <= 5; i++) await makeEntry({ title: `e${i}`, date: `2026-01-0${i}` });
    const page2 = await json(await journalList(req("GET", "/api/v1/me/journal?page=2&pageSize=2")));
    expect(page2.items.map((e: { title: string }) => e.title)).toEqual(["e3", "e2"]);
    expect(page2.page).toEqual({ number: 2, size: 2, total: 5, count: 3 });
    const last = await json(await journalList(req("GET", "/api/v1/me/journal?page=3&pageSize=2")));
    expect(last.items.map((e: { title: string }) => e.title)).toEqual(["e1"]);
    const beyond = await json(
      await journalList(req("GET", "/api/v1/me/journal?page=9&pageSize=2")),
    );
    expect(beyond.items).toEqual([]);
    const huge = await json(await journalList(req("GET", "/api/v1/me/journal?pageSize=5000")));
    expect(huge.page.size).toBe(100);
    const junk = await json(
      await journalList(req("GET", "/api/v1/me/journal?page=abc&pageSize=x")),
    );
    expect(junk.page).toMatchObject({ number: 1, size: 50 });
  });

  it("ends a page where its entries are long, with every entry on one page", async () => {
    // 100,000 Korean letters are 300 KB, and a page holds about a megabyte.
    const long = "기".repeat(JOURNAL_BODY_MAX);
    for (let i = 1; i <= 7; i++) {
      await makeEntry({ title: `e${i}`, body: i === 4 ? "short" : long, date: `2026-01-0${i}` });
    }
    const pages: string[][] = [];
    // One more than there are: a page past the end is empty, as it always was.
    for (const page of [1, 2, 3]) {
      const answer = await journalList(req("GET", `/api/v1/me/journal?page=${page}&pageSize=100`));
      const body = await json(answer);
      expect(body.page).toEqual({ number: page, size: 100, total: 7, count: 2 });
      pages.push(body.items.map((e: { title: string }) => e.title));
    }
    expect(pages).toEqual([["e7", "e6", "e5", "e4"], ["e3", "e2", "e1"], []]);
  });

  it("shows a member only their own entries", async () => {
    await makeEntry({ title: "Emma's" });
    await makeEntry({ title: "Marcus's" }, "vfa_marcus");
    const emma = await json(await journalList(req("GET", "/api/v1/me/journal")));
    expect(emma.items.map((e: { title: string }) => e.title)).toEqual(["Emma's"]);
    const marcus = await json(
      await journalList(req("GET", "/api/v1/me/journal", { token: "vfa_marcus" })),
    );
    expect(marcus.items.map((e: { title: string }) => e.title)).toEqual(["Marcus's"]);
    expect(marcus.page.total).toBe(1);
  });

  it("keeps an entry with one of the member's own goals, and lists a goal's entries", async () => {
    store.goals = [
      { id: "g1", userId: "u1" },
      { id: "g2", userId: "u1" },
      { id: "g3", userId: "u2" },
    ];
    await makeEntry({ title: "first", date: "2026-01-01", goalId: "g1" });
    await makeEntry({ title: "other goal", goalId: "g2" });
    await makeEntry({ title: "no goal", goalId: null });
    await makeEntry({ title: "second", date: "2026-01-02", goalId: "g1" });

    const list = async (query: string) =>
      json(await journalList(req("GET", `/api/v1/me/journal${query}`)));
    const goal = await list("?goalId=g1&pageSize=1");
    expect(goal.items).toMatchObject([{ title: "second", goalId: "g1" }]);
    expect(goal.page).toEqual({ number: 1, size: 1, total: 2, count: 2 });
    expect((await list("")).items.map((e: { goalId: string }) => e.goalId)).toEqual([
      null,
      "g2",
      "g1",
      "g1",
    ]);
    // Nothing of another member's, whatever id is asked for.
    for (const goalId of ["g3", "nothing", "x".repeat(101), "a%00b", ""]) {
      const none = await list(`?goalId=${goalId}`);
      expect(none.items).toEqual([]);
      expect(none.page.total).toBe(0);
    }
  });

  it("answers 404 to an entry for a goal that is not the member's, and saves nothing", async () => {
    store.goals = [{ id: "g3", userId: "u2" }];
    for (const goalId of ["g3", "nothing", "x".repeat(101), "a\0b"]) {
      const res = await journalPost(
        req("POST", "/api/v1/me/journal", { body: { title: "T", goalId } }),
      );
      expect(res.status).toBe(404);
      expect((await json(res)).error.code).toBe("not_found");
    }
    const bad = await journalPost(
      req("POST", "/api/v1/me/journal", { body: { title: "T", goalId: 5 } }),
    );
    expect(bad.status).toBe(400);
    expect((await json(bad)).error.issues[0].path).toBe("goalId");
    expect(store.journal).toHaveLength(0);
  });

  it("is not cached", async () => {
    const res = await journalList(req("GET", "/api/v1/me/journal"));
    expect(res.headers.get("cache-control")).toMatch(/no-store|private/);
  });
});

describe("GET /api/v1/me/journal/{id}", () => {
  it("returns the entry, and 404 not_found for an unknown id and for another member's", async () => {
    const mine = await makeEntry({ title: "Mine", date: "2026-03-03" });
    const theirs = await makeEntry({ title: "Theirs" }, "vfa_marcus");

    const ok = await journalGetOne(req("GET", `/api/v1/me/journal/${mine.id}`), id(mine.id));
    expect(ok.status).toBe(200);
    expect((await json(ok)).entry).toMatchObject({
      id: mine.id,
      title: "Mine",
      date: "2026-03-03",
    });

    for (const other of [theirs.id, "nothing", "x".repeat(500), "a\0b"]) {
      const res = await journalGetOne(req("GET", `/api/v1/me/journal/${other}`), id(other));
      expect(res.status).toBe(404);
      expect((await json(res)).error.code).toBe("not_found");
    }
  });
});

describe("PATCH /api/v1/me/journal/{id}", () => {
  it("changes only the fields sent, and never the favorite mark", async () => {
    const entry = await makeEntry({ title: "Old", body: "Keep", date: "2026-01-01" });
    store.journal[0]!.isFavorite = true;

    const title = await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entry.id}`, { body: { title: "New", isFavorite: false } }),
      id(entry.id),
    );
    expect(title.status).toBe(200);
    expect((await json(title)).entry).toMatchObject({
      title: "New",
      body: "Keep",
      date: "2026-01-01",
      isFavorite: true,
    });

    const both = await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entry.id}`, {
        body: { body: "Rewritten", date: "2026-02-02" },
      }),
      id(entry.id),
    );
    expect((await json(both)).entry).toMatchObject({
      title: "New",
      body: "Rewritten",
      date: "2026-02-02",
    });
  });

  it("gives an entry made on the website a date by changing it", async () => {
    const entry = await makeEntry({});
    const res = await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entry.id}`, { body: { date: "2025-05-05" } }),
      id(entry.id),
    );
    expect((await json(res)).entry.date).toBe("2025-05-05");
  });

  it("refuses an empty change, a blank title, and the limits, naming the field", async () => {
    const entry = await makeEntry({});
    const cases: Array<[unknown, string]> = [
      [{}, ""],
      [{ isFavorite: true }, ""],
      [{ title: " " }, "title"],
      [{ title: "\u2800" }, "title"],
      [{ title: "x".repeat(JOURNAL_TITLE_MAX + 1) }, "title"],
      [{ body: "x".repeat(JOURNAL_BODY_MAX + 1) }, "body"],
      [{ date: "2026-13-01" }, "date"],
    ];
    for (const [body, path] of cases) {
      const res = await journalPatch(
        req("PATCH", `/api/v1/me/journal/${entry.id}`, { body }),
        id(entry.id),
      );
      expect(res.status, JSON.stringify(body)).toBe(400);
      const { error } = await json(res);
      expect(error.code).toBe("invalid_request");
      expect(error.issues.map((i: { path: string }) => i.path)).toContain(path);
    }
    expect(store.journal[0]!.title).toBe("T");
  });

  it("answers 413 over 640 KB", async () => {
    const entry = await makeEntry({});
    const res = await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entry.id}`, {
        raw: JSON.stringify({ body: "x".repeat(JOURNAL_JSON_LIMIT_BYTES) }),
      }),
      id(entry.id),
    );
    expect(res.status).toBe(413);
  });

  it("answers 404 for an unknown id and for another member's, and changes nothing", async () => {
    const theirs = await makeEntry({ title: "Theirs" }, "vfa_marcus");
    for (const other of [theirs.id, "nothing", "x".repeat(500), "a\0b"]) {
      const res = await journalPatch(
        req("PATCH", `/api/v1/me/journal/${other}`, { body: { title: "Mine now" } }),
        id(other),
      );
      expect(res.status).toBe(404);
      expect((await json(res)).error.code).toBe("not_found");
    }
    expect(store.journal[0]!.title).toBe("Theirs");
  });
});

describe("PATCH /api/v1/me/journal/{id} with the version it was made on", () => {
  const change = async (entryId: string, body: object) => {
    const res = await journalPatch(
      req("PATCH", `/api/v1/me/journal/${entryId}`, { body }),
      id(entryId),
    );
    return { status: res.status, ...(await json(res)) };
  };
  const stored = async (entryId: string) =>
    (await json(await journalGetOne(req("GET", `/api/v1/me/journal/${entryId}`), id(entryId))))
      .entry;

  it("never overwrites newer words, and answers with the entry as it is", async () => {
    const opened = await makeEntry({ title: "T", body: "First" });
    const { entry: newer } = await change(opened.id, { body: "From the other phone" });

    const mine = { body: "Written offline" };
    const late = await change(opened.id, { ...mine, baseUpdatedAt: opened.updatedAt });
    expect(late.status).toBe(409);
    expect(late.error).toEqual({
      code: "conflict",
      reason: "changed_elsewhere",
      message: expect.any(String),
      entry: newer,
    });
    expect(await stored(opened.id)).toEqual(newer);

    // Whoever has seen it may still put their own words in its place.
    const chosen = await change(opened.id, { ...mine, baseUpdatedAt: newer.updatedAt });
    expect([chosen.status, chosen.entry.body]).toEqual([200, "Written offline"]);
    expect(chosen.entry.updatedAt > newer.updatedAt).toBe(true);
  });

  it("is a success when the same words are sent again after an answer that was lost", async () => {
    const opened = await makeEntry({ title: "T", body: "First", date: "2026-12-01" });
    const body = {
      title: " New ",
      body: "Line one\r\nLine two",
      date: "2026-12-02",
      baseUpdatedAt: opened.updatedAt,
    };
    const saved = await change(opened.id, body);
    expect(saved.status).toBe(200);
    expect(await change(opened.id, body)).toEqual(saved);
    // One of them being there already is not enough.
    const half = await change(opened.id, { ...body, body: "Line one" });
    expect([half.status, half.error.entry]).toEqual([409, saved.entry]);
    expect(await stored(opened.id)).toEqual(saved.entry);
  });

  it("knows the date an entry is shown with, which may be the day it was made", async () => {
    const opened = await makeEntry({});
    await change(opened.id, { body: "Newer" });
    const same = await change(opened.id, { date: opened.date, baseUpdatedAt: opened.updatedAt });
    expect(same.status).toBe(200);
    const other = await change(opened.id, {
      date: "2026-01-01",
      baseUpdatedAt: opened.updatedAt,
    });
    expect([other.status, other.error.reason]).toEqual([409, "changed_elsewhere"]);
  });

  it("is newer whenever it is saved, also where the server's clock was put back", async () => {
    const opened = await makeEntry({ body: "First" });
    store.clock -= 60;
    const { entry: newer } = await change(opened.id, { body: "Second" });
    expect(newer.updatedAt > opened.updatedAt).toBe(true);
    const late = await change(opened.id, { body: "Late", baseUpdatedAt: opened.updatedAt });
    expect([late.status, late.error.entry]).toEqual([409, newer]);
  });

  it("refuses a time that is none, and one with nothing to change", async () => {
    const entry = await makeEntry({});
    for (const [body, path] of [
      [{ title: "New", baseUpdatedAt: "yesterday" }, "baseUpdatedAt"],
      [{ title: "New", baseUpdatedAt: 5 }, "baseUpdatedAt"],
      [{ baseUpdatedAt: entry.updatedAt }, ""],
    ] as const) {
      const res = await change(entry.id, body);
      expect([res.status, res.error.issues[0].path]).toEqual([400, path]);
    }
    expect(await stored(entry.id)).toEqual(entry);
  });
});

describe("DELETE /api/v1/me/journal/{id}", () => {
  it("deletes with 204, again with 204, and another member's id with 204 and nothing deleted", async () => {
    const mine = await makeEntry({ title: "Mine" });
    const theirs = await makeEntry({ title: "Theirs" }, "vfa_marcus");

    const silent = await journalDelete(
      req("DELETE", `/api/v1/me/journal/${theirs.id}`),
      id(theirs.id),
    );
    expect(silent.status).toBe(204);
    expect(silent.body).toBeNull();
    expect(store.journal.map((r) => r.title)).toEqual(["Mine", "Theirs"]);

    for (let i = 0; i < 2; i++) {
      const res = await journalDelete(req("DELETE", `/api/v1/me/journal/${mine.id}`), id(mine.id));
      expect(res.status).toBe(204);
    }
    expect(store.journal.map((r) => r.title)).toEqual(["Theirs"]);

    for (const nobodys of ["zzz", "x".repeat(500), "a\0b"]) {
      const unknown = await journalDelete(
        req("DELETE", `/api/v1/me/journal/${nobodys}`),
        id(nobodys),
      );
      expect(unknown.status).toBe(204);
    }
    expect(store.journal.map((r) => r.title)).toEqual(["Theirs"]);
  });
});

describe("saved readings: sign-in, the Agreement and limits", () => {
  it("answers 401 with no token", async () => {
    expect((await readingsList(req("GET", "/api/v1/me/readings", { token: null }))).status).toBe(
      401,
    );
    const put = await readingPut(
      req("PUT", "/api/v1/me/readings/2026-12-06", { token: null, body: { title: "T" } }),
      day("2026-12-06"),
    );
    expect(put.status).toBe(401);
    const del = await readingDelete(
      req("DELETE", "/api/v1/me/readings/2026-12-06", { token: null }),
      day("2026-12-06"),
    );
    expect(del.status).toBe(401);
  });

  it("asks for the Agreement before saving, not before reading or removing", async () => {
    await readingPut(
      req("PUT", "/api/v1/me/readings/2026-12-06?church=roman", { body: { title: "T" } }),
      day("2026-12-06"),
    );
    agreementRequired.value = true;
    const put = await readingPut(
      req("PUT", "/api/v1/me/readings/2026-12-07", { body: { title: "T" } }),
      day("2026-12-07"),
    );
    expect(put.status).toBe(403);
    expect((await json(put)).error.reason).toBe("agreement_required");
    expect(store.readings).toHaveLength(1);
    expect((await readingsList(req("GET", "/api/v1/me/readings"))).status).toBe(200);
    const del = await readingDelete(
      req("DELETE", "/api/v1/me/readings/2026-12-06?church=roman"),
      day("2026-12-06"),
    );
    expect(del.status).toBe(204);
    expect(store.readings).toHaveLength(0);
  });

  it("answers 429 with Retry-After from the saved-item limit", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 30_000 });
    const put = await readingPut(
      req("PUT", "/api/v1/me/readings/2026-12-06", { body: { title: "T" } }),
      day("2026-12-06"),
    );
    expect(put.status).toBe(429);
    expect(put.headers.get("retry-after")).toBeTruthy();
    const del = await readingDelete(
      req("DELETE", "/api/v1/me/readings/2026-12-06"),
      day("2026-12-06"),
    );
    expect(del.status).toBe(429);
    expect(store.readings).toHaveLength(0);
  });
});

describe("PUT and DELETE /api/v1/me/readings/{date}", () => {
  const put = (
    date: string,
    query: string,
    title: unknown = "Second Sunday of Advent",
    token?: keyof typeof USERS,
  ) =>
    readingPut(
      req("PUT", `/api/v1/me/readings/${date}${query}`, { token, body: { title } }),
      day(date),
    );

  it("saves a reading and answers 200 { savedId, savedAt }", async () => {
    const res = await put("2026-12-06", "?church=roman&mass=day&variant=extended");
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      savedId: expect.any(String),
      savedAt: expect.stringMatching(/^2026-12-06T/),
    });
    expect(store.readings[0]).toMatchObject({
      userId: "u1",
      date: new Date("2026-12-06T00:00:00Z"),
      church: "roman",
      mass: "day",
      variant: "extended",
      title: "Second Sunday of Advent",
    });
  });

  it("is idempotent: saving again keeps one saved reading and brings the title up to date", async () => {
    const first = await json(await put("2026-12-06", ""));
    const again = await json(await put("2026-12-06", "?church=roman", "  Advent II  "));
    expect(again.savedId).toBe(first.savedId);
    expect(again.savedAt).toBe(first.savedAt);
    expect(store.readings).toHaveLength(1);
    expect(store.readings[0]!.title).toBe("Advent II");
    expect(store.readings[0]!.church).toBe("roman");
  });

  it("keeps a different Church, Mass or variant of the same day apart", async () => {
    await put("2026-12-24", "?church=roman&mass=vigil");
    await put("2026-12-24", "?church=roman&mass=day");
    await put("2026-12-24", "?church=byzantine");
    await put("2026-12-24", "?church=roman");
    expect(store.readings).toHaveLength(4);
  });

  it("validates the date, church, mass and variant exactly as GET /readings does", async () => {
    const cases: Array<[string, string, string]> = [
      ["2026-02-30", "", "date"],
      ["1969-12-31", "", "date"],
      ["2100-01-01", "", "date"],
      ["today", "", "date"],
      ["2026-12-06", "?church=klingon", "church"],
      ["2026-12-06", "?mass=night", "mass"],
      ["2026-12-06", "?variant=Bad_Key", "variant"],
      ["2026-12-06", `?variant=${"a".repeat(41)}`, "variant"],
    ];
    for (const [date, query, path] of cases) {
      const saved = await put(date, query);
      expect(saved.status, date + query).toBe(400);
      expect((await json(saved)).error.issues.map((i: { path: string }) => i.path)).toContain(path);
      const removed = await readingDelete(
        req("DELETE", `/api/v1/me/readings/${date}${query}`),
        day(date),
      );
      expect(removed.status, date + query).toBe(400);
    }
    expect(store.readings).toHaveLength(0);
  });

  it("limits the title to 200 characters and takes a missing one as empty", async () => {
    expect((await put("2026-12-06", "", "x".repeat(201))).status).toBe(400);
    expect((await put("2026-12-06", "", "x".repeat(200))).status).toBe(200);
    expect((await put("2026-12-06", "", 7)).status).toBe(400);
    const none = await readingPut(req("PUT", "/api/v1/me/readings/2026-12-07"), day("2026-12-07"));
    expect(none.status).toBe(200);
    expect(store.readings.find((r) => r.date.toISOString().startsWith("2026-12-07"))!.title).toBe(
      "",
    );
  });

  it("answers 413 for a body over 16 KB", async () => {
    const res = await readingPut(
      req("PUT", "/api/v1/me/readings/2026-12-06", {
        raw: JSON.stringify({ title: "x".repeat(20_000) }),
      }),
      day("2026-12-06"),
    );
    expect(res.status).toBe(413);
  });

  it("removes a saved reading, repeatedly with 204, and never another member's", async () => {
    await put("2026-12-06", "?church=roman");
    await put("2026-12-06", "?church=roman", "Marcus saved it too", "vfa_marcus");
    for (let i = 0; i < 2; i++) {
      const res = await readingDelete(
        req("DELETE", "/api/v1/me/readings/2026-12-06?church=roman"),
        day("2026-12-06"),
      );
      expect(res.status).toBe(204);
    }
    expect(store.readings.map((r) => r.userId)).toEqual(["u2"]);
    const never = await readingDelete(
      req("DELETE", "/api/v1/me/readings/2026-01-01?church=roman"),
      day("2026-01-01"),
    );
    expect(never.status).toBe(204);
  });
});

describe("GET /api/v1/me/readings", () => {
  it("lists the member's saved readings, newest saved first, with mass and variant as null when none", async () => {
    const save = (date: string, query: string, title: string, token?: keyof typeof USERS) =>
      readingPut(
        req("PUT", `/api/v1/me/readings/${date}${query}`, { token, body: { title } }),
        day(date),
      );
    await save("2026-12-25", "?church=roman&mass=day", "Christmas");
    await save("2026-11-30", "", "First Sunday of Advent");
    await save("2026-12-01", "", "Not Emma's", "vfa_marcus");
    await save("2026-12-06", "?church=roman&variant=extended", "Second Sunday of Advent");

    const res = await readingsList(req("GET", "/api/v1/me/readings"));
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.items).toEqual([
      {
        savedId: expect.any(String),
        savedAt: expect.any(String),
        date: "2026-12-06",
        church: "roman",
        mass: null,
        variant: "extended",
        title: "Second Sunday of Advent",
      },
      expect.objectContaining({ date: "2026-11-30", church: "roman", mass: null, variant: null }),
      expect.objectContaining({
        date: "2026-12-25",
        mass: "day",
        variant: null,
        title: "Christmas",
      }),
    ]);
    expect(body.page).toEqual({ number: 1, size: 50, total: 3, count: 1 });
  });

  it("pages", async () => {
    for (let i = 1; i <= 5; i++) {
      await readingPut(
        req("PUT", `/api/v1/me/readings/2026-12-0${i}`, { body: { title: `d${i}` } }),
        day(`2026-12-0${i}`),
      );
    }
    const page = await json(
      await readingsList(req("GET", "/api/v1/me/readings?page=2&pageSize=2")),
    );
    expect(page.items.map((r: { title: string }) => r.title)).toEqual(["d3", "d2"]);
    expect(page.page).toEqual({ number: 2, size: 2, total: 5, count: 3 });
    const huge = await json(await readingsList(req("GET", "/api/v1/me/readings?pageSize=9999")));
    expect(huge.page.size).toBe(100);
  });
});
