/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import {
  FavoritesBrowser,
  favoritesFilterHref,
  type FavoriteItem,
} from "@/app/profile/favorites/FavoritesBrowser";

/** The address the page's router reads (`useSearchParams`); null: no router, as in a bare render. */
const router = vi.hoisted(() => ({ address: null as URLSearchParams | null }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useSearchParams: () => router.address,
  useRouter: () => ({ refresh }),
}));

const ITEMS: FavoriteItem[] = [
  {
    id: "1",
    contentType: "PRAYER",
    kind: "prayers",
    slug: "the-memorare",
    title: "The Memorare",
    href: "/prayers/the-memorare",
    typeLabel: "Prayer",
    savedAt: "2026-01-02T00:00:00.000Z",
  },
  {
    id: "2",
    contentType: "SAINT",
    kind: "saints",
    slug: "saint-francis",
    title: "Saint Francis",
    href: "/saints/saint-francis",
    typeLabel: "Saint",
    savedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "3",
    contentType: "APPARITION",
    kind: "apparitions",
    slug: "our-lady-of-lourdes",
    title: "Our Lady of Lourdes",
    href: "/our-lady/our-lady-of-lourdes",
    typeLabel: "Our Lady",
    savedAt: "2026-01-03T00:00:00.000Z",
  },
];

const filterTrigger = () => screen.getByRole("button", { name: /^Filter saved content by type/ });

/** A filter inside the opened dropdown, by the words on it. */
const filterOption = (name: RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
  vi.spyOn(window, "confirm");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  router.address = null;
});

describe("FavoritesBrowser", () => {
  it("shows all saved content by default with per-type counts", () => {
    render(<FavoritesBrowser items={ITEMS} />);
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Saint Francis" })).toBeInTheDocument();
    // "Our Lady" is held together by a no-break space, which a voice reads as a space.
    expect(screen.getByRole("link", { name: /^Our\sLady of Lourdes$/ })).toBeInTheDocument();
    // Six type filters → a single dropdown trigger (unfiltered shows "Filter").
    const trigger = filterTrigger();
    expect(trigger).toHaveTextContent("Filter");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    // Inside the dropdown, "All" is selected and counts everything.
    fireEvent.click(trigger);
    const allOption = filterOption(/^All/);
    expect(allOption).toHaveAttribute("aria-pressed", "true");
    expect(allOption).toHaveTextContent("3");
  });

  it("filters to a single content type when its chip is selected", () => {
    render(<FavoritesBrowser items={ITEMS} />);
    fireEvent.click(filterTrigger());
    fireEvent.click(filterOption(/^Saints/));
    expect(screen.getByRole("link", { name: "Saint Francis" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Our Lady of Lourdes" })).not.toBeInTheDocument();
    // The option that was focused is gone with the menu; focus returns to the trigger.
    expect(filterTrigger()).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("1 saved item");
  });

  it("lands focus only on a trigger that already names the choice, and only once", () => {
    render(<FavoritesBrowser items={ITEMS} />);
    const trigger = filterTrigger();
    fireEvent.click(trigger);
    const namesWhenFocused: Array<string | null> = [];
    trigger.addEventListener("focus", () => {
      namesWhenFocused.push(trigger.getAttribute("aria-label"));
    });
    fireEvent.click(filterOption(/^Prayers/));
    expect(namesWhenFocused).toEqual(["Filter saved content by type: Prayers"]);
  });

  it("gives every card its title as a heading, its link, and its type", () => {
    render(<FavoritesBrowser items={ITEMS} />);
    const heading = screen.getByRole("heading", { name: "The Memorare" });
    expect(within(heading).getByRole("link")).toHaveAttribute("href", "/prayers/the-memorare");
    expect(screen.getByText("Prayer")).toBeInTheDocument();
  });

  it("says which language a name is in where it is not the page's, and only the name", () => {
    const { container } = render(
      <FavoritesBrowser
        items={[
          { ...ITEMS[0]!, lang: "en", typeLabel: "Gebet" },
          { ...ITEMS[1]!, typeLabel: "Heiliger" },
        ]}
      />,
    );
    const names = [...container.querySelectorAll("h2 a, h2")].filter((el) =>
      /Memorare|Francis/.test(el.textContent ?? ""),
    );
    const langOf = (name: RegExp) =>
      screen.getByRole("link", { name }).closest("[lang]")?.getAttribute("lang") ?? null;
    expect(names.length).toBeGreaterThan(0);
    expect(langOf(/Memorare/)).toBe("en");
    expect(langOf(/Francis/)).toBeNull();
    expect(screen.getByText("Gebet").closest("[lang]")).toBeNull();
  });

  it("removes a saved item via DELETE /api/saved/<kind> after confirming, not before", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", fetchMock);

    const asRead = [...ITEMS];
    render(<FavoritesBrowser items={asRead} />);
    // The control names what it removes, among a page of identical buttons.
    fireEvent.click(screen.getByRole("button", { name: "Remove: The Memorare" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("The Memorare");
    expect(window.confirm).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/saved/prayers?id=the-memorare",
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument(),
    );
    // The button that was focused is gone; focus moves to the card that took its place.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("link", { name: "Saint Francis" })),
    );
    // Every other page that shows it is read again.
    expect(refresh).toHaveBeenCalledTimes(1);

    // Back brings the list as it was read, with the saved item still in it.
    cleanup();
    render(<FavoritesBrowser items={asRead} />);
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("2 saved items");
  });

  it("shows what the page, read again, has: an item saved or removed elsewhere", () => {
    const { rerender } = render(<FavoritesBrowser items={ITEMS.slice(0, 1)} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^1 saved item$/);
    rerender(<FavoritesBrowser items={ITEMS.slice(1)} />);
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Saint Francis" })).toBeInTheDocument();
  });

  it("keeps the chosen filter once the last saved item under it has gone", () => {
    const filters = [
      { key: "ALL", label: "All" },
      { key: "PRAYER", label: "Prayers" },
      { key: "SAINT", label: "Saints" },
    ];
    const { rerender } = render(
      <FavoritesBrowser items={ITEMS.slice(0, 2)} filters={filters} initialFilter="SAINT" />,
    );
    rerender(
      <FavoritesBrowser
        items={ITEMS.slice(0, 1)}
        filters={filters.slice(0, 2)}
        initialFilter="SAINT"
      />,
    );
    expect(screen.getByRole("button", { name: /^Saints/ })).toHaveTextContent("0");
    expect(screen.getByText("Nothing saved of this type.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Saints/ })).not.toBeInTheDocument();
  });

  it("keeps the saved item when the confirmation is cancelled", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<FavoritesBrowser items={ITEMS} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove: The Memorare" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
  });

  it("says so, and keeps the card, when the removal fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false }) as Response),
    );
    render(<FavoritesBrowser items={ITEMS} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove: The Memorare" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not remove/);
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
  });

  it("shows an empty state when nothing is saved", () => {
    render(<FavoritesBrowser items={[]} />);
    expect(screen.getByText(/have not saved anything yet/i)).toBeInTheDocument();
  });

  it("supports saved parishes under the Parishes tab", () => {
    const parish: FavoriteItem = {
      id: "p1",
      contentType: "PARISH",
      kind: "parishes",
      slug: "st-marys-cathedral",
      title: "St. Mary's Cathedral",
      href: "/parishes/st-marys-cathedral",
      typeLabel: "Parish",
      savedAt: "2026-01-04T00:00:00.000Z",
    };
    render(<FavoritesBrowser items={[...ITEMS, parish]} />);
    fireEvent.click(filterTrigger());
    fireEvent.click(filterOption(/^Parishes/));
    expect(screen.getByRole("link", { name: "St. Mary's Cathedral" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
  });
});

describe("the saved content's filter in the address (owner's item 24)", () => {
  it("writes the chosen filter into the address, in place, and takes it back for All", () => {
    window.history.replaceState(null, "", "/profile/favorites");
    const before = window.history.length;
    render(<FavoritesBrowser items={ITEMS} />);
    fireEvent.click(filterTrigger());
    fireEvent.click(filterOption(/^Saints/));
    expect(window.location.pathname + window.location.search).toBe("/profile/favorites?type=SAINT");
    // No new entry: Back still leaves the page.
    expect(window.history.length).toBe(before);
    fireEvent.click(filterTrigger());
    fireEvent.click(filterOption(/^All/));
    expect(window.location.search).toBe("");
  });

  it("opens on the filter the address names, so Back and a reload come back to it", () => {
    render(<FavoritesBrowser items={ITEMS} initialFilter="SAINT" />);
    expect(screen.getByRole("link", { name: "Saint Francis" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
  });

  // Next 15 restores the page Back leads to from its own cache, rendered for the address
  // the page was first opened at: the server's filter is "All" there, while the address
  // (rewritten by the chip) says Saints. The address decides.
  it("shows the filter the address names when Back restores a page rendered before it", () => {
    router.address = new URLSearchParams("type=SAINT");
    render(<FavoritesBrowser items={ITEMS} initialFilter="ALL" />);
    expect(screen.getByRole("link", { name: "Saint Francis" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
    expect(filterTrigger()).toHaveAccessibleName(/Saints/);
  });

  it("shows All when the address names no filter, whatever the restored page was rendered with", () => {
    router.address = new URLSearchParams("");
    render(<FavoritesBrowser items={ITEMS} initialFilter="SAINT" />);
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Saint Francis" })).toBeInTheDocument();
  });

  it("follows the address when Back or Forward changes it under the page", () => {
    router.address = new URLSearchParams("type=SAINT");
    const { rerender } = render(<FavoritesBrowser items={ITEMS} />);
    expect(screen.queryByRole("link", { name: "The Memorare" })).not.toBeInTheDocument();
    router.address = new URLSearchParams("type=PRAYER");
    rerender(<FavoritesBrowser items={ITEMS} />);
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Saint Francis" })).not.toBeInTheDocument();
  });

  it("ignores a filter the member has nothing under", () => {
    render(<FavoritesBrowser items={ITEMS} initialFilter="NOT_A_TYPE" />);
    expect(screen.getByRole("link", { name: "The Memorare" })).toBeInTheDocument();
  });

  it("keeps whatever else the address holds", () => {
    expect(favoritesFilterHref("/profile/favorites", "?from=app", "SAINT")).toBe(
      "/profile/favorites?from=app&type=SAINT",
    );
    expect(favoritesFilterHref("/profile/favorites", "?type=SAINT", "ALL")).toBe(
      "/profile/favorites",
    );
  });
});
