/**
 * Saving a journal entry. A rejected save used to answer with a plain redirect to the
 * journal: the form closed, the words were gone and nothing was said. The form now saves
 * by fetch and these answers are what it reads, so each failure has to be told apart and
 * nothing may turn an entry within its limits away.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const requireUserMock = vi.fn();
const rateLimitMock = vi.fn();
const createJournalEntryMock = vi.fn();
const createJournalEntryOnceMock = vi.fn();
const listJournalEntriesMock = vi.fn();
const setJournalFavoriteMock = vi.fn();
const updateJournalEntryMock = vi.fn();
const deleteJournalEntryMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  requireUser: () => requireUserMock(),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => rateLimitMock(...args),
  RATE_POLICIES: { userWrite: { windowMs: 60_000, max: 30 } },
}));
vi.mock("@/lib/legal/acceptance", () => ({
  agreementStatusFor: async () => ({ required: false }),
}));
vi.mock("@/lib/data/journal", () => ({
  countJournalEntries: vi.fn(async () => 2),
  listJournalEntries: (...args: unknown[]) => listJournalEntriesMock(...args),
  setJournalFavorite: (...args: unknown[]) => setJournalFavoriteMock(...args),
  createJournalEntry: (...args: unknown[]) => createJournalEntryMock(...args),
  createJournalEntryOnce: (...args: unknown[]) => createJournalEntryOnceMock(...args),
  getJournalEntry: vi.fn(),
  updateJournalEntry: (...args: unknown[]) => updateJournalEntryMock(...args),
  deleteJournalEntry: (...args: unknown[]) => deleteJournalEntryMock(...args),
}));

import { AccountGoneError } from "@/lib/db/member";
import { GET, POST } from "@/app/api/journal/route";
import { PATCH } from "@/app/api/journal/[id]/route";
import { POST as DELETE_ENTRY } from "@/app/api/journal/[id]/delete/route";
import { POST as FAVORITE } from "@/app/api/journal/[id]/favorite/route";
import {
  JOURNAL_BODY_MAX,
  JOURNAL_FORM_LIMIT_BYTES,
  JOURNAL_TITLE_MAX,
} from "@/app/profile/journal/limits";

function jsonRequest(body: unknown): NextRequest {
  return new Request("http://localhost/api/journal", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

/** As a browser posts a form: its length is said before it. */
function formRequest(fields: Record<string, string>): NextRequest {
  const body = new URLSearchParams(fields).toString();
  return new Request("http://localhost/api/journal", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "content-length": String(body.length),
    },
    body,
  }) as unknown as NextRequest;
}

function patchRequest(body: unknown): NextRequest {
  return new Request("http://localhost/api/journal/e1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

const params = { params: Promise.resolve({ id: "e1" }) };

beforeEach(() => {
  requireUserMock.mockReset().mockResolvedValue({ id: "u1" });
  rateLimitMock.mockReset().mockResolvedValue({ ok: true });
  createJournalEntryMock.mockReset().mockResolvedValue({ id: "e1" });
  createJournalEntryOnceMock
    .mockReset()
    .mockResolvedValue({ ok: true, entry: { id: "e1" }, created: true });
  updateJournalEntryMock.mockReset().mockResolvedValue({ ok: true, entry: { id: "e1" } });
});

describe("GET /api/journal", () => {
  const list = (query: string) =>
    GET(new Request(`http://localhost/api/journal${query}`) as unknown as NextRequest);

  it("lists the entries in the order asked for, and says where the rest begins", async () => {
    listJournalEntriesMock.mockResolvedValue({ entries: [{ id: "long" }], nextSkip: 1 });
    const newest = await list("?sort=newest&goalId=g1&take=200");
    expect(await newest.json()).toEqual({
      ok: true,
      entries: [{ id: "long" }],
      nextSkip: 1,
      total: 2,
      sort: "newest",
      take: 200,
      skip: 0,
    });
    const page = { take: 200, skip: 0, favoritesOnly: false };
    expect(listJournalEntriesMock).toHaveBeenCalledExactlyOnceWith("u1", {
      sort: "newest",
      goalId: "g1",
      ...page,
    });
    listJournalEntriesMock.mockResolvedValue({ entries: [], nextSkip: null });
    expect(await (await list("")).json()).toMatchObject({ sort: "updated", nextSkip: null });
  });

  it("reads a page number no list has as a page past the end, not as a fault", async () => {
    listJournalEntriesMock.mockReset().mockResolvedValue({ entries: [], nextSkip: null });
    for (const [query, take, skip] of [
      ["?skip=1e30", 50, 1_000_000],
      ["?skip=Infinity&take=Infinity", 200, 1_000_000],
      ["?skip=2.5&take=3.9", 3, 2],
      ["?skip=-5&take=-5", 1, 0],
      ["?skip=many&take=many", 50, 0],
    ] as const) {
      const res = await list(query);
      expect(res.status, query).toBe(200);
      expect(await res.json()).toMatchObject({ entries: [], take, skip });
      expect(listJournalEntriesMock.mock.lastCall![1]).toMatchObject({ take, skip });
    }
  });
});

describe("POST /api/journal, as the form sends it", () => {
  it("saves an entry", async () => {
    const res = await POST(jsonRequest({ title: "T", body: "B" }));
    expect(res.status).toBe(200);
    expect(createJournalEntryOnceMock).toHaveBeenCalledWith({
      userId: "u1",
      title: "T",
      body: "B",
    });
  });

  it("passes on the id made for these words, so that a save sent again is saved once", async () => {
    const id = "c0123456789abcdef0123456789abcdef";
    const words = { title: "T", body: "B", goalId: "g1" };
    const res = await POST(jsonRequest({ id, ...words }));
    expect(await res.json()).toMatchObject({ ok: true, entry: { id: "e1" } });
    expect(createJournalEntryOnceMock).toHaveBeenCalledWith({ userId: "u1", id, ...words });

    createJournalEntryOnceMock.mockResolvedValue({ ok: false, reason: "id_taken" });
    expect((await POST(jsonRequest({ id, ...words }))).status).toBe(409);
    expect((await POST(jsonRequest({ id: "no id", ...words }))).status).toBe(400);
    expect(createJournalEntryOnceMock).toHaveBeenCalledTimes(2);
  });

  it("keeps the writer's own day, which the server cannot tell", async () => {
    const words = { title: "T", body: "B" };
    expect((await POST(jsonRequest({ ...words, date: "2026-12-11" }))).status).toBe(200);
    expect(createJournalEntryOnceMock).toHaveBeenCalledExactlyOnceWith({
      userId: "u1",
      ...words,
      entryDate: new Date("2026-12-11T00:00:00.000Z"),
    });
    for (const date of ["2026-02-30", "1969-12-31", "2100-01-01", "today", 20261211]) {
      expect((await POST(jsonRequest({ ...words, date }))).status).toBe(400);
    }
    expect(createJournalEntryOnceMock).toHaveBeenCalledTimes(1);
  });

  it("asks for a title that shows", async () => {
    for (const nothing of ["", "  ", "\u200b", "\u2800\n"]) {
      expect((await POST(jsonRequest({ title: nothing, body: "B" }))).status).toBe(400);
    }
    expect(createJournalEntryOnceMock).not.toHaveBeenCalled();
  });

  it("keeps the words of an entry that is its title alone as a new one", async () => {
    const res = await POST(jsonRequest({ title: "T", body: "", date: "2026-12-11" }));
    expect(res.status).toBe(200);
    expect(createJournalEntryOnceMock).toHaveBeenCalledWith({
      userId: "u1",
      title: "T",
      body: "",
      entryDate: new Date("2026-12-11T00:00:00.000Z"),
    });
  });

  it("tells a signed-out reader apart, and one whose account has just been deleted", async () => {
    requireUserMock.mockResolvedValue(null);
    expect((await POST(jsonRequest({ title: "T", body: "B" }))).status).toBe(401);
    expect(createJournalEntryOnceMock).not.toHaveBeenCalled();

    requireUserMock.mockResolvedValue({ id: "u1" });
    createJournalEntryOnceMock.mockRejectedValue(new AccountGoneError());
    const gone = await POST(jsonRequest({ title: "T", body: "B" }));
    expect([gone.status, (await gone.json()).error]).toEqual([401, "unauthorized"]);
  });

  it("tells a rate limit apart", async () => {
    rateLimitMock.mockResolvedValue({ ok: false });
    expect((await POST(jsonRequest({ title: "T", body: "B" }))).status).toBe(429);
    expect(createJournalEntryOnceMock).not.toHaveBeenCalled();
  });

  it("refuses an over-long field rather than cutting it", async () => {
    const longBody = await POST(
      jsonRequest({ title: "T", body: "x".repeat(JOURNAL_BODY_MAX + 1) }),
    );
    expect(longBody.status).toBe(400);
    const longTitle = await POST(
      jsonRequest({ title: "t".repeat(JOURNAL_TITLE_MAX + 1), body: "B" }),
    );
    expect(longTitle.status).toBe(400);
    expect(createJournalEntryOnceMock).not.toHaveBeenCalled();
  });

  it("answers a failed write with an error the form can read", async () => {
    createJournalEntryOnceMock.mockRejectedValue(new Error("connection lost"));
    const res = await POST(jsonRequest({ title: "T", body: "B" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, error: "server_error" });
  });

  // The database refuses a NUL, and half of an emoji. Pasted in where no reader can see the
  // trouble, either would turn away every save of the entry, however often they tried again.
  it("saves an entry with a NUL in it, without the NUL", async () => {
    const res = await POST(jsonRequest({ title: "A\0 title", body: "Some\0 words" }));
    expect(res.status).toBe(200);
    expect(createJournalEntryOnceMock).toHaveBeenCalledWith({
      userId: "u1",
      title: "A title",
      body: "Some words",
    });
  });

  it("saves an entry with half of an emoji in it, marking where it was", async () => {
    const res = await POST(jsonRequest({ title: "A\ud83d title", body: "Some\ude00 😀 words" }));
    expect(res.status).toBe(200);
    expect(createJournalEntryOnceMock).toHaveBeenCalledWith({
      userId: "u1",
      title: "A\ufffd title",
      body: "Some\ufffd 😀 words",
    });
  });

  // JSON writes a newline as two bytes, a CJK character as three and a control character
  // as six. None of that may turn away an entry within its limits.
  it.each([
    ["a word and newlines", `A${"\n".repeat(JOURNAL_BODY_MAX - 1)}`],
    ["three-byte characters", "祈".repeat(JOURNAL_BODY_MAX)],
    ["a word and control characters", `A${"\u0001".repeat(JOURNAL_BODY_MAX - 1)}`],
  ])("takes an entry of exactly the limit made of %s", async (_label, body) => {
    const res = await POST(jsonRequest({ title: "祈".repeat(JOURNAL_TITLE_MAX), body }));
    expect(res.status).toBe(200);
    expect(createJournalEntryOnceMock).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/journal, as a plain form post", () => {
  it("stores plain newlines, so the entry is the length the reader counted", async () => {
    const body = `${"x".repeat(JOURNAL_BODY_MAX - 2)}\r\n\r\n`;
    const res = await POST(formRequest({ title: "T", body }));
    expect(res.headers.get("location")).toMatch(/\/profile\/journal$/);
    const saved = createJournalEntryMock.mock.calls[0]![0] as { body: string };
    expect(saved.body).not.toContain("\r");
    expect(saved.body).toHaveLength(JOURNAL_BODY_MAX);
  });

  it("saves the longest entry there may be, of letters a form writes with nine bytes", async () => {
    const entry = {
      title: "기".repeat(JOURNAL_TITLE_MAX),
      body: "기도".repeat(JOURNAL_BODY_MAX / 2),
    };
    const request = formRequest(entry);
    expect(new URLSearchParams(entry).toString().length).toBeGreaterThan(900_000);
    expect((await POST(request)).headers.get("location")).toMatch(/\/profile\/journal$/);
    expect(createJournalEntryMock).toHaveBeenCalledWith(expect.objectContaining(entry));
  });

  it("does not read what no entry can be", async () => {
    const request = new Request("http://localhost/api/journal", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "content-length": String(JOURNAL_FORM_LIMIT_BYTES + 1),
      },
      body: "title=T&body=B",
    }) as unknown as NextRequest;
    const res = await POST(request);
    expect(res.headers.get("location")).toContain("/profile/journal?error=not_saved");
    expect(createJournalEntryMock).not.toHaveBeenCalled();
  });

  it.each([
    ["an over-long body", { title: "T", body: "x".repeat(JOURNAL_BODY_MAX + 1) }],
    ["an over-long title", { title: "t".repeat(JOURNAL_TITLE_MAX + 1), body: "B" }],
    ["an empty body", { title: "T", body: "" }],
  ])("says so when it refuses %s", async (_label, fields) => {
    const res = await POST(formRequest(fields));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("/profile/journal?error=not_saved");
    expect(createJournalEntryMock).not.toHaveBeenCalled();
  });

  it("says so when it is rate limited", async () => {
    rateLimitMock.mockResolvedValue({ ok: false });
    const res = await POST(formRequest({ title: "T", body: "B" }));
    expect(res.headers.get("location")).toContain("/profile/journal?error=not_saved");
  });

  it("says so when the write fails", async () => {
    createJournalEntryMock.mockRejectedValue(new Error("connection lost"));
    const res = await POST(formRequest({ title: "T", body: "B" }));
    expect(res.headers.get("location")).toContain("/profile/journal?error=not_saved");
  });

  it("sends a signed-out reader to log in and back, and one whose account is gone", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await POST(formRequest({ title: "T", body: "B" }));
    expect(res.headers.get("location")).toContain("/login?next=/profile/journal");

    requireUserMock.mockResolvedValue({ id: "u1" });
    createJournalEntryMock.mockRejectedValue(new AccountGoneError());
    const gone = await POST(formRequest({ title: "T", body: "B" }));
    expect(gone.status).toBe(303);
    expect(gone.headers.get("location")).toContain("/login?next=/profile/journal");
  });
});

describe("PATCH /api/journal/[id]", () => {
  it("saves an edit with a NUL or half of an emoji in it", async () => {
    const res = await PATCH(patchRequest({ title: "A\0 title", body: "Some\ud83d words" }), params);
    expect(res.status).toBe(200);
    expect(updateJournalEntryMock).toHaveBeenCalledWith(
      "e1",
      "u1",
      { title: "A title", body: "Some\ufffd words" },
      undefined,
    );
  });

  it("says which version the change was made on, and shows a newer one it was refused for", async () => {
    const entry = { id: "e1", title: "T", body: "Newer", updatedAt: "2026-12-12T10:00:00.000Z" };
    updateJournalEntryMock.mockResolvedValue({ ok: false, reason: "changed_elsewhere", entry });
    const res = await PATCH(
      patchRequest({ body: "Mine", baseUpdatedAt: "2026-12-12T09:00:00.000Z" }),
      params,
    );
    expect(updateJournalEntryMock).toHaveBeenCalledExactlyOnceWith(
      "e1",
      "u1",
      { body: "Mine" },
      new Date("2026-12-12T09:00:00.000Z"),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      ok: false,
      error: "conflict",
      message: "changed_elsewhere",
      details: { entry },
    });
    expect((await PATCH(patchRequest({ body: "B", baseUpdatedAt: "now" }), params)).status).toBe(
      400,
    );
  });

  it.each([
    ["not_found", 404],
    ["forbidden", 403],
  ])("tells an entry that is %s apart", async (reason, status) => {
    updateJournalEntryMock.mockResolvedValue({ ok: false, reason });
    setJournalFavoriteMock.mockResolvedValue({ ok: false, reason });
    for (const res of [
      await PATCH(patchRequest({ body: "B" }), params),
      await FAVORITE(jsonRequest({ isFavorite: true }), params),
    ]) {
      expect([res.status, (await res.json()).error]).toEqual([status, reason]);
    }
  });

  it("tells a reader whose account has just been deleted", async () => {
    updateJournalEntryMock.mockRejectedValue(new AccountGoneError());
    setJournalFavoriteMock.mockRejectedValue(new AccountGoneError());
    for (const res of [
      await PATCH(patchRequest({ body: "B" }), params),
      await FAVORITE(jsonRequest({ isFavorite: true }), params),
    ]) {
      expect([res.status, (await res.json()).error]).toEqual([401, "unauthorized"]);
    }
  });

  it("saves plain newlines", async () => {
    const res = await PATCH(patchRequest({ title: "T", body: "one\r\ntwo" }), params);
    expect(res.status).toBe(200);
    expect(updateJournalEntryMock).toHaveBeenCalledWith(
      "e1",
      "u1",
      { title: "T", body: "one\ntwo" },
      undefined,
    );
  });

  it("takes an entry of exactly the limit", async () => {
    const res = await PATCH(patchRequest({ body: "祈".repeat(JOURNAL_BODY_MAX) }), params);
    expect(res.status).toBe(200);
  });

  it("corrects an entry an app kept with its title alone, and leaves it without words", async () => {
    const res = await PATCH(patchRequest({ title: "Corrected", body: "" }), params);
    expect(res.status).toBe(200);
    expect(updateJournalEntryMock).toHaveBeenCalledWith(
      "e1",
      "u1",
      { title: "Corrected", body: "" },
      undefined,
    );
    for (const title of ["", " ", "\u200b"]) {
      expect((await PATCH(patchRequest({ title, body: "B" }), params)).status).toBe(400);
    }
  });

  it("refuses an over-long field rather than cutting it", async () => {
    const res = await PATCH(patchRequest({ body: "x".repeat(JOURNAL_BODY_MAX + 1) }), params);
    expect(res.status).toBe(400);
    expect(updateJournalEntryMock).not.toHaveBeenCalled();
  });

  it("answers a failed write with an error the form can read", async () => {
    updateJournalEntryMock.mockRejectedValue(new Error("connection lost"));
    const res = await PATCH(patchRequest({ body: "B" }), params);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, error: "server_error" });
  });
});

describe("POST /api/journal/[id]/delete", () => {
  const post = (body?: URLSearchParams) =>
    DELETE_ENTRY(
      new Request("http://localhost/api/journal/e1/delete", {
        method: "POST",
        body,
      }) as unknown as NextRequest,
      params,
    );
  /** As the form of a page opened before 12 December 2026 posts it. */
  const goesTo = async (body: URLSearchParams) => {
    const res = await post(body);
    expect(res.status).toBe(303);
    const { pathname, search, origin } = new URL(res.headers.get("location")!);
    return { to: pathname + search, stays: origin === "http://localhost" };
  };

  beforeEach(() => void deleteJournalEntryMock.mockReset().mockResolvedValue({ ok: true }));

  it("tells the page's button, which asks by fetch, that the entry is deleted", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, deleted: true });
    expect(deleteJournalEntryMock).toHaveBeenCalledExactlyOnceWith("e1", "u1");
  });

  it.each([
    ["not_found", 404],
    ["forbidden", 403],
  ])("tells it when the entry is %s", async (reason, status) => {
    deleteJournalEntryMock.mockResolvedValue({ ok: false, reason });
    const res = await post();
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ ok: false, error: reason });
  });

  it("tells it that the reader is signed out, and deletes nothing", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await post();
    expect(res.status).toBe(401);
    expect(deleteJournalEntryMock).not.toHaveBeenCalled();
  });

  it("comes back to the page of entries that the entry was on", async () => {
    const next = "/profile/journal?filter=favorites&page=2";
    expect(await goesTo(new URLSearchParams({ next }))).toEqual({ to: next, stays: true });
    expect(deleteJournalEntryMock).toHaveBeenCalledExactlyOnceWith("e1", "u1");
  });

  it.each([
    ["no page is named", new URLSearchParams()],
    ["another site is named", new URLSearchParams({ next: "//evil.example/profile/journal" })],
  ])("comes back to the first page when %s", async (_label, body) => {
    expect(await goesTo(body)).toEqual({ to: "/profile/journal", stays: true });
    expect(deleteJournalEntryMock).toHaveBeenCalledTimes(1);
  });

  it("deletes nothing for a signed-out reader", async () => {
    requireUserMock.mockResolvedValue(null);
    expect(await goesTo(new URLSearchParams())).toEqual({ to: "/login", stays: true });
    expect(deleteJournalEntryMock).not.toHaveBeenCalled();
  });
});
