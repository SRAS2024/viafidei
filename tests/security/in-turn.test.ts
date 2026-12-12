/** One caller's many reads are worked on a few at a time, and never hold up everybody else. */
import { describe, expect, it } from "vitest";

import { AT_ONCE, inTurn, linesOpen } from "@/lib/security/in-turn";

const later = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

describe("inTurn", () => {
  it("works on a few of one caller's reads at a time, in the order they came", async () => {
    let working = 0;
    let most = 0;
    const begun: number[] = [];
    await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        inTurn("a hall", async () => {
          begun.push(i);
          working += 1;
          most = Math.max(most, working);
          await later(3);
          working -= 1;
        }),
      ),
    );
    expect(most).toBe(AT_ONCE);
    expect(begun).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(linesOpen()).toBe(0);
  });

  it("gives everybody else their turn between two of them, when each is done without a pause", async () => {
    // A page put together from memory holds the processor and never waits for anything.
    let done = 0;
    const script = Array.from({ length: 200 }, () =>
      inTurn("a program", async () => {
        done += 1;
      }),
    );
    const doneBefore = await new Promise<number>((answered) => {
      setImmediate(() => inTurn("a person", async () => answered(done)));
    });
    expect(doneBefore).toBeLessThanOrEqual(3);
    await Promise.all(script);
    expect(done).toBe(200);
  });

  it("goes on after one that fails, and hands its error to the one who asked", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        inTurn("errors", async () => {
          await later(1);
          if (i % 2 === 0) throw new Error(`read ${i}`);
          return i;
        }),
      ),
    );
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(10);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(10);
    await later(5);
    expect(linesOpen()).toBe(0);
  });
});
