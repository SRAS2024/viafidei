/** What many people ask for at the same moment is made once, and kept a moment for the next. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { memoClear } from "@/lib/cache/memo";
import { shared, sharedStats, SHARED_BYTES } from "@/lib/cache/shared";

const START = new Date("2026-12-13T10:00:00Z").getTime();
const text = { seconds: 60, bytesOf: (value: string) => value.length };
let names = 0;
const key = () => `test ${(names += 1)}`;

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: START }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("shared", () => {
  it("is made once for all who ask while it is being made", async () => {
    let finish = (_: string) => {};
    const make = vi.fn(() => new Promise<string>((done) => (finish = done)));
    const name = key();
    const asked = Array.from({ length: 300 }, () => shared(name, text, make));
    await Promise.resolve();
    finish("the page");
    expect(new Set(await Promise.all(asked))).toEqual(new Set(["the page"]));
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("is kept for its seconds and made again after them", async () => {
    const make = vi.fn(async () => "the page");
    const name = key();
    await shared(name, text, make);
    vi.setSystemTime(START + 59_000);
    await shared(name, text, make);
    expect(make).toHaveBeenCalledTimes(1);
    vi.setSystemTime(START + 60_000);
    await shared(name, text, make);
    expect(make).toHaveBeenCalledTimes(2);
  });

  it("is made again after a publish, also when it was being made during it", async () => {
    const name = key();
    let finish = (_: string) => {};
    const before = shared(name, text, () => new Promise<string>((done) => (finish = done)));
    memoClear();
    const after = shared(name, text, async () => "the new words");
    finish("the old words");
    expect(await before).toBe("the old words");
    expect(await after).toBe("the new words");
    expect(await shared(name, text, async () => "made again")).toBe("the new words");
    memoClear("published:PRAYER");
    expect(await shared(name, text, async () => "made again")).toBe("made again");
  });

  it("does not keep a refusal or an error", async () => {
    const name = key();
    await expect(
      shared(name, text, async () => {
        throw new Error("not found");
      }),
    ).rejects.toThrow("not found");
    expect(await shared(name, text, async () => "published since")).toBe("published since");
  });

  it("holds no more than its memory, the one unused longest going first", async () => {
    const megabyte = "x".repeat(1024 * 1024);
    const first = key();
    const second = key();
    const make = vi.fn(async () => megabyte);
    await shared(first, text, make);
    await shared(second, text, make);
    for (let i = 0; i < 28; i += 1) await shared(key(), text, async () => megabyte);
    await shared(first, text, make);
    for (let i = 0; i < 4; i += 1) await shared(key(), text, async () => megabyte);
    expect(sharedStats().bytes).toBeLessThanOrEqual(SHARED_BYTES);
    expect(make).toHaveBeenCalledTimes(2);
    await shared(first, text, make);
    expect(make).toHaveBeenCalledTimes(2);
    await shared(second, text, make);
    expect(make).toHaveBeenCalledTimes(3);
  });

  it("gives what is too large to keep, and does not keep it", async () => {
    const name = key();
    const before = sharedStats();
    const large = "x".repeat(3 * 1024 * 1024);
    expect(await shared(name, text, async () => large)).toHaveLength(large.length);
    expect(sharedStats()).toEqual(before);
  });

  it("lets nobody wait for one who still waits for a turn", async () => {
    const name = key();
    let turn = () => {};
    const held = shared(
      name,
      {
        ...text,
        inTurn: async (work) => {
          await new Promise<void>((go) => (turn = go));
          return work();
        },
      },
      async () => "made by the one who waited",
    );
    const other = vi.fn(async () => "made by another");
    expect(await shared(name, text, other)).toBe("made by another");
    turn();
    // And the one who waited takes what has been made meanwhile.
    expect(await held).toBe("made by another");
  });

  it("can be turned off", async () => {
    vi.stubEnv("SITE_MEMO_DISABLED", "1");
    const make = vi.fn(async () => "the page");
    const name = key();
    await shared(name, text, make);
    await shared(name, text, make);
    expect(make).toHaveBeenCalledTimes(2);
  });
});
