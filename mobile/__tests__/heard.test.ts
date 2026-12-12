/**
 * When what the app has said will have been heard (src/a11y/heard.ts): what comes over a page by
 * itself, as the page that asks to agree to the Terms does, waits for it, so it cuts nothing off.
 */
import { AccessibilityInfo } from "react-native";

import { announce } from "@/a11y";
import { whenHeard } from "@/a11y/heard";
import { forgetTheVoice } from "@/a11y/voice";

const WORDS = "You're offline. Connect to the internet and try again.";

beforeEach(() => {
  jest.useFakeTimers();
  forgetTheVoice();
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** How long it is, to a tenth of a second, until everything is heard. */
async function heardAfter(): Promise<number> {
  let over = false;
  void whenHeard().then(() => {
    over = true;
  });
  for (let ms = 0; ; ms += 100) {
    await jest.advanceTimersByTimeAsync(0);
    if (over) return ms;
    if (ms > 60_000) throw new Error("never");
    await jest.advanceTimersByTimeAsync(100);
  }
}

it("at once while nothing is being said, also long after something was", async () => {
  expect(await heardAfter()).toBe(0);
  announce(WORDS);
  await jest.advanceTimersByTimeAsync(20_000);
  expect(await heardAfter()).toBe(0);
});

it("as long as the sentence is, and the one behind it", async () => {
  announce(WORDS);
  await jest.advanceTimersByTimeAsync(1);
  const one = await heardAfter();
  expect(one).toBeGreaterThan(3000);
  expect(one).toBeLessThan(5000);
  announce(WORDS);
  announce(WORDS);
  await jest.advanceTimersByTimeAsync(1);
  expect(await heardAfter()).toBeGreaterThan(2 * one - 300);
});

it("also what is said while it is waited for", async () => {
  announce(WORDS);
  await jest.advanceTimersByTimeAsync(1);
  setTimeout(() => announce(WORDS), 2000);
  expect(await heardAfter()).toBeGreaterThan(6500);
});

it("never long: a clock that was set back, or a very long sentence, holds nothing up", async () => {
  announce("A word. ".repeat(200));
  await jest.advanceTimersByTimeAsync(1);
  expect(await heardAfter()).toBe(10_000);
  announce(WORDS);
  await jest.advanceTimersByTimeAsync(1);
  jest.setSystemTime(Date.now() - 3_600_000);
  expect(await heardAfter()).toBeLessThanOrEqual(10_000);
});
