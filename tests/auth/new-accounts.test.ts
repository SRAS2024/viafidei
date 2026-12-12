/**
 * The administrator's one email on a day with a hundred new accounts, the website's and the
 * apps' together (src/lib/auth/new-accounts.ts).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";
import { rateLimitTable, rateLimitTableDown } from "../helpers/rate-limit-table";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

const report = vi.fn();
vi.mock("@/lib/security/security-events", () => ({
  reportSuspiciousActivity: (...args: unknown[]) => report(...args),
}));

import { countNewAccount } from "@/lib/auth/new-accounts";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const DAY_KEY = "new-accounts-day";
const HUNDRED = RATE_POLICIES.newAccountsAlarm.max;

type Warning = {
  kind: string;
  summary: string;
  recommendedAction: string;
  emailAllowance: { key: string; policy: string };
};
const warning = () => report.mock.calls[0]![0] as Warning;

beforeEach(() => {
  resetPrismaMock();
  report.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("countNewAccount", () => {
  it("warns at the hundredth account of the day, once, however many follow", async () => {
    expect(HUNDRED).toBe(100);
    const table = rateLimitTable(prismaMock);
    for (let made = 1; made < HUNDRED; made += 1) await countNewAccount();
    expect(report).not.toHaveBeenCalled();
    await countNewAccount();
    expect(report).toHaveBeenCalledTimes(1);
    for (let more = 0; more < 150; more += 1) await countNewAccount();
    expect(report).toHaveBeenCalledTimes(1);
    expect(table.count(DAY_KEY)).toBe(250);
  });

  it("warns once when several accounts cross the hundredth together", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 2 });
    await Promise.all(Array.from({ length: 5 }, () => countNewAccount()));
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("says how many, that it may be good news or a bot, what to look at, and that nobody is blocked", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    await countNewAccount();
    const { kind, summary, recommendedAction } = warning();
    expect(kind).toBe("many_new_accounts_in_a_day");
    expect(summary).toContain("100 new accounts were made within 24 hours");
    expect(summary).toContain("on the website and in the apps together");
    expect(summary).toMatch(/good day .* or it may be a bot/);
    expect(recommendedAction).toContain("Nobody was blocked");
    expect(recommendedAction).toContain("/admin/users");
    expect(recommendedAction).toContain("request logs");
    // Nothing of any member: no address, no connection, no id.
    expect(Object.keys(report.mock.calls[0]![0] as object).sort()).toEqual([
      "attemptedAction",
      "emailAllowance",
      "kind",
      "recommendedAction",
      "summary",
    ]);
  });

  it("emails at most once a day, and a day's allowance is that day's alone", async () => {
    expect(RATE_POLICIES.newAccountsAlarmEmails).toEqual({ windowMs: 24 * 60 * 60_000, max: 1 });
    vi.useFakeTimers({ now: new Date("2026-12-13T09:00:00Z"), toFake: ["Date"] });
    try {
      const keyWhenDayEnds = async (endsIn: number) => {
        rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 }, { [DAY_KEY]: endsIn });
        report.mockClear();
        await countNewAccount();
        return warning().emailAllowance;
      };
      const today = await keyWhenDayEnds(60_000);
      expect(today.policy).toBe("newAccountsAlarmEmails");
      expect(today.key).toMatch(/^security-alerts:new-accounts:\d+$/);
      // The same day asks for the same one email; the next day has its own, however late
      // yesterday's was sent.
      expect((await keyWhenDayEnds(60_000)).key).toBe(today.key);
      expect((await keyWhenDayEnds(24 * 60 * 60_000)).key).not.toBe(today.key);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never stands in a sign-up's way, whatever fails", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    report.mockRejectedValue(new Error("the email service is down"));
    await expect(countNewAccount()).resolves.toBeUndefined();
    expect(report).toHaveBeenCalledTimes(1);

    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    report.mockImplementation(() => {
      throw new Error("no warnings today");
    });
    await expect(countNewAccount()).resolves.toBeUndefined();

    rateLimitTableDown(prismaMock);
    await expect(countNewAccount()).resolves.toBeUndefined();
  });
});
