import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ChoiceOutcome } from "@/app/liturgical-calendar/save-choice";

/** The bodies the account was sent, in order. */
let sent: Record<string, unknown>[] = [];

async function load() {
  vi.resetModules();
  return (await import("@/app/liturgical-calendar/save-choice")).saveCalendarChoice;
}

beforeEach(() => {
  sent = [];
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("saving the calendar choice to the account", () => {
  it("carries a cancelled request's fields into the next, so none is lost", async () => {
    const save = await load();
    let first = true;
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      if (first) {
        first = false;
        // Still on its way when the next save goes: it is cancelled.
        return new Promise((_, reject) =>
          init.signal?.addEventListener("abort", () => reject(new DOMException("", "AbortError"))),
        );
      }
      return Promise.resolve(new Response("{}", { status: 200 }));
    });
    const results: ChoiceOutcome[] = [];
    save({ church: "maronite" }, (outcome) => results.push(outcome));
    await vi.advanceTimersByTimeAsync(800);
    save({ calendarCountry: "LB" }, (outcome) => results.push(outcome));
    await vi.advanceTimersByTimeAsync(800);
    expect(sent).toEqual([{ church: "maronite" }, { church: "maronite", calendarCountry: "LB" }]);
    expect(results).toEqual(["saved"]);
  });

  it("sends once more after Retry-After when refused for sending too often", async () => {
    const save = await load();
    const statuses = [429, 200];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response("{}", {
        status: statuses.shift()!,
        headers: { "retry-after": "3" },
      });
    });
    const results: ChoiceOutcome[] = [];
    save({ calendarCountry: "IE" }, (outcome) => results.push(outcome));
    await vi.advanceTimersByTimeAsync(800);
    expect(sent).toHaveLength(1);
    expect(results).toEqual([]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(sent).toEqual([{ calendarCountry: "IE" }, { calendarCountry: "IE" }]);
    expect(results).toEqual(["saved"]);
  });

  it("reports a failure when the retry is refused too", async () => {
    const save = await load();
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response("{}", { status: 429, headers: { "retry-after": "1" } });
    });
    const results: ChoiceOutcome[] = [];
    save({ church: "melkite" }, (outcome) => results.push(outcome));
    await vi.advanceTimersByTimeAsync(800);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toHaveLength(2);
    expect(results).toEqual(["failed"]);
  });

  // Trying again can never work then, so it is told apart from a failure.
  it("says when the member is logged in here no more", async () => {
    const save = await load();
    vi.stubGlobal("fetch", async () =>
      Response.json({ ok: false, error: "unauthorized" }, { status: 401 }),
    );
    const results: ChoiceOutcome[] = [];
    save({ church: "melkite" }, (outcome) => results.push(outcome));
    await vi.advanceTimersByTimeAsync(800);
    expect(results).toEqual(["logged_out"]);
  });
});
