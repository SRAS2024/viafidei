/**
 * @vitest-environment jsdom
 */
/**
 * What a browser keeps about closed update notices (src/lib/legal/terms-notice-store.ts):
 * for each account the newest version it was told about, so the notice on Profile is shown
 * once per version, per account, per browser, and a shared browser keeps each member's own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  forgetTermsToldSinceLoad,
  keepTermsTold,
  TERMS_READ_STORAGE_KEY,
  termsToldTo,
} from "@/lib/legal/terms-notice-store";

const stored = () => window.localStorage.getItem(TERMS_READ_STORAGE_KEY);
/** The page is loaded again: only what the browser kept is left. */
const loadAgain = () => forgetTermsToldSinceLoad();

beforeEach(() => {
  window.localStorage.clear();
  forgetTermsToldSinceLoad();
});

afterEach(() => vi.restoreAllMocks());

describe("what was told", () => {
  it("is nothing at first, and is kept across page loads once told", () => {
    expect(termsToldTo("emma")).toBeNull();
    keepTermsTold("emma", "2027-02-01");
    loadAgain();
    expect(termsToldTo("emma")).toBe("2027-02-01");
    expect(stored()).toBe('[["emma","2027-02-01"]]');
  });

  it("is each account's own", () => {
    keepTermsTold("emma", "2027-02-01");
    loadAgain();
    expect(termsToldTo("marcus")).toBeNull();
    keepTermsTold("marcus", "2027-03-09");
    loadAgain();
    expect(termsToldTo("emma")).toBe("2027-02-01");
    expect(termsToldTo("marcus")).toBe("2027-03-09");
  });

  it("moves forward only: an older page open in another tab cannot take it back", () => {
    keepTermsTold("emma", "2027-03-09");
    keepTermsTold("emma", "2027-02-01");
    loadAgain();
    expect(termsToldTo("emma")).toBe("2027-03-09");
    expect(JSON.parse(stored()!)).toHaveLength(1);
  });

  it("keeps the ten accounts told last", () => {
    for (let i = 0; i < 12; i++) keepTermsTold(`member${i}`, "2027-02-01");
    loadAgain();
    expect(termsToldTo("member0")).toBeNull();
    expect(termsToldTo("member1")).toBeNull();
    expect(termsToldTo("member2")).toBe("2027-02-01");
    expect(termsToldTo("member11")).toBe("2027-02-01");
    expect(JSON.parse(stored()!)).toHaveLength(10);
  });

  it("holds no name, address or words: the digest it is given and a date", () => {
    keepTermsTold("0f3a9c1d22e4b817", "2027-02-01");
    expect(stored()).toMatch(/^\[\["[0-9a-f]{16}","\d{4}-\d{2}-\d{2}"\]\]$/);
  });
});

describe("a browser that keeps nothing, or keeps something else", () => {
  it.each([
    ["not JSON", "{oops"],
    ["not a list", '{"emma":"2027-02-01"}'],
    [
      "a list of other things",
      '[1,null,["emma"],["emma",5],["emma","soon"],["emma","2027-02-01"]]',
    ],
    ["null", "null"],
  ])("reads %s without failing", (_what, value) => {
    window.localStorage.setItem(TERMS_READ_STORAGE_KEY, value);
    expect(termsToldTo("emma")).toBe(value.startsWith("[1") ? "2027-02-01" : null);
    keepTermsTold("emma", "2027-03-09");
    loadAgain();
    expect(termsToldTo("emma")).toBe("2027-03-09");
  });

  it("remembers until the page is loaded again when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(termsToldTo("emma")).toBeNull();
    expect(() => keepTermsTold("emma", "2027-02-01")).not.toThrow();
    expect(termsToldTo("emma")).toBe("2027-02-01");
    loadAgain();
    expect(termsToldTo("emma")).toBeNull();
  });

  it("remembers until the page is loaded again when storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    keepTermsTold("emma", "2027-02-01");
    expect(termsToldTo("emma")).toBe("2027-02-01");
  });
});
