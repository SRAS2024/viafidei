/**
 * The administrator's one email on a day with a hundred new accounts, the website's and the
 * apps' together (src/lib/auth/new-accounts.ts), and the server's hourly look whether it went
 * out (new-accounts-timer.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";
import { rateLimitTable, rateLimitTableDown } from "../helpers/rate-limit-table";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

const report = vi.fn();
vi.mock("@/lib/security/security-events", () => ({
  reportSuspiciousActivity: (...args: unknown[]) => report(...args),
}));

import { countNewAccount, warnIfNotYetTold } from "@/lib/auth/new-accounts";
import { NEW_ACCOUNTS_CHECK_INTERVAL_MS } from "@/lib/auth/new-accounts-timer";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";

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
    // "At least": sent again hours later (warnIfNotYetTold), it is still true.
    expect(summary).toContain("At least 100 new accounts were made within 24 hours");
    expect(summary).toContain("on the website and in the apps together");
    expect(summary).toMatch(/good day .* or it may be a bot/);
    expect(recommendedAction).toContain("Nobody was blocked");
    expect(recommendedAction).toContain("/admin/accounts");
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

  it("does not keep the new member waiting for the administrator's email", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    report.mockReturnValue(new Promise(() => {}));
    await expect(countNewAccount()).resolves.toBeUndefined();
    expect(report).toHaveBeenCalledTimes(1);
  });
});

// The hundredth account of a day is also its hundredth email, which is where an email
// service's own daily limit may refuse the next one. The warning was then lost for the day:
// every later account passed by, and nobody had been told.
describe("warnIfNotYetTold", () => {
  /** The reporter as it is: an email takes the day's one, and a failed send gives it back. */
  function emailService(works: () => boolean) {
    const sent: string[] = [];
    report.mockImplementation(async (event: Warning) => {
      const { key, policy } = event.emailAllowance;
      const taken = await rateLimit(key, RATE_POLICIES[policy as "newAccountsAlarmEmails"]);
      if (!taken.ok) return;
      if (works()) {
        sent.push(event.summary);
        return;
      }
      const { releaseRateLimit } = await import("@/lib/security/rate-limit");
      await releaseRateLimit(key);
    });
    return sent;
  }

  it("says nothing on an ordinary day", async () => {
    rateLimitTable(prismaMock);
    await warnIfNotYetTold();
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    await warnIfNotYetTold();
    expect(report).not.toHaveBeenCalled();
  });

  it("sends the warning that failed, once, with no further account needed", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    let up = false;
    const sent = emailService(() => up);
    await countNewAccount();
    // The failed send has given its allowance back.
    await vi.waitFor(() => expect(prismaMock.rateLimitBucket.updateMany).toHaveBeenCalledTimes(1));
    await warnIfNotYetTold();
    expect(report).toHaveBeenCalledTimes(2);
    expect(sent).toEqual([]);
    up = true;
    await warnIfNotYetTold();
    expect(sent).toHaveLength(1);
    for (let hour = 0; hour < 20; hour += 1) await warnIfNotYetTold();
    expect(sent).toHaveLength(1);
    expect(report).toHaveBeenCalledTimes(3);
  });

  it("sends nothing more on a day whose warning went out", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED - 1 });
    const sent = emailService(() => true);
    await countNewAccount();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await warnIfNotYetTold();
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("never throws, whatever fails", async () => {
    rateLimitTable(prismaMock, { [DAY_KEY]: HUNDRED });
    report.mockRejectedValue(new Error("no warnings today"));
    await expect(warnIfNotYetTold()).resolves.toBeUndefined();
    rateLimitTableDown(prismaMock);
    await expect(warnIfNotYetTold()).resolves.toBeUndefined();
  });
});

describe("the hourly look", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("asks once an hour, from a server that is running, and only once started", async () => {
    expect(NEW_ACCOUNTS_CHECK_INTERVAL_MS).toBe(60 * 60_000);
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    const look = vi.fn().mockResolvedValue(undefined);
    vi.doMock("@/lib/auth/new-accounts", () => ({ warnIfNotYetTold: look }));
    vi.useFakeTimers();
    const { startNewAccountsTimer } = await import("@/lib/auth/new-accounts-timer");
    startNewAccountsTimer();
    startNewAccountsTimer();
    await vi.advanceTimersByTimeAsync(NEW_ACCOUNTS_CHECK_INTERVAL_MS - 1);
    expect(look).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await vi.waitFor(() => expect(look).toHaveBeenCalledTimes(1));
    look.mockRejectedValueOnce(new Error("the module could not load"));
    await vi.advanceTimersByTimeAsync(2 * NEW_ACCOUNTS_CHECK_INTERVAL_MS);
    await vi.waitFor(() => expect(look).toHaveBeenCalledTimes(3));
    vi.doUnmock("@/lib/auth/new-accounts");
  });

  it("is started with the server's other timers", () => {
    const startup = readFileSync(path.resolve(__dirname, "../../src/instrumentation.ts"), "utf8");
    expect(startup).toContain('await import("./lib/auth/new-accounts-timer")');
    expect(startup).toMatch(/^\s*startNewAccountsTimer\(\);$/m);
  });
});
