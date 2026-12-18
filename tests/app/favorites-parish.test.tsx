/**
 * @vitest-environment jsdom
 */
/**
 * /profile/favorites must treat a favorited PARISH exactly like a favorited
 * prayer or saint: it shows up in the list, it is counted by the Parishes
 * filter, its link goes to the parish page, and removing it calls the parish
 * save route and drops the count.
 *
 * This covers the page (which fans out to listSavedParishes and maps the rows)
 * and the browser (filter, counts, remove) together, because the bug that
 * matters — parishes missing from one of the two — is invisible from either
 * side alone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const server = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  locale: "en" as "en" | "es",
  parishes: [] as Array<{ id: string; slug: string; title: string; savedAt: Date }>,
  prayers: [] as Array<{ id: string; slug: string; title: string; savedAt: Date }>,
  doctors: [] as Array<{ id: string; slug: string; title: string; savedAt: Date }>,
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  usePathname: () => "/profile/favorites",
  useSearchParams: () => null,
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("@/lib/auth", () => ({ requireUser: async () => server.user }));

vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({ t: createTranslator(server.locale), locale: server.locale }),
  };
});

vi.mock("@/lib/data/saved", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/saved")>();
  const rows = (list: typeof server.parishes, contentType: "PARISH" | "PRAYER" | "DOCTOR") =>
    list.map((r) => ({ ...r, contentType, contentId: `id-${r.slug}`, payload: {} }));
  return {
    ...actual,
    // Every favorite of the member, newest first, as the page reads them.
    listSavedContent: async () =>
      [
        ...rows(server.parishes, "PARISH"),
        ...rows(server.prayers, "PRAYER"),
        ...rows(server.doctors, "DOCTOR"),
      ].sort((a, b) => +b.savedAt - +a.savedAt),
  };
});

import FavoritesPage from "@/app/profile/favorites/page";
import { FavoritesBrowser, type FavoriteItem } from "@/app/profile/favorites/FavoritesBrowser";

const PARISH_SLUG = "cathedral-basilica-of-the-immaculate-conception-denver";

const PARISH_ITEM: FavoriteItem = {
  id: "fav-parish",
  contentType: "PARISH",
  kind: "parishes",
  slug: PARISH_SLUG,
  title: "Cathedral Basilica of the Immaculate Conception",
  href: `/parishes/${PARISH_SLUG}`,
  typeLabel: "Parish",
  savedAt: "2026-02-02T00:00:00.000Z",
};

const PRAYER_ITEM: FavoriteItem = {
  id: "fav-prayer",
  contentType: "PRAYER",
  kind: "prayers",
  slug: "the-memorare",
  title: "The Memorare",
  href: "/prayers/the-memorare",
  typeLabel: "Prayer",
  savedAt: "2026-02-01T00:00:00.000Z",
};

beforeEach(() => {
  server.user = { id: "user-1" };
  server.locale = "en";
  server.doctors = [];
  server.parishes = [
    {
      id: "fav-parish",
      slug: PARISH_SLUG,
      title: "Cathedral Basilica of the Immaculate Conception",
      savedAt: new Date("2026-02-02T00:00:00.000Z"),
    },
  ];
  server.prayers = [
    {
      id: "fav-prayer",
      slug: "the-memorare",
      title: "The Memorare",
      savedAt: new Date("2026-02-01T00:00:00.000Z"),
    },
  ];
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the favorites page includes saved parishes", () => {
  it("lists a saved parish with the Parish label and a link to the parish page", async () => {
    render(await FavoritesPage({}));

    const heading = screen.getByRole("heading", {
      name: "Cathedral Basilica of the Immaculate Conception",
    });
    expect(heading).toBeInTheDocument();
    expect(within(heading).getByRole("link")).toHaveAttribute("href", `/parishes/${PARISH_SLUG}`);
    expect(screen.getByText("Parish")).toBeInTheDocument();
    // Other types still render alongside it.
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
  });

  it("filters down to Parishes and counts them", async () => {
    render(await FavoritesPage({}));

    // Only the kinds this member saved get a chip; a few chips are shown open, many
    // collapse into one Filter menu.
    const trigger = screen.queryByRole("button", { name: /^Filter saved content by type/ });
    if (trigger) fireEvent.click(trigger);
    const parishOption = screen.getByRole("button", { name: /^Parishes/ });
    expect(parishOption).toHaveTextContent("1");
    fireEvent.click(parishOption);

    expect(
      screen.getByRole("link", { name: "Cathedral Basilica of the Immaculate Conception" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
  });

  // An old /profile/saints address comes here as ?type=SAINT; signed out, the way back
  // from signing in lost the filter.
  it("sends a signed-out reader to sign in and back to the same filter", async () => {
    server.user = null;
    await expect(
      FavoritesPage({ searchParams: Promise.resolve({ type: "SAINT" }) }),
    ).rejects.toThrow("redirect:/login?next=%2Fprofile%2Ffavorites%3Ftype%3DSAINT");
    await expect(FavoritesPage({})).rejects.toThrow(
      /^redirect:\/login\?next=%2Fprofile%2Ffavorites$/,
    );
    // Anything else in ?type= is not carried.
    await expect(
      FavoritesPage({ searchParams: Promise.resolve({ type: "//evil.example" }) }),
    ).rejects.toThrow(/^redirect:\/login\?next=%2Fprofile%2Ffavorites$/);
  });

  it("names parishes in the empty state so they don't read as un-favouritable", async () => {
    server.parishes = [];
    server.prayers = [];
    render(await FavoritesPage({}));
    expect(screen.getByText(/or parish to keep it here/i)).toBeInTheDocument();
  });
});

describe("a favorite Doctor of the Church", () => {
  it("is called by the word for a woman or a man", async () => {
    server.locale = "es";
    server.parishes = [];
    server.prayers = [];
    server.doctors = [
      {
        id: "fav-woman",
        slug: "doctor-therese-of-lisieux",
        title: "Saint Thérèse of Lisieux",
        savedAt: new Date("2026-02-02T00:00:00.000Z"),
      },
      {
        id: "fav-man",
        slug: "doctor-augustine-of-hippo",
        title: "Saint Augustine of Hippo",
        savedAt: new Date("2026-02-01T00:00:00.000Z"),
      },
    ];
    render(await FavoritesPage({}));
    expect(screen.getByText("Doctora de la Iglesia")).toBeInTheDocument();
    expect(screen.getByText("Doctor de la Iglesia")).toBeInTheDocument();
  });
});

describe("removing a favorited parish", () => {
  it("DELETEs the parish save route and drops the Parishes count to zero", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", fetchMock);

    render(<FavoritesBrowser items={[PARISH_ITEM, PRAYER_ITEM]} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove: Cathedral Basilica of the Immaculate Conception",
      }),
    );
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/saved/parishes?id=${encodeURIComponent(PARISH_SLUG)}`,
      { method: "DELETE" },
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Cathedral Basilica of the Immaculate Conception" }),
      ).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /^Filter saved content by type/ }));
    expect(screen.getByRole("button", { name: /^Parishes/ })).toHaveTextContent("0");
    expect(screen.getByRole("button", { name: /^All/ })).toHaveTextContent("1");
  });
});
