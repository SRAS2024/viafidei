/**
 * What every call for the member shares (src/api/allPages.ts, src/api/errors.ts): a list is read
 * whole, whichever it is, and a call that did not work is told apart in one way.
 */
import { AccountApi } from "@/api/account";
import { allPages } from "@/api/allPages";
import { ApiError, failureOf, isAgreementHold, type CallFailure } from "@/api/errors";
import { GoalsApi } from "@/api/goals";
import { JournalApi } from "@/api/journal";
import { MilestonesApi } from "@/api/milestones";

type Answer = { items?: unknown; page?: { count?: number } } | null;
const server = (answer: (page: number) => Answer) => {
  const send = jest.fn(async (_method: string, path: string) =>
    answer(Number(new URLSearchParams(path.split("?")[1]).get("page"))),
  );
  return { send: send as never, asked: () => send.mock.calls.map(([, path]) => path) };
};
const rows = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `r${from + i}` }));

describe("a member's list", () => {
  it("is read to the last page that the server counts, after a query of its own too", async () => {
    const s = server((page) => ({ items: rows(page * 100, 100), page: { count: 3 } }));
    expect(await allPages(s, "/me/x")).toHaveLength(300);
    expect(s.asked()).toEqual([1, 2, 3].map((p) => `/me/x?page=${p}&pageSize=100`));
    const q = server(() => ({ items: rows(0, 2), page: { count: 1 } }));
    expect(await allPages(q, "/me/x?list=a")).toHaveLength(2);
    expect(q.asked()).toEqual(["/me/x?list=a&page=1&pageSize=100"]);
  });

  it("has no longest: 12,345 rows are read, not the first 10,000", async () => {
    const s = server((page) => ({
      items: rows(page * 100, page < 124 ? 100 : 45),
      page: { count: 124 },
    }));
    expect(await allPages(s, "/me/x")).toHaveLength(12_345);
  });

  it("without a count, it is read until a page is not full", async () => {
    const s = server((page) => ({ items: page < 3 ? rows(page * 100, 100) : rows(0, 7) }));
    expect(await allPages(s, "/me/x")).toHaveLength(207);
    expect(s.asked()).toHaveLength(3);
  });

  it("a row that a new one moved to the next page is kept once, in its first place", async () => {
    const s = server((page) => ({
      items: page === 1 ? [{ id: "a" }, { id: "b" }] : [{ id: "b" }, { id: "c" }],
      page: { count: 2 },
    }));
    expect(await allPages(s, "/me/x")).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
    // Rows without an id of their own (a favorite is named by its item) all stay.
    const named = server(() => ({ items: [{ item: "a" }, { item: "a" }], page: { count: 1 } }));
    expect(await allPages(named, "/me/x")).toHaveLength(2);
  });

  it("never asks without end, whatever the server counts", async () => {
    const empty = server(() => ({ items: [], page: { count: 1_000_000 } }));
    expect(await allPages(empty, "/me/x")).toEqual([]);
    expect(empty.asked()).toHaveLength(1);
    const endless = server(() => ({ items: rows(0, 100), page: { count: 1_000_000 } }));
    expect(await allPages(endless, "/me/x")).toHaveLength(100);
    expect(endless.asked()).toHaveLength(2);
  });

  it.each([
    ["goals", (s: never) => new GoalsApi(s).list("current")],
    ["milestones", (s: never) => new MilestonesApi(s).list()],
    ["journals", (s: never) => new JournalApi(s).list()],
    ["favorites", (s: never) => new AccountApi(s, {} as never).favorites()],
    ["saved readings", (s: never) => new AccountApi(s, {} as never).savedReadings()],
  ])("%s: an answer that is no list never empties what is on the phone", async (_name, list) => {
    for (const answer of [null, {}, { items: "none" }]) {
      await expect(list(server(() => answer as Answer) as never)).rejects.toMatchObject({
        status: 500,
      });
    }
  });
});

describe("why a call did not work", () => {
  const held = new ApiError("forbidden", 403, { reason: "agreement_required" });
  it.each<[unknown, CallFailure]>([
    [new ApiError("offline", 0), "offline"],
    [held, "agreement"],
    [new ApiError("forbidden", 403), "server"],
    [new ApiError("rate_limited", 429), "rate_limited"],
    [new ApiError("invalid_request", 400), "invalid"],
    [new ApiError("invalid_request", 413), "invalid"],
    [new ApiError("conflict", 409), "server"],
    [new ApiError("unauthorized", 401), "server"],
    [new ApiError("server_error", 500), "server"],
    [new ApiError("unavailable", 503), "server"],
    [new TypeError("no send"), "server"],
    [undefined, "server"],
  ])("%s: %s", (error, failure) => {
    expect(failureOf(error, "missing")).toBe(failure);
    expect(failureOf(error, "unavailable")).toBe(failure);
  });

  it("a 404 is what the address makes of it", () => {
    const gone = new ApiError("not_found", 404);
    expect(failureOf(gone, "missing")).toBe("missing");
    expect(failureOf(gone, "unavailable")).toBe("unavailable");
  });

  it("only the server's own word is a hold for the Terms & Conditions", () => {
    expect(isAgreementHold(held)).toBe(true);
    expect(isAgreementHold(new ApiError("forbidden", 403))).toBe(false);
    expect(isAgreementHold(new ApiError("conflict", 409, { reason: "agreement_required" }))).toBe(
      false,
    );
    expect(isAgreementHold(new Error("agreement_required"))).toBe(false);
  });
});
