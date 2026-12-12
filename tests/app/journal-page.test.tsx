/**
 * @vitest-environment jsdom
 */
/**
 * The journal page's messages, and its pages. A reader with entries who opened the favorites
 * view was told "Your entries will appear here", which is not what the view was showing them;
 * and one with more than fifty entries was shown the newest fifty, and no word of the rest.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

const { listJournalEntries, requireUser, address } = vi.hoisted(() => ({
  listJournalEntries: vi.fn(),
  requireUser: vi.fn(),
  address: { query: new URLSearchParams() },
}));

// Only a server build of React has `cache`.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <A extends unknown[], R>(fn: (...args: A) => R) => fn,
}));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/lib/data/journal", () => ({ listJournalEntriesByDate: listJournalEntries }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: () => "/profile/journal",
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => address.query,
}));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return { getTranslator: async () => ({ t: createTranslator("en"), locale: "en" }) };
});

import JournalPage, { generateMetadata } from "@/app/profile/journal/page";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";

const EN = DICTIONARIES.en!;

async function show(params: { filter?: string; error?: string; page?: string }) {
  address.query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined),
  );
  render(await JournalPage({ searchParams: Promise.resolve(params) }));
}

/** What the database holds, answered a page at a time as `listJournalEntriesByDate` does. */
function holds(entries: object[]) {
  listJournalEntries.mockImplementation(
    async (_userId: string, { page: asked, pageSize }: { page: number; pageSize: number }) => {
      const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
      const page = Math.min(asked, pageCount);
      return {
        total: entries.length,
        page,
        pageCount,
        entries: entries.slice((page - 1) * pageSize, page * pageSize),
      };
    },
  );
}

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u1" });
  listJournalEntries.mockReset();
  holds([]);
});

afterEach(() => cleanup());

describe("/profile/journal", () => {
  it("says the entries will appear, when there are none", async () => {
    await show({});
    expect(screen.getByText(EN["profile.journal.empty"]!)).toBeInTheDocument();
    expect(listJournalEntries).toHaveBeenCalledWith("u1", {
      favoritesOnly: false,
      page: 1,
      pageSize: 36,
      lastIfPast: true,
    });
    expect(screen.queryByRole("navigation", { name: "Pagination" })).not.toBeInTheDocument();
  });

  it("says none are favorited, in the favorites view", async () => {
    await show({ filter: "favorites" });
    expect(screen.getByText(EN["profile.journal.emptyFavorites"]!)).toBeInTheDocument();
    expect(screen.queryByText(EN["profile.journal.empty"]!)).not.toBeInTheDocument();
    expect(listJournalEntries).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ favoritesOnly: true }),
    );
  });

  it("says when a plain form post could not save, with the limits", async () => {
    await show({ error: "not_saved" });
    const notice = screen.getByText(/100,000/);
    expect(notice).toHaveTextContent("200");
    // On the page from its first paint, where a live region says nothing: focus says it.
    expect(notice).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says that the entries could not be read, and not that there are none", async () => {
    listJournalEntries.mockRejectedValue(new Error("connection lost"));
    await show({});
    expect(screen.getByRole("alert")).toHaveTextContent(EN["profile.change.loadFailed"]!);
    expect(screen.queryByText(EN["profile.journal.empty"]!)).not.toBeInTheDocument();
    // Writing one is still possible.
    expect(screen.getByRole("button", { name: "New entry" })).toBeInTheDocument();
  });

  it("says nothing of the kind otherwise", async () => {
    await show({ error: "anything-else" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("names each entry's PDF link, and says it opens in a new tab", async () => {
    holds([
      {
        id: "e1",
        title: "A title",
        body: "Words",
        isFavorite: false,
        entryDate: null,
        createdAt: new Date("2026-11-07T12:00:00Z"),
        updatedAt: new Date("2026-11-07T12:00:00Z"),
      },
    ]);
    await show({});
    const link = screen.getByRole("link", {
      name: "Print or save A title as a PDF (opens in a new tab)",
    });
    expect(link).toHaveAttribute("href", "/api/journal/e1/download");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveTextContent("PDF");
  });

  it("shows the date an app gave the entry, not the day it was edited", async () => {
    holds([
      {
        id: "e1",
        title: "From the app",
        body: "Words",
        isFavorite: false,
        entryDate: new Date("2026-03-01T00:00:00Z"),
        createdAt: new Date("2026-11-07T12:00:00Z"),
        updatedAt: new Date("2026-11-20T12:00:00Z"),
      },
      {
        id: "e2",
        title: "From the website",
        body: "More words",
        isFavorite: false,
        entryDate: null,
        // Late on 7 December in UTC: still the 7th, whatever the server's time zone is.
        createdAt: new Date("2026-12-07T23:30:00Z"),
        updatedAt: new Date("2026-12-08T09:00:00Z"),
      },
    ]);
    await show({});
    const dates = Array.from(document.querySelectorAll("time"));
    expect(dates.map((time) => time.getAttribute("datetime"))).toEqual([
      "2026-03-01",
      "2026-12-07",
    ]);
    expect(dates.map((time) => time.textContent)).toEqual(["March 1, 2026", "December 7, 2026"]);
  });

  describe("with more entries than one page holds", () => {
    const entry = (n: number) => ({
      id: `e${n}`,
      title: `Day ${n}`,
      body: "Words",
      isFavorite: true,
      entryDate: null,
      createdAt: new Date("2026-11-07T12:00:00Z"),
      updatedAt: new Date("2026-11-07T12:00:00Z"),
    });
    const DAYS = Array.from({ length: 80 }, (_, i) => entry(80 - i));
    const titles = () =>
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    const pageLinks = () =>
      within(screen.getByRole("navigation", { name: "Pagination" }))
        .getAllByRole("link")
        .map((link) => [link.getAttribute("aria-label"), link.getAttribute("href")]);

    beforeEach(() => holds(DAYS));

    it("shows them a page at a time, with a way to every one", async () => {
      const seen: (string | null)[] = [];
      for (const page of [undefined, "2", "3"]) {
        await show({ page });
        seen.push(...titles());
        expect(pageLinks()).toEqual([
          ["Page 1", "/profile/journal"],
          ["Page 2", "/profile/journal?page=2"],
          ["Page 3", "/profile/journal?page=3"],
        ]);
        cleanup();
      }
      expect(seen).toEqual(DAYS.map((day) => day.title));
    });

    it("keeps to the favorites while it turns their pages", async () => {
      await show({ filter: "favorites", page: "2" });
      expect(pageLinks()[2]).toEqual(["Page 3", "/profile/journal?filter=favorites&page=3"]);
      expect(listJournalEntries).toHaveBeenCalledWith("u1", {
        favoritesOnly: true,
        page: 2,
        pageSize: 36,
        lastIfPast: true,
      });
    });

    it("shows the last page for one past the end, where the last entry was just deleted", async () => {
      holds(DAYS.slice(0, 72));
      await show({ page: "3" });
      expect(titles()).toEqual(DAYS.slice(36, 72).map((day) => day.title));
      expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    });

    it("says which page it is in the tab's title, reading nothing for the first", async () => {
      const title = async (params: { page?: string }) =>
        (await generateMetadata({ searchParams: Promise.resolve(params) })).title;
      expect(await title({})).toBe("Journal");
      expect(requireUser).not.toHaveBeenCalled();
      expect(listJournalEntries).not.toHaveBeenCalled();
      expect(await title({ page: "2" })).toBe("Journal · page 2 of 3");
      // Signed out, the page sends the reader to log in.
      requireUser.mockResolvedValue(null);
      expect(await title({ page: "2" })).toBe("Journal");
    });
  });
});
