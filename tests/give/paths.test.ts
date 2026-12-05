import { describe, expect, it, vi } from "vitest";
import {
  GIVE_PATHS,
  GIVE_RELOAD_GUARD_MS,
  GIVE_RELOAD_MARK,
  documentLoadedAtGivePage,
  isGivePath,
  reloadGivePageOnce,
} from "@/lib/give/paths";
import {
  GIVE_PATHS as MIDDLEWARE_GIVE_PATHS,
  isGivePath as middlewareIsGivePath,
} from "@/middleware";

// The Give page needs its own security policy to load Stripe.js, and a document keeps the
// policy it was loaded with. Reached by a move inside the site from another page (the
// footer's Give link was a Next.js <Link>), the page said "Something went wrong" on
// 2026-12-05 although nothing was wrong. These are the facts the page goes by.

function windowLoadedAt(url: string | null) {
  return {
    performance: {
      getEntriesByType: (type: string) =>
        type === "navigation" && url ? [{ name: url } as PerformanceEntry] : [],
    } as unknown as Performance,
  };
}

function fakeWindow(
  stored: Record<string, string> = {},
  options: { storageThrows?: boolean } = {},
) {
  const storage = { ...stored };
  const reload = vi.fn();
  const sessionStorage = {
    getItem: (key: string) => {
      if (options.storageThrows) throw new Error("SecurityError");
      return storage[key] ?? null;
    },
    setItem: (key: string, value: string) => {
      if (options.storageThrows) throw new Error("SecurityError");
      storage[key] = value;
    },
  } as unknown as Storage;
  return { win: { sessionStorage, location: { reload } }, reload, storage };
}

describe("the Give pages", () => {
  it("are /give and its thank-you page, with or without a trailing slash", () => {
    expect([...GIVE_PATHS]).toEqual(["/give", "/give/thank-you"]);
    for (const path of ["/give", "/give/", "/give/thank-you", "/give/thank-you/"]) {
      expect(isGivePath(path), path).toBe(true);
    }
    for (const path of ["/", "/support", "/giveaway", "/give/other", "/api/give/intent"]) {
      expect(isGivePath(path), path).toBe(false);
    }
  });

  it("are the very ones the middleware lets Stripe in on", () => {
    expect(MIDDLEWARE_GIVE_PATHS).toBe(GIVE_PATHS);
    expect(middlewareIsGivePath).toBe(isGivePath);
  });
});

describe("documentLoadedAtGivePage", () => {
  it("reads the address the document was loaded at, not the one in the address bar", () => {
    expect(documentLoadedAtGivePage(windowLoadedAt("https://etviafidei.com/give"))).toBe(true);
    expect(
      documentLoadedAtGivePage(windowLoadedAt("https://etviafidei.com/give/thank-you?gift=1")),
    ).toBe(true);
    // Loaded at /support, then moved to /give inside the site: Stripe.js would be refused.
    expect(documentLoadedAtGivePage(windowLoadedAt("https://etviafidei.com/support"))).toBe(false);
    expect(documentLoadedAtGivePage(windowLoadedAt("https://etviafidei.com/"))).toBe(false);
  });

  it("cannot tell, and says so, when the browser keeps no navigation record", () => {
    expect(documentLoadedAtGivePage(windowLoadedAt(null))).toBeNull();
    expect(documentLoadedAtGivePage({} as unknown as Window)).toBeNull();
    expect(
      documentLoadedAtGivePage({
        performance: {
          getEntriesByType: () => {
            throw new Error("no");
          },
        } as unknown as Performance,
      }),
    ).toBeNull();
    expect(documentLoadedAtGivePage(windowLoadedAt("not a url"))).toBeNull();
  });
});

describe("reloadGivePageOnce", () => {
  it("loads the page afresh and remembers when", () => {
    const { win, reload, storage } = fakeWindow();
    expect(reloadGivePageOnce(win, 1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage[GIVE_RELOAD_MARK]).toBe("1000000");
  });

  it("never twice in a row, so the page cannot loop", () => {
    const { win, reload } = fakeWindow({ [GIVE_RELOAD_MARK]: "1000000" });
    expect(reloadGivePageOnce(win, 1_000_000 + GIVE_RELOAD_GUARD_MS - 1)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(reloadGivePageOnce(win, 1_000_000 + GIVE_RELOAD_GUARD_MS)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload when it could not remember doing so", () => {
    const { win, reload } = fakeWindow({}, { storageThrows: true });
    expect(reloadGivePageOnce(win, 1_000_000)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("ignores a mark from the future or a garbled one", () => {
    const future = fakeWindow({ [GIVE_RELOAD_MARK]: String(9_000_000) });
    expect(reloadGivePageOnce(future.win, 1_000_000)).toBe(true);
    const garbled = fakeWindow({ [GIVE_RELOAD_MARK]: "soon" });
    expect(reloadGivePageOnce(garbled.win, 1_000_000)).toBe(true);
  });
});
